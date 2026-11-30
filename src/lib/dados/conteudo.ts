import "server-only";

import { ouFalha } from "./consulta";

import {
  colunasDoConteudo,
  type Conteudo,
  type RodadaDoHistorico,
} from "@/lib/aprovacoes/conteudo";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { StatusRodada } from "@/lib/supabase/database.types";

/**
 * O que é igual em post e em entregável de campanha.
 *
 * Os dois passam pelo mesmo motor de aprovação, guardam a conversa na mesma
 * tabela `comments` e têm um histórico de arquivos com a mesma forma. Escrever
 * duas vezes a consulta que troca `content_type` seria criar dois lugares para
 * a mesma regra — e a que diverge em silêncio é a que decide o que o cliente
 * enxerga.
 *
 * O que NÃO mora aqui é a leitura da tabela de cada módulo: `posts` tem tema,
 * rede e horário, `deliverables` tem árvore, ordem e prazo. Generalizar isso
 * também levaria a um `if tipo ===` no meio de cada `select`, que é a
 * duplicação de volta com outro nome.
 */

/** A rodada de escopo cliente de um conteúdo, a mais recente. */
export type RodadaDoConteudo = {
  id: string;
  content_id: string;
  status: StatusRodada;
  numero_rodada: number;
  decidido_por: string | null;
  decidido_em: string | null;
  /** O motivo, quando a decisão foi "ajustes" ou "rejeitada". */
  comentario: string | null;
  solicitado_em: string;
};

/**
 * As rodadas de escopo cliente dos conteúdos pedidos, a mais recente de cada.
 *
 * Uma consulta para a tela inteira, e não uma por cartão: o calendário mostra
 * trinta posts e a campanha mostra cinquenta entregáveis — cinquenta idas ao
 * banco por causa de um selo é o tipo de conta que só aparece quando o mês
 * está cheio.
 */
export async function rodadasDo(
  tipo: Conteudo["tipo"],
  ids: string[],
): Promise<Map<string, RodadaDoConteudo>> {
  if (ids.length === 0) return new Map();

  const supabase = await criarClienteServidor();
  const data = ouFalha(
    "as rodadas de aprovação do material",
    await supabase
      .from("approval_rounds")
      .select(
        "id, content_id, status, numero_rodada, decidido_por, decidido_em, comentario, solicitado_em",
      )
      .eq("content_type", tipo)
      .eq("escopo", "cliente")
      .in("content_id", ids)
      .order("numero_rodada", { ascending: false }),
  );

  const mapa = new Map<string, RodadaDoConteudo>();
  for (const linha of data as RodadaDoConteudo[]) {
    // A de maior número é a que vale; as anteriores são o histórico de um
    // ciclo que já fechou.
    if (!mapa.has(linha.content_id)) mapa.set(linha.content_id, linha);
  }
  return mapa;
}

/**
 * O HISTÓRICO COMPLETO DE APROVAÇÕES DE UM CONTEÚDO (item 17).
 *
 * ---------------------------------------------------------------------------
 * **NÃO É `rodadasDo()`, e as duas convivem.** Aquela responde *"em que pé
 * está este material"* — a rodada de CLIENTE mais recente de cada um de N
 * conteúdos, para desenhar um selo numa grade de trinta posts. Esta responde
 * *"por que refizemos isso três vezes"*: TODAS as rodadas de UM conteúdo, as
 * internas inclusive, com quem pediu, quem recebeu e quem decidiu. Juntá-las
 * daria uma função com dois modos e um `if` no meio do `select`, que é a
 * duplicação de volta com outro nome.
 *
 * **E ELA RECEBE N IDS, que é a forma de `rodadasDo()` e da leitura das
 * rodadas internas da campanha.** Duas das três telas abrem UM material — o
 * painel da etapa e o editor do post —, e a terceira é a árvore de produção,
 * que desenha a campanha inteira com cada peça abrindo NO LUGAR: uma chamada
 * por peça seriam cinquenta idas ao banco para desenhar uma tela, que é a conta
 * que só aparece quando a Wave está cheia. Uma versão de um id só obrigaria a
 * terceira a inventar o laço.
 *
 * **AS RODADAS INTERNAS ENTRAM, e é metade do pedido.** O aval interno é uma
 * decisão com autor, data e comentário, e esconder dele deixaria o histórico
 * dizendo que a peça foi ao cliente sem nunca ter sido revisada — que é
 * exatamente o passo que a 0033 criou.
 *
 * **SÃO TRÊS IDAS E UM MAPA DE PESSOAS SÓ.** As rodadas, os aprovadores extras
 * e os nomes de todos os envolvidos de uma vez — a forma de `carregar()` em
 * `lib/dados/tasks.ts`, onde os ids das três origens entram na mesma coleção
 * antes de a consulta de `profiles` sair. Um `select` com embutido resolveria
 * em uma, e o PostgREST recusa o `select` INTEIRO quando não acha a relação
 * pelo nome escrito — foi assim que uma campanha recém-criada não aparecia em
 * lugar nenhum.
 */
