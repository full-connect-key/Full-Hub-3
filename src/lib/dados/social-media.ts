import "server-only";

import type { SubtaskStatus } from "@/lib/supabase/database.types";
import {
  assinarArquivos,
  comentariosDe,
  historicoDeAprovacoes,
  nomesDe,
  type ComentarioDoConteudo,
} from "@/lib/dados/conteudo";
import {
  deslocarMes,
  type CaixinhaDoPost,
  type EtapaDoMes,
} from "@/lib/dominio/posts";
import { ouFalha } from "./consulta";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { RodadaDoHistorico } from "@/lib/aprovacoes/conteudo";
import type {
  ArquivoDaVersao,
  ContentStatus,
  PlataformaSocial,
  PostMidia,
  SocialFlowPapel,
  TaskStatus,
} from "@/lib/supabase/database.types";

/**
 * O Social Media do lado da AGÊNCIA.
 *
 * **Arquivo separado de `lib/dados/posts.ts`, e a separação é o ponto.** Aquele
 * monta o que o cliente enxerga e nunca traz post em produção; este monta o
 * que a equipe vê, que é tudo. Compartilhar a consulta levaria a um `if` no
 * meio de cada `select`, e o `if` errado ali é material da agência aparecendo
 * na tela de quem não devia ver — o erro mais caro que este produto pode ter.
 *
 * **Nenhuma consulta repete filtro de permissão.** `posts_select` fecha em
 * `is_staff()` desde a 0032. Repetir aqui criaria o segundo lugar onde a regra
 * pode divergir, e é sempre o segundo que esquece.
 */

const BUCKET = "posts-artes";

// String literal, e nao concatenacao: o supabase-js tipa o retorno a partir do
// TEXTO do select, e um `+` no meio apaga esse tipo.
// prettier-ignore
const COLUNAS = "id, client_id, tema, legenda, pauta, copy, campanha_rotulo, data_publicacao, horario, plataformas, formato, midia, video_url, video_caminho, status, arte_url, thumbnail_url, versao_atual, prazo_aprovacao, enviado_em, responsavel_id, criado_por, social_task_id";

export type PostDaAgencia = {
  id: string;
  clienteId: string;
  cliente: string;
  tema: string;
  legenda: string | null;
  /** O que o post vai dizer, escrito na etapa Pauta. Conversa interna. */
  pauta: string | null;
  copy: string | null;
  /** A campanha a que o post se refere (0203). */
  campanha: string | null;
  /** NULA enquanto ninguém definiu (0044). O mês abre em branco e quem produz
   *  distribui — e o post sem data aparece na faixa "sem data ainda", não no
   *  calendário, porque não há célula onde ele caiba. */
  dataPublicacao: string | null;
  horario: string | null;
  plataformas: PlataformaSocial[];
  formato: string | null;
  midia: PostMidia;
  videoUrl: string | null;
  /** O vídeo dentro do Full Hub, já com URL assinada quando existe (0120). */
  videoCaminho: string | null;
  videoAssinado: string | null;
  status: ContentStatus;
  /** A CAPA — num carrossel, o primeiro slide. Já assinada para a tela. */
  arteUrl: string | null;
  thumbnailUrl: string | null;
  versaoAtual: number;
  enviadoEm: string | null;
  responsavelId: string | null;
  responsavel: string | null;
  criadoPor: string | null;
  criadorNome: string | null;
  /** Há rodada interna aprovada na versão corrente. */
  avalInterno: boolean;
  /** Há rodada de cliente esperando decisão. */
  esperandoCliente: boolean;
  /** A rodada de aval interno esperando decisão, para aprovar no próprio post. */
  avalPendenteId: string | null;
  /**
   * A DEMANDA DO MÊS DE SOCIAL deste post (0088).
   *
   * Nula no post avulso, e é caso normal: quem clica em "Novo post" não passa
   * por `abrir_mes_de_social()`, então não há mês a nomear nem corrente a
   * carregar — ele volta a se comportar como um post anterior à 0045.
   */
  socialTaskId: string | null;
  /**
   * O post já foi programado? (decisão do usuário)
   *
   * ---------------------------------------------------------------------
   * **É DERIVADO DA CAIXINHA DA ÚLTIMA ETAPA, e não uma coluna nova.**
   *
   * O pedido foi *"que o social media possa marcar em algum lugar dentro da
   * parte interna de social, se o post já foi programado ou não"* — e o
   * lugar já existia desde a 0045: fechar o último elo da corrente é
   * exatamente isso. O que faltava era ele ser um FATO VISÍVEL sobre o post,
   * e não uma linha dentro de um painel que só abre quando alguém clica
   * nele.
   *
   * Uma coluna `programado` ao lado criaria duas verdades sobre o mesmo
   * fato, e elas divergiriam no primeiro pedido de ajustes do cliente — que
   * desmarca a caixinha e não teria como desmarcar a coluna. É a mesma razão
   * pela qual bloqueio de subtarefa não é status, atraso do Financeiro não é
   * coluna e a mão do post não é gravada.
   *
   * **A pergunta é pelo PAPEL `pos_entrega`, nunca pelo nome "Programar"**
   * (0087): a corrente é editável por conta, e um fluxo que chame esse elo
   * de "Agendar na rede" deixaria o selo apagado para sempre — sem erro em
   * lugar nenhum, que é o modo de falha desta casa.
   * ---------------------------------------------------------------------
   */
  programado: boolean;
};

type Linha = {
  id: string;
  client_id: string;
  tema: string;
  campanha_rotulo: string | null;
  legenda: string | null;
  pauta: string | null;
  copy: string | null;
  data_publicacao: string | null;
  horario: string | null;
  plataformas: PlataformaSocial[];
  formato: string | null;
  midia: PostMidia;
  video_url: string | null;
  video_caminho: string | null;
  status: ContentStatus;
  arte_url: string | null;
  thumbnail_url: string | null;
  versao_atual: number;
  prazo_aprovacao: string | null;
  enviado_em: string | null;
  responsavel_id: string | null;
  criado_por: string | null;
  social_task_id: string | null;
};

