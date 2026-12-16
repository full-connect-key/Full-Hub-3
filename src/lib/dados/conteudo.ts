import "server-only";

import { obterUsuario } from "@/lib/auth/dal";
import { ouFalha } from "./consulta";

import {
  colunasDoConteudo,
  type Conteudo,
  type RodadaDoHistorico,
} from "@/lib/aprovacoes/conteudo";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { StatusRodada } from "@/lib/supabase/database.types";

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
  const quem = { user: await obterUsuario() };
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

  const quem = { user: await obterUsuario() };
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