export async function historicoDeAprovacoes(
  tipo: Conteudo["tipo"],
  ids: string[],
): Promise<Map<string, RodadaDoHistorico[]>> {
  if (ids.length === 0) return new Map();

  const supabase = await criarClienteServidor();

  const rodadas = ouFalha(
    "o histórico de aprovações do material",
    await supabase
      .from("approval_rounds")
      .select(
        "id, content_id, numero_rodada, escopo, status, solicitado_em, solicitado_por, decidido_em, decidido_por, comentario, mensagem, aprovador_id",
      )
      .eq("content_type", tipo)
      .in("content_id", ids)
      .order("numero_rodada", { ascending: false })
      .order("solicitado_em", { ascending: false }),
  );

  if (rodadas.length === 0) return new Map();

  const extras = ouFalha(
    "quem mais recebeu cada envio",
    await supabase
      .from("approval_round_aprovadores")
      .select("round_id, user_id")
      .in(
        "round_id",
        rodadas.map((r) => r.id),
      )
      .order("created_at"),
  );

  const nomes = await nomesDe([
    ...rodadas.flatMap((r) => [
      r.solicitado_por,
      r.decidido_por,
      r.aprovador_id,
    ]),
    ...extras.map((e) => e.user_id),
  ]);

  const porConteudo = new Map<string, RodadaDoHistorico[]>();

  for (const r of rodadas) {
    const outros = extras
      .filter((e) => e.round_id === r.id && e.user_id !== r.aprovador_id)
      .map((e) => e.user_id);

    const linha: RodadaDoHistorico = {
      id: r.id,
      numero_rodada: r.numero_rodada,
      escopo: r.escopo,
      status: r.status,
      solicitado_em: r.solicitado_em,
      solicitante: r.solicitado_por
        ? (nomes.get(r.solicitado_por) ?? null)
        : null,
      decidido_em: r.decidido_em,
      decisor: r.decidido_por ? (nomes.get(r.decidido_por) ?? null) : null,
      comentario: r.comentario,
      mensagem: r.mensagem,
      aprovadores: [...(r.aprovador_id ? [r.aprovador_id] : []), ...outros]
        // O NOME QUE NÃO VOLTOU FICA DE FORA, e a ausência é honesta: a
        // policy de `profiles` é `own or is_gestor()`, então o colaborador lê
        // UM perfil — o dele. Um "—" no lugar afirmaria que há alguém sem
        // nome; a lista mais curta diz o que ela sabe.
        .map((id) => {
          const nome = nomes.get(id);
          return nome ? { id, nome } : null;
        })
        .filter((p): p is { id: string; nome: string } => p !== null),
    };

    porConteudo.set(r.content_id, [
      ...(porConteudo.get(r.content_id) ?? []),
      linha,
    ]);
  }

  return porConteudo;
}

export async function nomesDe(
  ids: (string | null)[],
): Promise<Map<string, string>> {
  const limpos = [...new Set(ids.filter(Boolean))] as string[];
  if (limpos.length === 0) return new Map();

  const supabase = await criarClienteServidor();
  const data = ouFalha(
    "os nomes de quem decidiu",
    // Pela função (0183): o cliente só lê o próprio perfil.
    await supabase.rpc("quem_sao", { p_ids: limpos }),
  );

  return new Map(data.map((p) => [p.id, p.nome]));
}

/**
 * Uma versão do material.
 *
 * `texto` é a legenda no post e o nome do arquivo no entregável — a coisa que
 * muda junto com a arte e que a pessoa quer conferir depois de pedir ajuste.
 * Quem escreve o rótulo é a tela, porque é ela que sabe de que material se
 * trata.
 */