async function montar(linhas: Linha[]): Promise<PostDaAgencia[]> {
  if (linhas.length === 0) return [];

  const supabase = await criarClienteServidor();
  const ids = linhas.map((l) => l.id);

  // AS ETAPAS `pos_entrega` DOS MESES DESTES POSTS, para o selo "Programado".
  //
  // Duas idas e nunca um embutido: o PostgREST recusa o `select` INTEIRO
  // quando não resolve a relação pelo nome escrito, e foi assim que uma
  // campanha recém-criada não apareceu em lugar nenhum. É a mesma decisão do
  // nome da campanha na faixa de novidades.
  //
  // E só a `pos_entrega`: as outras interessam ao painel do post aberto, e
  // trazer a corrente inteira de dez meses para desenhar um selo é pagar caro
  // por um booleano.
  const mesesDosPosts = [
    ...new Set(
      linhas.map((l) => l.social_task_id).filter((i): i is string => !!i),
    ),
  ];
  const ultimasEtapas = mesesDosPosts.length
    ? ouFalha(
        "a última etapa dos meses de social",
        await supabase
          .from("subtasks")
          .select("id")
          .in("task_id", mesesDosPosts)
          .eq("social_papel", "pos_entrega"),
      )
    : [];

  const [{ data: clientes }, nomes, assinadas, { data: rodadas }, marcadas] =
    await Promise.all([
      supabase
        .from("clients")
        .select("id, nome_empresa")
        .in("id", [...new Set(linhas.map((l) => l.client_id))]),
      nomesDe([
        ...linhas.map((l) => l.responsavel_id),
        ...linhas.map((l) => l.criado_por),
      ]),
      assinarArquivos(BUCKET, [
        ...linhas.map((l) => l.thumbnail_url ?? l.arte_url),
        // O VÍDEO VAI NA MESMA IDA (0120). `assinarArquivos` já deduplica e
        // já descarta o que é nulo, então a lista maior não custa consulta
        // nenhuma — e uma segunda chamada só para o vídeo seria uma ida ao
        // banco por tela de calendário.
        ...linhas.map((l) => l.video_caminho),
      ]),
      // AS RODADAS DE TODOS OS POSTS NUMA CONSULTA SÓ. Uma por post seria uma
      // consulta por linha do calendário — e o mês cheio tem trinta.
      supabase
        .from("approval_rounds")
        .select("id, content_id, escopo, status, numero_rodada")
        .eq("content_type", "post")
        .in("content_id", ids),
      ultimasEtapas.length
        ? supabase
            .from("post_etapa_progresso")
            .select("post_id")
            .in("post_id", ids)
            .in(
              "subtask_id",
              ultimasEtapas.map((e) => e.id),
            )
            .eq("concluido", true)
        : Promise.resolve({ data: [] as { post_id: string }[], error: null }),
    ]);

  const nomeDoCliente = new Map(
    (clientes ?? []).map((c) => [c.id, c.nome_empresa]),
  );
  const programados = new Set((marcadas.data ?? []).map((m) => m.post_id));
  const porPost = new Map<
    string,
    { id: string; escopo: string; status: string; numero_rodada: number }[]
  >();
  for (const r of rodadas ?? []) {
    const atual = porPost.get(r.content_id) ?? [];
    atual.push(r);
    porPost.set(r.content_id, atual);
  }

  return linhas.map((l) => {
    const minhas = porPost.get(l.id) ?? [];
    const caminho = l.thumbnail_url ?? l.arte_url;
    return {
      id: l.id,
      clienteId: l.client_id,
      cliente: nomeDoCliente.get(l.client_id) ?? "—",
      tema: l.tema,
      legenda: l.legenda,
      pauta: l.pauta,
      copy: l.copy,
      campanha: l.campanha_rotulo,
      dataPublicacao: l.data_publicacao,
      horario: l.horario ? l.horario.slice(0, 5) : null,
      plataformas: l.plataformas,
      formato: l.formato,
      midia: l.midia,
      videoUrl: l.video_url,
      videoCaminho: l.video_caminho,
      videoAssinado: l.video_caminho
        ? (assinadas[l.video_caminho] ?? null)
        : null,
      status: l.status,
      arteUrl: l.arte_url,
      // O bucket é privado de propósito: arte de post não publicado é material
      // da agência. A URL assinada vale uma hora.
      thumbnailUrl: caminho ? (assinadas[caminho] ?? null) : null,
      versaoAtual: l.versao_atual,
      enviadoEm: l.enviado_em,
      responsavelId: l.responsavel_id,
      responsavel: l.responsavel_id
        ? (nomes.get(l.responsavel_id) ?? null)
        : null,
      criadoPor: l.criado_por,
      criadorNome: l.criado_por ? (nomes.get(l.criado_por) ?? null) : null,
      socialTaskId: l.social_task_id,
      avalInterno: minhas.some(
        (r) =>
          r.escopo === "interna" &&
          r.status === "aprovada" &&
          r.numero_rodada >= l.versao_atual,
      ),
      esperandoCliente: minhas.some(
        (r) => r.escopo === "cliente" && r.status === "pendente",
      ),
      avalPendenteId:
        minhas.find((r) => r.escopo === "interna" && r.status === "pendente")
          ?.id ?? null,
      programado: programados.has(l.id),
    };
  });
}

export type FiltrosDaAgencia = {
  /** `AAAA-MM`. Sem ele, a lista traz o mês corrente e os dois seguintes. */
  mes?: string;
  clienteId?: string;
  /** `meus` filtra por responsável; `sem_dono` pelos que ninguém pegou. */
  foco?: "todos" | "meus" | "sem_dono";
  usuarioId?: string;
  /** A vertente do mês (0200): só os posts do social daquela vertente. */
  vertenteId?: string;
};

/** Os posts do mês, para o calendário. */
export async function postsDoMesDaAgencia(
  mes: string,
  filtros: Omit<FiltrosDaAgencia, "mes"> = {},
): Promise<PostDaAgencia[]> {
  const supabase = await criarClienteServidor();

  // O intervalo fecha no primeiro dia do mês seguinte, exclusivo: `lt` evita a
  // conta de quantos dias tem fevereiro.
  let consulta = supabase
    .from("posts")
    .select(COLUNAS)
    .gte("data_publicacao", `${mes}-01`)
    .lt("data_publicacao", `${deslocarMes(mes, 1)}-01`)
    .order("data_publicacao")
    .order("horario", { nullsFirst: true });

  if (filtros.clienteId) consulta = consulta.eq("client_id", filtros.clienteId);
  if (filtros.foco === "meus" && filtros.usuarioId) {
    consulta = consulta.eq("responsavel_id", filtros.usuarioId);
  }
  if (filtros.foco === "sem_dono")
    consulta = consulta.is("responsavel_id", null);

  // O MÊS DE UMA VERTENTE (0200) mostra só os posts dela: a conta com duas
  // vertentes tem dois socials no mesmo mês.
  if (filtros.vertenteId) {
    const meses = ouFalha(
      "os meses da vertente",
      await supabase
        .from("tasks")
        .select("id")
        .eq("vertente_id", filtros.vertenteId)
        .eq("social_do_mes", `${mes}-01`),
    );
    consulta = consulta.in(
      "social_task_id",
      meses.length
        ? meses.map((m) => m.id)
        : ["00000000-0000-0000-0000-000000000000"],
    );
  }

  const data = ouFalha("os posts do social", await consulta);
  return montar((data ?? []) as Linha[]);
}

/**
 * A fila da lista, ordenada por data.
 *
 * **Traz três meses e não o mês corrente**, ao contrário do calendário: quem
 * abre a lista está procurando trabalho, e o que ele tem para fazer hoje quase
 * sempre publica no mês que vem. Um recorte mensal aqui esconderia metade da
 * fila no dia 28.
 */
export async function filaDaAgencia(
  filtros: FiltrosDaAgencia = {},
): Promise<PostDaAgencia[]> {
  const supabase = await criarClienteServidor();
  const hoje = new Date().toISOString().slice(0, 7);

  // OS SEM DATA ENTRAM NA FILA, e é `or` e não uma segunda consulta: desde a
  // 0044 o mês abre em branco, e o post que ninguém datou é exatamente o que
  // alguém precisa pegar. Deixá-lo de fora faria a lista dizer que não há
  // trabalho no dia seguinte ao de abrir o mês inteiro.
  let consulta = supabase
    .from("posts")
    .select(COLUNAS)
    .or(
      `and(data_publicacao.gte.${deslocarMes(hoje, -1)}-01,data_publicacao.lt.${deslocarMes(hoje, 3)}-01),data_publicacao.is.null`,
    )
    .order("data_publicacao", { nullsFirst: true })
    .limit(200);

  if (filtros.clienteId) consulta = consulta.eq("client_id", filtros.clienteId);
  if (filtros.foco === "meus" && filtros.usuarioId) {
    consulta = consulta.eq("responsavel_id", filtros.usuarioId);
  }
  if (filtros.foco === "sem_dono")
    consulta = consulta.is("responsavel_id", null);

  const data = ouFalha("os posts do mês no social", await consulta);
  return montar((data ?? []) as Linha[]);
}

export type VersaoDoPost = {
  id: string;
  numero: number;
  legenda: string | null;
  notas: string | null;
  autor: string | null;
  quando: string;
  /** Os slides, já com URL assinada. Vazio quando a versão é de imagem única. */
  arquivos: (ArquivoDaVersao & { assinada: string | null })[];
  arteUrl: string | null;
  arteAssinada: string | null;
  videoUrl: string | null;
  /** O vídeo dentro do Full Hub, já com URL assinada quando existe (0120). */
  videoCaminho: string | null;
  videoAssinado: string | null;
};

/** Uma etapa do post extra (0212): subtarefa da task criada junto dele. */
export type EtapaDoPostExtra = {
  id: string;
  taskId: string;
  titulo: string;
  responsavel: string | null;
  prazo: string | null;
  status: SubtaskStatus;
};

/** Um post com o histórico, para o editor. */
export async function obterPostDaAgencia(id: string): Promise<{
  post: PostDaAgencia;
  versoes: VersaoDoPost[];
  /** As etapas do MÊS deste post. Vazio no post avulso, que não tem mês. */
  etapas: EtapaDoMes[];
  /** As caixinhas DESTE post, uma por etapa do mês. */
  caixinhas: CaixinhaDoPost[];
  /**
   * Quantas rodadas de cliente deste post já foram APROVADAS.
   *
   * É o `k` de `portaoDoPost()` — pendente, recusada e rejeitada não contam,
   * que é a regra da 0023: pedir aprovação não é ter aprovação. Sai das
   * rodadas que `montar()` já leu, sem consulta nova.
   */
  aprovacoesDoCliente: number;
  referencias: ReferenciaDoPost[];
  /**
   * O portão da vez do MÊS, as peças do próximo lote e o que falta.
   *
   * Nulo no post avulso, que não tem mês — e é por isso que ele é lido aqui e
   * não na página: o editor abre um post, e quem sabe se ele pertence a um mês
   * é esta consulta. Pedir na página obrigaria a tela a perguntar duas vezes
   * qual é a demanda dele.
   */
  portao: PortaoDoMes | null;
  /**
   * A conversa sobre esta peça — a da peça e a de cada card (0126).
   *
   * **É A MESMA LEITURA DO PORTAL, e não uma cópia.** `comentariosDe()` já
   * monta o autor, a organização e o escopo do card; uma segunda consulta aqui
   * nomearia as mesmas colunas num segundo lugar, e a que divergiria é esta —
   * a do lado que se abre menos.
   *
   * **E ela vem no mesmo pacote do post, e não da página**, pela razão
   * escrita em `portao` logo acima: o editor abre UM post, e quem sabe o que
   * aquele post carrega é esta consulta. Pedir na página obrigaria a tela a
   * perguntar duas vezes de qual material é a conversa.
   */
  comentarios: ComentarioDoConteudo[];
  /**
   * O HISTÓRICO DE APROVAÇÕES DESTA PEÇA (item 17), as internas inclusive.
   *
   * **O editor não tinha nenhum**, e é a metade do item que não é de desenho:
   * o post passa pelo mesmo motor da etapa de demanda desde a 0032 — rodada
   * interna, envio ao cliente, decisão com autor, data e comentário — e nada
   * disso aparecia na tela em que ele é produzido. O pedido de ajustes do
   * cliente ficava na rodada, que esta tela não mostrava.
   *
   * **E ela vem no mesmo pacote do post**, pela razão escrita em `comentarios`
   * logo acima: o editor abre UM post, e quem sabe o que ele carrega é esta
   * consulta.
   */
  historico: RodadaDoHistorico[];
  /** As etapas do post extra (0212), quando ele não tem mês. */
  etapasExtra: EtapaDoPostExtra[];
} | null> {
  const supabase = await criarClienteServidor();

  // A ORDEM IMPORTA: `ouFalha` primeiro, `if (!data)` depois. Sem linha é a
  // RLS dizendo "este post não é seu" e a tela responde 404; erro é o `select`
  // recusado, que virava o mesmo 404 — e aí "post não encontrado" aparecia
  // para um post que existe.
  const data = ouFalha(
    "o post do social",
    await supabase.from("posts").select(COLUNAS).eq("id", id).maybeSingle(),
  );
  if (!data) return null;

  const linha = data as Linha;
  const [post] = await montar([linha]);

  // As rodadas de cliente já aprovadas: a conta de `portaoDoPost()`. Consulta
  // própria e não um campo em `montar()` — o calendário do mês desenha trinta
  // cartões e nenhum deles pergunta em que portão cada post está.
  const aprovadas = ouFalha(
    "as rodadas de cliente do post",
    await supabase
      .from("approval_rounds")
      .select("id")
      .eq("content_type", "post")
      .eq("content_id", id)
      .eq("escopo", "cliente")
      .eq("status", "aprovada"),
  );

  const [corrente, portao] = linha.social_task_id
    ? await Promise.all([
        correnteDoMes(linha.social_task_id),
        portaoDoMes(linha.social_task_id),
      ])
    : [{ etapas: [], caixinhas: [] }, null];

  const versoes = ouFalha(
    "as versões do post",
    await supabase
      .from("post_versions")
      .select("*")
      .eq("post_id", id)
      .order("numero_versao", { ascending: false }),
  );
  const caminhos = versoes.flatMap((v) => [
    v.arte_url,
    // O vídeo desta versão, para o histórico poder tocá-lo (0120).
    v.video_caminho,
    ...((v.arquivos ?? []) as ArquivoDaVersao[]).flatMap((a) => [
      a.url,
      a.thumbnail_url ?? null,
    ]),
  ]);
  const assinadas = await assinarArquivos(BUCKET, caminhos);
  const nomes = await nomesDe(versoes.map((v) => v.criado_por));

  // AS ETAPAS DO POST EXTRA (0212): ele não tem mês, e a corrente dele é a
  // task criada junto, com as etapas que a pessoa definiu ao abrir.
  let etapasExtra: EtapaDoPostExtra[] = [];
  if (!linha.social_task_id) {
    const ligacao = ouFalha(
      "a task do post extra",
      await supabase
        .from("posts")
        .select("task_extra_id")
        .eq("id", id)
        .limit(1),
    );
    const taskExtra = ligacao[0]?.task_extra_id ?? null;
    if (taskExtra) {
      const subs = ouFalha(
        "as etapas do post extra",
        await supabase
          .from("subtasks")
          .select("id, task_id, titulo, responsavel_id, prazo, status")
          .eq("task_id", taskExtra)
          .order("ordem"),
      );
      const quem = await nomesDe(subs.map((s) => s.responsavel_id));
      etapasExtra = subs.map((s) => ({
        id: s.id,
        taskId: s.task_id,
        titulo: s.titulo,
        responsavel: s.responsavel_id
          ? (quem.get(s.responsavel_id) ?? null)
          : null,
        prazo: s.prazo,
        status: s.status,
      }));
    }
  }

  return {
    post,
    etapasExtra,
    etapas: corrente.etapas,
    caixinhas: corrente.caixinhas.filter((c) => c.postId === id),
    aprovacoesDoCliente: aprovadas.length,
    referencias: await referenciasDoPost(id),
    portao,
    comentarios: await comentariosDe({ tipo: "post", id }),
    // UM ID NUMA CHAMADA QUE ACEITA N: o editor abre um post, e a função é a
    // mesma que a árvore da campanha chama com cinquenta — uma versão de um
    // id só seria a segunda leitura da mesma pergunta.
    historico: (await historicoDeAprovacoes("post", [id])).get(id) ?? [],
    versoes: versoes.map((v) => ({
      id: v.id,
      numero: v.numero_versao,
      legenda: v.legenda,
      notas: v.notas_mudanca,
      autor: v.criado_por ? (nomes.get(v.criado_por) ?? null) : null,
      quando: v.created_at,
      arquivos: ((v.arquivos ?? []) as ArquivoDaVersao[]).map((a) => ({
        ...a,
        assinada:
          assinadas[a.thumbnail_url ?? a.url] ?? assinadas[a.url] ?? null,
      })),
      arteUrl: v.arte_url,
      arteAssinada: v.arte_url ? (assinadas[v.arte_url] ?? null) : null,
      videoUrl: v.video_url,
      videoCaminho: v.video_caminho,
      videoAssinado: v.video_caminho
        ? (assinadas[v.video_caminho] ?? null)
        : null,
    })),
  };
}