export type VersaoDoConteudo = {
  id: string;
  numero: number;
  arteUrl: string | null;
  /** Os slides desta versão, em ordem — vazio quando a peça é uma arte só.
   *  A capa continua em `arteUrl`, e é o primeiro deles. */
  arquivos: string[];
  texto: string | null;
  notas: string | null;
  quando: string;
  quem: string | null;
};

/**
 * A conversa sobre um material.
 *
 * **O comentário interno não é filtrado aqui**, e é de propósito: quem o
 * esconde é `comments_select_cliente`, que exige `interno = false`. Repetir o
 * filtro criaria um segundo lugar onde a regra pode divergir — e para a
 * equipe, que lê os dois, a consulta é a mesma.
 */
export type ComentarioDoConteudo = {
  id: string;
  texto: string;
  quando: string;
  autorId: string;
  autor: string;
  /** A foto de quem escreveu, quando a pessoa tem uma. */
  avatar?: string | null;
  daAgencia: boolean;
  interno: boolean;
  respostaA: string | null;
  /** O ponto marcado na arte, de 0 a 1, e em qual imagem (0164). */
  marca?: {
    x: number;
    y: number;
    card: number;
    /** O instante do vídeo, em segundos (0176). */
    tempo?: number | null;
  } | null;
  /** O trecho do texto que o comentário grifou (0164). */
  trecho?: string | null;
  /** Editado depois de enviado (0163). */
  editado?: boolean;
  /** Quem está olhando escreveu este comentário: pode editar. */
  meu?: boolean;
  /** O autor ou a gestão: pode apagar. */
  possoApagar?: boolean;
  reacoes?: { emoji: string; total: number; minha: boolean }[];
  /**
   * De qual quadro da composição é o comentário — nulo quando é da peça.
   *
   * **A âncora é a posição e não a URL do slide**, e a razão está medida na
   * 0126: um carrossel consertado sobe com os caminhos todos novos, então
   * pela URL a thread se perderia a cada versão.
   */
  cardIndice: number | null;
  /** A versão que estava na tela. É ela que impede o índice de mentir quando
   *  um slide sai do meio e os quadros andam (0048 + 0126). */
  cardVersao: number | null;
};

export async function comentariosDe(
  conteudo: Conteudo,
): Promise<ComentarioDoConteudo[]> {
  const { content_type, content_id } = colunasDoConteudo(conteudo);
  return (
    (await comentariosDosConteudos(content_type, [content_id])).get(
      content_id,
    ) ?? []
  );
}

/**
 * A conversa de VÁRIOS materiais do mesmo tipo, numa ida só.
 *
 * Nasceu para a árvore de produção da campanha, que desenha quinze peças e
 * abre cada uma no lugar — uma chamada por peça é a conta que só aparece com
 * a campanha cheia. É a forma de `historicoDeAprovacoes()`, e `comentariosDe`
 * passou a ser ela com um id: duas leituras nomeando as mesmas colunas seriam
 * o lugar onde elas divergem.
 */