/**
 * A CORRENTE DO MÊS: as etapas, e as caixinhas de todos os posts dele.
 *
 * -------------------------------------------------------------------------
 * **UMA FUNÇÃO E NÃO DUAS**, e as duas leituras saem da mesma ida ao banco.
 *
 * `etapasDoMes()` e `caixinhasDoMes()` separadas liam a MESMA tabela duas
 * vezes — o "12 de 18" de cada etapa é a contagem das caixinhas dela. Duas
 * consultas dariam dois números para o mesmo fato no instante em que alguém
 * marcasse uma caixa entre elas, que é a razão de `carga_do_dia()` ser a
 * fonte única desde a 0035.
 *
 * A contagem é feita AQUI e não por `progresso_da_etapa()`: aquela função
 * existe para o SQL perguntar de dentro de um trigger, e uma chamada por
 * etapa seriam cinco idas ao banco para somar linhas que esta consulta já
 * trouxe inteiras.
 * -------------------------------------------------------------------------
 *
 * Consulta própria e não um `join` no `select` do post: a corrente só é lida
 * no detalhe, e trazê-la no `COLUNAS` faria o calendário do mês carregar
 * cinco etapas e trinta caixinhas por post — para desenhar cartões que não
 * mostram etapa nenhuma.
 */
export async function correnteDoMes(taskId: string): Promise<{
  etapas: EtapaDoMes[];
  caixinhas: CaixinhaDoPost[];
}> {
  const supabase = await criarClienteServidor();

  // AS ETAPAS SÃO AS SUBTAREFAS COM `social_papel` PREENCHIDO, e a pergunta é
  // essa e não "as subtarefas do mês": uma demanda de social pode ganhar uma
  // etapa à mão como qualquer outra — alguém acrescenta "Conferir os direitos
  // de imagem" —, e ela não é elo da corrente. Sem o filtro ela ganharia
  // caixinha por post e entraria no "3 de 5" do cabeçalho.
  const etapas = ouFalha(
    "as etapas do mês de social",
    await supabase
      .from("subtasks")
      .select(
        "id, ordem, titulo, responsavel_id, status, data_inicio, prazo, estimativa_minutos, social_papel, social_campo, social_portao, aviso_geracao, social_junto_da_anterior",
      )
      .eq("task_id", taskId)
      .not("social_papel", "is", null)
      .order("ordem"),
  );

  if (etapas.length === 0) return { etapas: [], caixinhas: [] };

  const marcacoes = ouFalha(
    "as caixinhas do mês de social",
    await supabase
      .from("post_etapa_progresso")
      .select("post_id, subtask_id, concluido, observacao")
      .in(
        "subtask_id",
        etapas.map((e) => e.id),
      ),
  );

  const nomes = await nomesDe(etapas.map((e) => e.responsavel_id));

  const feitos = new Map<string, number>();
  const total = new Map<string, number>();
  for (const m of marcacoes) {
    total.set(m.subtask_id, (total.get(m.subtask_id) ?? 0) + 1);
    if (m.concluido)
      feitos.set(m.subtask_id, (feitos.get(m.subtask_id) ?? 0) + 1);
  }

  return {
    etapas: etapas.map((e) => ({
      id: e.id,
      ordem: e.ordem,
      titulo: e.titulo,
      responsavelId: e.responsavel_id,
      responsavel: e.responsavel_id
        ? (nomes.get(e.responsavel_id) ?? null)
        : null,
      status: e.status,
      dataInicio: e.data_inicio,
      prazo: e.prazo,
      estimativaMinutos: e.estimativa_minutos,
      // O `not is null` acima garante o papel; o `!` é para o tipo, que não
      // sabe ler o filtro do PostgREST.
      papel: e.social_papel!,
      campo: e.social_campo,
      portao: e.social_portao,
      juntoDaAnterior: e.social_junto_da_anterior,
      avisoGeracao: e.aviso_geracao,
      feitos: feitos.get(e.id) ?? 0,
      total: total.get(e.id) ?? 0,
    })),
    caixinhas: marcacoes.map((m) => ({
      postId: m.post_id,
      etapaId: m.subtask_id,
      concluido: m.concluido,
      observacao: m.observacao,
    })),
  };
}

/**
 * ---------------------------------------------------------------------------
 * `minhasEtapasDeSocial()` SAIU, e com ela o bloco Social de Minhas Tasks
 * (migration 0088)
 *
 * Ela lia `post_etapas` por `responsavel_id` e montava a linhagem
 * `conta › demanda do mês › post` à mão, porque a etapa era DO POST: doze
 * posts davam doze linhas "Layout" e o agrupamento era a única coisa que
 * dizia que são o mesmo trabalho.
 *
 * Com a etapa sendo do MÊS, a etapa de Layout é UMA — e ela é uma subtarefa
 * comum, com responsável, prazo, estimativa e status. Então ela já aparece em
 * Minhas Tasks pelo caminho de toda etapa de demanda, com o cronômetro, o
 * botão certo e a linhagem `Cliente · Social de Outubro › Layout` de graça.
 *
 * **Foi APAGADA e não mantida ao lado, que é a decisão da 0023:** uma consulta
 * que nenhuma tela lê é o que alguém reaproveita errado três sprints depois,
 * achando que ela ainda diz a verdade sobre a corrente. O que ficou no lugar
 * é uma linha em `areaDaLinha()`, que responde "social" pelo `social_papel` da
 * própria subtarefa.
 * ---------------------------------------------------------------------------
 */

/**
 * O PORTÃO DA VEZ DO MÊS, as peças que entram no próximo lote, e o que falta.
 *
 * ---------------------------------------------------------------------------
 * **UMA LEITURA E NÃO TRÊS**, e o que a junta é que as três respondem sobre o
 * MESMO botão: qual fase está esperando o cliente, quantas peças vão nela, e
 * por que alguma não vai. Separadas, a tela chamaria três vezes e poderia
 * desenhar "(18)" ao lado de uma recusa que fala de dezenove.
 *
 * **AS TRÊS SÃO `security definer` COM `is_staff()` NA PORTA** (0090), então a
 * recusa chega como ERRO e não como lista vazia — e por isso elas não passam
 * por `ouFalha()`: quem abre esta tela é da equipe por definição (`is_staff()`
 * no módulo desde a 0042), e o que derrubaria a página é um erro de rede. Um
 * portão nulo é a resposta normal: o mês cuja corrente ainda não chegou a
 * nenhuma fase de decisão não tem portão nenhum.
 *
 * `portao_atual_do_mes` devolve `setof subtasks`, então o PostgREST entrega um
 * objeto e não uma lista — ela é `returns public.subtasks`, não `returns
 * table`.
 * ---------------------------------------------------------------------------
 */
export type PortaoDoMes = {
  /** A fase que está esperando a decisão do cliente, ou `null`. */
  etapa: { id: string; titulo: string; papel: SocialFlowPapel } | null;
  /** Quantas peças entram no próximo lote deste portão. */
  pecas: number;
  /** Uma linha por peça que NÃO entra, com o motivo por extenso. */
  falta: { postId: string; tema: string; motivo: string }[];
};

export async function portaoDoMes(taskId: string): Promise<PortaoDoMes> {
  const supabase = await criarClienteServidor();

  const { data: etapa, error: erroDoPortao } = await supabase.rpc(
    "portao_atual_do_mes",
    { p_task_id: taskId },
  );
  if (erroDoPortao) {
    console.error("[consulta:o portão da vez do mês]", erroDoPortao);
    return { etapa: null, pecas: 0, falta: [] };
  }
  if (!etapa?.id || !etapa.social_papel) {
    return { etapa: null, pecas: 0, falta: [] };
  }

  const [elegiveis, pendencias] = await Promise.all([
    supabase.rpc("posts_elegiveis_do_portao", {
      p_task_id: taskId,
      p_etapa_id: etapa.id,
    }),
    supabase.rpc("o_que_falta_no_portao", {
      p_task_id: taskId,
      p_etapa_id: etapa.id,
    }),
  ]);

  if (elegiveis.error) {
    console.error("[consulta:as peças do portão]", elegiveis.error);
  }
  if (pendencias.error) {
    console.error("[consulta:o que falta no portão]", pendencias.error);
  }

  const faltam = (pendencias.data ?? []).map((l) => ({
    postId: l.post_id,
    tema: l.tema,
    motivo: l.motivo,
  }));

  // `pecas` É O TOTAL ELEGÍVEL, e NÃO o total menos o que falta — e eu tinha
  // escrito o contrário aqui, com a conta subtraindo. **Foi o teste de fumaça
  // contra o Postgres que mostrou**, e o erro era caro: a tela dizia "(7)" num
  // mês de 13 e o banco recusava o envio INTEIRO, porque
  // `enviar_mes_ao_cliente` confere `o_que_falta_no_portao()` antes de gravar
  // qualquer coisa. Ela não manda as 7 e deixa 6 para trás.
  //
  // **E ela está certa:** o mês anda junto por padrão (0090), e um portão é do
  // MÊS — mandar 7 de 13 partiria o mês no portão, que é exatamente o que
  // `avanca_em_paralelo` existe para permitir e o que o padrão recusa.
  //
  // Então o número é o que vai sair quando nada mais faltar, e quem desliga o
  // botão é `falta.length > 0`. É a decisão do "Enviar ao cliente" desligado
  // com a razão escrita, e não um número que o clique desmente.
  const pecas = (elegiveis.data ?? []).length;

  return {
    etapa: { id: etapa.id, titulo: etapa.titulo, papel: etapa.social_papel },
    pecas,
    falta: faltam,
  };
}