export async function comentariosDosConteudos(
  tipo: Conteudo["tipo"],
  ids: string[],
): Promise<Map<string, ComentarioDoConteudo[]>> {
  const mapa = new Map<string, ComentarioDoConteudo[]>();
  if (ids.length === 0) return mapa;

  const supabase = await criarClienteServidor();

  const linhas = ouFalha(
    "os comentários do material",
    await supabase
      .from("comments")
      .select(
        "id, content_id, texto, created_at, autor_id, interno, resposta_a, card_indice, card_versao, editado_em, marca_x, marca_y, marca_card, marca_tempo, trecho",
      )
      .eq("content_type", tipo)
      .in("content_id", ids)
      .order("created_at"),
  );
  if (linhas.length === 0) return mapa;

  // PELA FUNÇÃO, e não por `profiles` (0182): o cliente não lê o perfil da
  // equipe, e o comentário da agência saía como "Alguém", sem foto.
  const pessoas = ouFalha(
    "os autores dos comentários",
    await supabase.rpc("autores_dos_comentarios", { p_tipo: tipo, p_ids: ids }),
  );

  const porId = new Map(pessoas.map((p) => [p.id, p]));

  // QUEM OLHA, e as reações de cada comentário (0163). O perfil de quem olha
  // decide os botões: editar é do autor, apagar é do autor ou da gestão.
  const { data: quem } = await supabase.auth.getUser();
  const euId = quem.user?.id ?? null;
  const [meuPerfil, reacoes] = await Promise.all([
    euId
      ? supabase.from("profiles").select("id, role").eq("id", euId).limit(1)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("comment_reactions")
      .select("comment_id, user_id, emoji")
      .in(
        "comment_id",
        linhas.map((l) => l.id),
      ),
  ]);
  const meuPapel = meuPerfil.data?.[0]?.role ?? null;
  const souGestao = meuPapel === "socio" || meuPapel === "desenvolvedor";
  const reacoesPorComentario = new Map<
    string,
    Map<string, { total: number; minha: boolean }>
  >();
  for (const r of ouFalha("as reações dos comentários", reacoes)) {
    const doComentario = reacoesPorComentario.get(r.comment_id) ?? new Map();
    const atual = doComentario.get(r.emoji) ?? { total: 0, minha: false };
    doComentario.set(r.emoji, {
      total: atual.total + 1,
      minha: atual.minha || r.user_id === euId,
    });
    reacoesPorComentario.set(r.comment_id, doComentario);
  }

  for (const l of linhas) {
    const pessoa = porId.get(l.autor_id);
    const lista = mapa.get(l.content_id) ?? [];
    lista.push({
      id: l.id,
      texto: l.texto,
      quando: l.created_at,
      autorId: l.autor_id,
      autor: pessoa?.nome ?? "Alguém",
      avatar: pessoa?.avatar_url ?? null,
      // Quem não é cliente é da agência. A identificação na thread é essa, e
      // não o cargo: o cliente não precisa saber quem é desenvolvedor.
      daAgencia: pessoa?.da_agencia ?? true,
      interno: l.interno,
      respostaA: l.resposta_a,
      editado: l.editado_em !== null,
      marca:
        l.marca_x !== null && l.marca_y !== null
          ? {
              x: Number(l.marca_x),
              y: Number(l.marca_y),
              card: l.marca_card ?? 0,
              tempo: l.marca_tempo === null ? null : Number(l.marca_tempo),
            }
          : null,
      trecho: l.trecho,
      meu: l.autor_id === euId,
      possoApagar: l.autor_id === euId || souGestao,
      reacoes: [...(reacoesPorComentario.get(l.id) ?? new Map())].map(
        ([emoji, v]) => ({ emoji, total: v.total, minha: v.minha }),
      ),
      cardIndice: l.card_indice,
      cardVersao: l.card_versao,
    });
    mapa.set(l.content_id, lista);
  }
  return mapa;
}

/**
 * As artes de um bucket privado, assinadas.
 *
 * O bucket é privado — material não publicado é da agência, e URL pública é
 * URL que circula antes de o cliente ter decidido. As assinadas valem uma hora
 * e saem sob a sessão de quem pediu, então o RLS do Storage continua valendo.
 *
 * Um endereço que já começa com `http` passa direto: nem toda arte mora no
 * bucket — algumas são link de Drive ou de Figma, e assinar um endereço que
 * não é do Storage devolveria erro e apagaria a imagem da tela.
 */
export async function assinarArquivos(
  bucket: string,
  caminhos: (string | null)[],
): Promise<Record<string, string>> {
  const doBucket = [
    ...new Set(
      caminhos.filter(
        (c): c is string => Boolean(c) && !/^https?:\/\//i.test(c!),
      ),
    ),
  ];
  if (doBucket.length === 0) return {};

  const supabase = await criarClienteServidor();
  // O ERRO DO STORAGE NÃO PODE SUMIR, e aqui ele não pode estourar tampouco.
  //
  // `ouFalha` não serve: ele fala `PostgrestError`, e o Storage devolve
  // `StorageError`. E a decisão é outra — uma assinatura que falha deixa a
  // miniatura sem carregar, e a tela ao redor (nome, autor, data, download)
  // continua certa. Derrubar a página por causa da imagem seria trocar uma
  // falha parcial por uma total.
  //
  // O que não pode é sumir: sem esta linha, um bucket renomeado ou uma policy
  // de Storage mexida apaga as artes de todas as telas e a única pista é uma
  // moldura cinza. A regra é "nenhuma leitura falha calada", e o mínimo para
  // cumpri-la aqui é o log.
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrls(doBucket, 3600);
  if (error) console.error("[storage:assinar]", error);

  const mapa: Record<string, string> = {};
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) mapa[item.path] = item.signedUrl;
  }
  return mapa;
}