/** Os posts que ninguém datou ainda — a faixa ao lado da grade do mês. */
export async function postsSemData(
  clienteId?: string,
): Promise<PostDaAgencia[]> {
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("posts")
    .select(COLUNAS)
    .is("data_publicacao", null)
    .order("created_at")
    .limit(200);

  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  const data = ouFalha("os posts sem data", await consulta);
  return montar((data ?? []) as Linha[]);
}

export type ReferenciaDoPost = {
  id: string;
  url: string;
  titulo: string | null;
  quem: string | null;
  quando: string;
  /** Quem pôs pode apagar, e a gestão também — a mesma regra das
   *  Recomendações: a gestão modera apagando, nunca reescrevendo. */
  minha: boolean;
};

export async function referenciasDoPost(
  postId: string,
  usuarioId?: string,
): Promise<ReferenciaDoPost[]> {
  const supabase = await criarClienteServidor();

  const data = ouFalha(
    "as referências do post",
    await supabase
      .from("post_referencias")
      .select("id, url, titulo, adicionado_por, created_at")
      .eq("post_id", postId)
      .order("created_at"),
  );

  const linhas = data ?? [];
  const nomes = await nomesDe(linhas.map((l) => l.adicionado_por));

  return linhas.map((l) => ({
    id: l.id,
    url: l.url,
    titulo: l.titulo,
    quem: l.adicionado_por ? (nomes.get(l.adicionado_por) ?? null) : null,
    quando: l.created_at,
    minha: !!usuarioId && l.adicionado_por === usuarioId,
  }));
}

/**
 * ---------------------------------------------------------------------------
 * OS MESES DE SOCIAL DA AGÊNCIA, para a navegação Conta → Ano → Mês
 *
 * **O MÓDULO TINHA UMA PORTA SÓ, e ela era um recorte de UM mês.** `?mes=` e
 * `?cliente=` existem desde o Sprint 14, e quem queria ver "o social de
 * outubro da Mundo Verde" trocava os dois à mão — num ambiente com dez contas
 * de social e doze meses por ano, são cento e vinte combinações alcançáveis
 * só digitando a URL. O calendário respondia "o que vai ao ar quando" e nada
 * respondia "quais meses existem".
 *
 * **ISTO É UMA CONSULTA, E NÃO UMA FUNÇÃO DE BANCO**, ao contrário das três
 * do portão: aqui não há nada que a RLS não resolva. `tasks_select` já decide
 * quem lê qual demanda, e `posts` já é filtrada por ela — então a pergunta
 * "quais meses existem para mim" se responde com dois `select` e nenhum
 * `security definer`. Uma função definer aqui seria a porta que devolve a
 * carteira de contas da agência para quem tiver a chave anon.
 *
 * **SÃO TRÊS IDAS E NÃO UM `join`**, e os dois motivos são diferentes. As
 * peças vêm à parte pela razão de `correnteDoMes()`: o PostgREST traria uma
 * linha por POST com a demanda repetida, e o que esta tela desenha é uma
 * linha por MÊS. **E o nome da empresa vem à parte pela razão da campanha que
 * não aparecia em lugar nenhum:** o PostgREST recusa o `select` INTEIRO
 * quando não acha a relação pelo nome escrito, e `ouFalha()` transforma isso
 * em erro de página em vez de lista vazia — mas o jeito de não ter o problema
 * é não escrever o embutido. Duas idas custam menos que essa classe de bug.
 * ---------------------------------------------------------------------------
 */
export type SituacaoDoMes = "producao" | "concluidos" | "arquivados" | "todos";

export type MesDeSocial = {
  taskId: string;
  clienteId: string;
  cliente: string;
  /** `AAAA-MM-DD`, sempre no dia 1 — é a coluna `tasks.social_do_mes`. */
  mes: string;
  /** A vertente do mês (0200): uma conta com vertentes tem um social por vertente. */
  vertente: { id: string; nome: string } | null;
  status: TaskStatus;
  concluidaEm: string | null;
  arquivadaEm: string | null;
  /** Quantas peças o mês tem. */
  pecas: number;
  /** Quantas o cliente já aprovou. */
  aprovadas: number;
  /** Quantas estão com ele agora, esperando decisão. */
  esperandoCliente: number;
  /**
   * A FASE DA VEZ, e quem está com ela.
   *
   * É a primeira fase do mês que ainda não fechou — a mesma pergunta que a
   * corrente responde no painel do post, aqui reduzida a duas palavras. `null`
   * num mês concluído, e num mês que ainda não ganhou corrente nenhuma.
   *
   * **Ela é o que separa o cartão desta tela de uma linha de inventário.** Sem
   * ela a conta diz quantas peças tem e quantas foram aprovadas, e nada diz o
   * que está acontecendo AGORA nem com quem — que é a pergunta de quem abre o
   * módulo de manhã.
   */
  fase: { titulo: string; responsavel: string | null } | null;
};

export async function mesesDeSocialDaAgencia(
  situacao: SituacaoDoMes = "producao",
  clienteId?: string,
): Promise<MesDeSocial[]> {
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("tasks")
    .select(
      "id, client_id, social_do_mes, status, concluida_em, arquivada_em, vertente_id",
    )
    .not("social_do_mes", "is", null)
    // O RASCUNHO NÃO ENTRA, que é a regra de toda listagem desde a 0028 — e
    // aqui ele é impossível de qualquer forma, porque `abrir_mes_de_social`
    // publica a demanda do mês. O filtro fica porque a regra vale em toda
    // parte, e uma lista que o esquece é a que descobre a exceção depois.
    .not("publicada_em", "is", null)
    .order("social_do_mes", { ascending: false });

  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  // ARQUIVADO É CARIMBO E NÃO STATUS (0086), então o filtro é por coluna nula
  // ou não — e `concluido` e `arquivado` NÃO são a mesma pergunta: um mês
  // concluído há uma semana ainda é o que a agência olha, e arquivado é o que
  // ela parou de olhar. Por isso "Concluídos" exclui o arquivado em vez de
  // incluí-lo: senão a aba de cima mostraria tudo o que a de baixo mostra, e a
  // divisão não dividiria nada.
  if (situacao === "arquivados") {
    consulta = consulta.not("arquivada_em", "is", null);
  } else if (situacao === "concluidos") {
    consulta = consulta.eq("status", "concluido").is("arquivada_em", null);
  } else if (situacao === "producao") {
    consulta = consulta.neq("status", "concluido").is("arquivada_em", null);
  }

  const demandas = ouFalha("os meses de social da agência", await consulta);
  if (demandas.length === 0) return [];

  const contas = [
    ...new Set(
      demandas.map((d) => d.client_id).filter((i): i is string => !!i),
    ),
  ];

  const idsDeVertentes = [
    ...new Set(
      demandas.map((d) => d.vertente_id).filter((i): i is string => !!i),
    ),
  ];
  const nomesDasVertentes = new Map(
    idsDeVertentes.length
      ? ouFalha(
          "as vertentes dos meses de social",
          await supabase
            .from("client_vertentes")
            .select("id, nome")
            .in("id", idsDeVertentes),
        ).map((v) => [v.id, v.nome])
      : [],
  );

  const [pecas, empresas, fases] = await Promise.all([
    supabase
      .from("posts")
      .select("social_task_id, status")
      .in(
        "social_task_id",
        demandas.map((d) => d.id),
      )
      .then((r) => ouFalha("as peças dos meses de social", r)),
    supabase
      .from("clients")
      .select("id, nome_empresa")
      .in("id", contas)
      .then((r) => ouFalha("as contas dos meses de social", r)),
    // A FASE DA VEZ DE CADA MÊS, numa ida só para todos eles.
    //
    // `social_papel is not null` é a mesma pergunta de `correnteDoMes()`, e é
    // essa e não "as subtarefas do mês": uma demanda de social pode ganhar uma
    // etapa à mão como qualquer outra, e ela não é elo da corrente.
    //
    // E o recorte é por `status` e não pela caixinha: a fase do mês fecha
    // quando quem a tem a conclui, e é esse o fato que o cartão mostra. Contar
    // caixinha aqui seriam dezoito linhas por fase para dizer uma palavra.
    supabase
      .from("subtasks")
      .select("task_id, ordem, titulo, status, responsavel_id")
      .in(
        "task_id",
        demandas.map((d) => d.id),
      )
      .not("social_papel", "is", null)
      .neq("status", "concluida")
      .order("ordem")
      .then((r) => ouFalha("as fases dos meses de social", r)),
  ]);

  const nomeDaConta = new Map(empresas.map((c) => [c.id, c.nome_empresa]));

  // A PRIMEIRA DE CADA MÊS, e o `order("ordem")` acima é o que garante que ela
  // chegue primeiro — por isso o `continue` que preserva a já guardada.
  const faseDoMes = new Map<
    string,
    { titulo: string; responsavelId: string | null }
  >();
  for (const f of fases) {
    if (faseDoMes.has(f.task_id)) continue;
    faseDoMes.set(f.task_id, {
      titulo: f.titulo,
      responsavelId: f.responsavel_id,
    });
  }

  const nomes = await nomesDe(
    [...faseDoMes.values()].map((f) => f.responsavelId),
  );

  const total = new Map<string, number>();
  const aprovadas = new Map<string, number>();
  const esperando = new Map<string, number>();
  for (const p of pecas) {
    if (!p.social_task_id) continue;
    total.set(p.social_task_id, (total.get(p.social_task_id) ?? 0) + 1);
    if (p.status === "aprovado") {
      aprovadas.set(
        p.social_task_id,
        (aprovadas.get(p.social_task_id) ?? 0) + 1,
      );
    }
    if (p.status === "em_aprovacao") {
      esperando.set(
        p.social_task_id,
        (esperando.get(p.social_task_id) ?? 0) + 1,
      );
    }
  }

  // A DEMANDA SEM EMPRESA FICA DE FORA, e a navegação é por CONTA: uma linha
  // sem conta não tem grupo onde morar, e inventar um "sem cliente" poria na
  // tela um agrupamento que o produto não tem. `tasks.client_id` é nulável
  // desde a 0004, e `abrir_mes_de_social` sempre a preenche — então o filtro
  // alcança zero linha hoje, e existe para a navegação não quebrar no dia em
  // que um caminho novo deixe uma passar.
  return demandas
    .filter((d): d is typeof d & { client_id: string } => !!d.client_id)
    .map((d) => ({
      taskId: d.id,
      clienteId: d.client_id,
      // O `?? "—"` não é zelo: a RLS pode entregar a demanda e esconder a
      // empresa, e um nome em branco viraria um grupo sem cabeçalho.
      cliente: nomeDaConta.get(d.client_id) ?? "—",
      // O `!` é para o tipo: o `not is null` acima garante a coluna, e o
      // PostgREST não sabe ler o filtro.
      mes: d.social_do_mes!,
      vertente: d.vertente_id
        ? {
            id: d.vertente_id,
            nome: nomesDasVertentes.get(d.vertente_id) ?? "Vertente",
          }
        : null,
      status: d.status,
      concluidaEm: d.concluida_em,
      arquivadaEm: d.arquivada_em,
      pecas: total.get(d.id) ?? 0,
      aprovadas: aprovadas.get(d.id) ?? 0,
      esperandoCliente: esperando.get(d.id) ?? 0,
      fase: faseDoCartao(faseDoMes.get(d.id), nomes),
    }));
}

/** A fase da vez com o nome de quem a tem, ou `null`. */
function faseDoCartao(
  fase: { titulo: string; responsavelId: string | null } | undefined,
  nomes: Map<string, string>,
): MesDeSocial["fase"] {
  if (!fase) return null;
  return {
    titulo: fase.titulo,
    responsavel: fase.responsavelId
      ? (nomes.get(fase.responsavelId) ?? null)
      : null,
  };
}

/**
 * A DEMANDA de um mês de social, pelo par (competência, empresa).
 *
 * **Ela existe porque a tela do mês não sabe o id da demanda dele.** O mês é
 * identificado na URL por `?mes=` e `?cliente=` — uma competência e uma
 * empresa, que é o que o índice escreve no link —, e as quatro ações do mês
 * (apagar, limpar os posts, arquivar, contar o que vai junto) todas recebem
 * `task_id`. Sem esta ponte o botão de apagar o mês não tem o que apagar.
 *
 * **O PAR É A CHAVE, e isso é o índice único da 0061** —
 * `(client_id, social_do_mes)`. É ele que faz abrir o mesmo mês duas vezes
 * acrescentar posts à demanda que já existe em vez de criar uma segunda, e é
 * por isso que esta consulta pode devolver UMA linha: o banco garante que não
 * há duas.
 *
 * **E ela exige a empresa.** Com "Todos os clientes" na barra há tantos meses
 * quantas contas têm social naquela competência, e não há "o mês" para apagar
 * — a tela devolve `null` e a seção de encerrar o mês não é desenhada. Apagar
 * o primeiro que a consulta achasse seria apagar o mês de uma conta que a
 * pessoa não escolheu.
 */
export type DemandaDoMes = {
  taskId: string;
  titulo: string;
  arquivadaEm: string | null;
};