/**
 * O endereço final de uma arte: o assinado quando existe, o cru quando é link.
 *
 * ---------------------------------------------------------------------------
 * **O QUE NÃO É ENDEREÇO VIRA NULO, e não `src` de uma imagem quebrada.**
 *
 * O `?? caminho` existe para o que já é endereço: um `https://` de fora e um
 * `/exemplos/arte-1.svg` do próprio site. Mas ele também deixava passar o
 * caminho CRU do bucket — `clientes/uuid/arte.png` — no caso em que a
 * assinatura falhou. Aquilo não é URL de nada: o `<img>` pede, o servidor
 * responde 404, e o que aparece é o ícone de imagem quebrada.
 *
 * E quebrada é pior que ausente, porque as telas já têm um estado desenhado
 * para "sem arte" — na grade do Feed é o tema da peça no lugar da miniatura,
 * justamente para que um buraco não pareça imagem que não carregou. Devolvendo
 * nulo, esse estado aparece; devolvendo o caminho, ele nunca é alcançado.
 *
 * A pergunta é a mesma de `assinarArquivos`, do outro lado: lá ela decide o
 * que MANDAR assinar, aqui o que aceitar de volta sem assinatura.
 * ---------------------------------------------------------------------------
 */
export function enderecoDaArte(
  caminho: string | null,
  assinadas: Record<string, string>,
): string | null {
  if (!caminho) return null;
  const assinada = assinadas[caminho];
  if (assinada) return assinada;
  return ehEndereco(caminho) ? caminho : null;
}

/** Dá para pôr num `src`? Caminho de bucket não dá — ele precisa ser assinado. */
function ehEndereco(valor: string): boolean {
  return /^(https?:\/\/|\/|data:|blob:)/i.test(valor);
}

/** Um ponto marcado sobre o arquivo de uma entrega de demanda (0165). */
export type MarcaNaEntrega = {
  id: string;
  /** Nulos quando a marca é de uma página de PDF (0171). */
  x: number | null;
  y: number | null;
  /** O instante do vídeo, em segundos. */
  tempo?: number | null;
  /** A página do PDF. */
  pagina?: number | null;
  texto: string;
  autor: string;
  minha: boolean;
};

/**
 * As marcas de um conjunto de arquivos entregues, por arquivo. Uma ida ao
 * banco para a lista inteira — a fila de aprovações e o painel da etapa
 * chamam com todos os arquivos da tela.
 */
export async function marcasDasEntregas(
  entregaIds: string[],
): Promise<Map<string, MarcaNaEntrega[]>> {
  const mapa = new Map<string, MarcaNaEntrega[]>();
  if (entregaIds.length === 0) return mapa;

  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "os pontos marcados nas entregas",
    await supabase
      .from("entrega_marcas")
      .select("id, entrega_id, autor_id, x, y, tempo, pagina, texto")
      .in("entrega_id", entregaIds)
      .order("created_at"),
  );
  if (linhas.length === 0) return mapa;

  const { data: quem } = await supabase.auth.getUser();
  const euId = quem.user?.id ?? null;
  const pessoas = ouFalha(
    "quem marcou os pontos",
    // Pela função (0183), e com a empresa: quem lê a marca precisa saber de
    // que lado ela veio.
    await supabase.rpc("quem_sao", {
      p_ids: [...new Set(linhas.map((l) => l.autor_id))],
    }),
  );
  const nomes = new Map(
    pessoas.map((p) => [p.id, p.empresa ? `${p.nome} · ${p.empresa}` : p.nome]),
  );

  for (const l of linhas) {
    const lista = mapa.get(l.entrega_id) ?? [];
    lista.push({
      id: l.id,
      x: l.x === null ? null : Number(l.x),
      y: l.y === null ? null : Number(l.y),
      tempo: l.tempo === null ? null : Number(l.tempo),
      pagina: l.pagina,
      texto: l.texto,
      autor: nomes.get(l.autor_id) ?? "Cliente",
      minha: l.autor_id === euId,
    });
    mapa.set(l.entrega_id, lista);
  }
  return mapa;
}