export async function demandaDoMes(
  mes: string,
  clienteId: string,
  vertenteId?: string,
): Promise<DemandaDoMes | null> {
  const supabase = await criarClienteServidor();

  // `?mes=` chega como `AAAA-MM` e a coluna guarda o dia 1 (0061), então o
  // sufixo é escrito aqui em vez de a consulta comparar por prefixo: um
  // `like` numa coluna `date` não usa o índice único e aceitaria um mês
  // vizinho se o formato mudasse.
  // `.limit(1)` e o primeiro, e nunca `.maybeSingle()`: a resposta dele é uma
  // união de duas formas e o genérico de `ouFalha` a resolve para `never` —
  // o erro sai setenta linhas abaixo, num `return`. Está escrito no cabeçalho
  // de `consulta.ts`, e foram seis lugares.
  const linhas = ouFalha(
    "demanda do mês de social",
    await supabase
      .from("tasks")
      .select("id, titulo, arquivada_em")
      .eq("client_id", clienteId)
      .eq("social_do_mes", `${mes}-01`)
      // A VERTENTE (0200): com ela, o mês daquela vertente; sem ela, o
      // primeiro (a conta sem vertente tem um só).
      .or(vertenteId ? `vertente_id.eq.${vertenteId}` : "id.not.is.null")
      .order("created_at")
      .limit(2),
  );

  // SEM VERTENTE ESCOLHIDA E COM DUAS NO MÊS, NÃO HÁ "O MÊS": as ações (apagar,
  // arquivar, registrar) valeriam para uma vertente que ninguém escolheu.
  if (!vertenteId && linhas.length > 1) return null;
  const linha = linhas[0];
  if (!linha) return null;

  return {
    taskId: linha.id,
    titulo: linha.titulo,
    arquivadaEm: linha.arquivada_em,
  };
}

export type OndeMoraOPost = {
  clienteId: string;
  /** `AAAA-MM`, a competência do mês em que ele está. */
  mes: string;
};

/**
 * Onde este post mora: a conta e o mês.
 *
 * ---------------------------------------------------------------------------
 * **ELE EXISTE PORQUE `?post=` SOZINHO DEIXOU DE ABRIR O POST, e todo link do
 * produto é assim.** Relato do usuário: *"quando clico em um post que está em
 * aval interno, a plataforma me direciona para o social geral daquela conta e
 * não direto para o post"*.
 *
 * `/painel/social-media?post=<id>` era um endereço completo enquanto o módulo
 * tinha uma lista corrida de posts. Ele passou a ser Conta → Mês, e quem
 * separa o ÍNDICE do MÊS ABERTO é `?mes=`: sem ele a tela desenha o índice —
 * os cartões das contas —, que é exatamente "o social geral". O `?post=`
 * continuava na URL, lido e ignorado.
 *
 * **E O CONSERTO NÃO É PATCH EM CADA LINK, porque a maioria deles já está
 * GRAVADA no banco de produção.** `notificar()` é chamada de dentro de trigger
 * desde a 0042, com o endereço escrito no corpo da função: os avisos do sino
 * de todo post liberado, de toda decisão do cliente e de todo pedido de ajuste
 * apontam para lá, em linhas que já existem. A busca global monta o mesmo
 * endereço (0073, 0088, 0097), e o resumo da semana também. Reescrever o corpo
 * daquelas funções seria uma migration cujo único efeito é trocar um texto — a
 * decisão dos comentários datados da 0028 e da 0031, e a dos 308 das duas
 * rotas que entraram em Gestão de Tasks.
 *
 * Então quem conserta é a TELA: com `?post=` e sem `?mes=`, ela resolve o par
 * aqui e manda para o endereço canônico. Um lugar, e os links que já existem
 * voltam a funcionar sem ninguém tocar neles.
 * ---------------------------------------------------------------------------
 *
 * **O MÊS SAI DA DEMANDA, e não de `data_publicacao`.** É a lição da 0091
 * inteira: o mês abre em branco (0044), então uma peça sem data pertence a um
 * mês que a data dela não sabe dizer — e a data é de quem produz, que pode
 * trocá-la. `check:cores` varre `gte("data_publicacao"` em `src/` por causa
 * disso. O fato é `posts.social_task_id` (0088) apontando para a demanda, e
 * `tasks.social_do_mes` dizendo qual competência ela é.
 *
 * **A data entra como SEGUNDA resposta, e só para o post avulso** — o story
 * que o cliente pediu hoje, que nasce sem mês nenhum (`social_task_id` nulo).
 * Para ele a competência da data de publicação é a única pergunta que tem
 * resposta, e o mês aberto por ela é onde ele aparece na lista.
 *
 * **Sem as duas, devolve nulo e a tela não redireciona.** Um post avulso sem
 * data não mora em mês nenhum: mandá-lo para o mês corrente abriria uma tela
 * que não é a dele, com a trilha dizendo uma competência inventada. O editor
 * continua abrindo por `?post=` quando o mês vem na URL, que é o caminho de
 * quem chega pelo mês.
 */
export async function ondeMoraOPost(
  postId: string,
): Promise<OndeMoraOPost | null> {
  const supabase = await criarClienteServidor();

  const posts = ouFalha(
    "onde este post mora",
    await supabase
      .from("posts")
      .select("client_id, social_task_id, data_publicacao")
      .eq("id", postId)
      .limit(1),
  );

  const post = posts[0];
  if (!post) return null;

  if (post.social_task_id) {
    const demandas = ouFalha(
      "o mês da demanda deste post",
      await supabase
        .from("tasks")
        .select("social_do_mes")
        .eq("id", post.social_task_id)
        .limit(1),
    );

    const competencia = demandas[0]?.social_do_mes;
    if (competencia) {
      return { clienteId: post.client_id, mes: competencia.slice(0, 7) };
    }
  }

  if (post.data_publicacao) {
    return { clienteId: post.client_id, mes: post.data_publicacao.slice(0, 7) };
  }

  return null;
}

/** As vertentes com social numa competência da conta (0200), para o seletor do mês. */
export async function vertentesDoMesDeSocial(
  mes: string,
  clienteId: string,
): Promise<{ id: string; nome: string }[]> {
  const supabase = await criarClienteServidor();
  const meses = ouFalha(
    "as vertentes do mês de social",
    await supabase
      .from("tasks")
      .select("vertente_id")
      .eq("client_id", clienteId)
      .eq("social_do_mes", `${mes}-01`)
      .not("vertente_id", "is", null),
  );
  const ids = [
    ...new Set(meses.map((m) => m.vertente_id).filter((i): i is string => !!i)),
  ];
  if (ids.length === 0) return [];
  return ouFalha(
    "os nomes das vertentes do mês",
    await supabase
      .from("client_vertentes")
      .select("id, nome")
      .in("id", ids)
      .order("ordem"),
  );
}
