import "server-only";

import { hojeNaAgencia } from "@/lib/dominio/datas";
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

const BUCKET = "posts-artes";

// String literal, e nao concatenacao: o supabase-js tipa o retorno a partir do
// TEXTO do select, e um `+` no meio apaga esse tipo.
// prettier-ignore
const COLUNAS = "id, client_id, tema, legenda, pauta, copy, campanha_rotulo, data_publicacao, horario, plataformas, formato, midia, video_url, video_caminho, status, arte_url, thumbnail_url, versao_atual, prazo_aprovacao, enviado_em, responsavel_id, criado_por, social_task_id, aguardando_material, oculto";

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
  /** Esperando material (0244): não trava as fases do mês. */
  aguardandoMaterial: boolean;
  /** Pauta oculta (0258): fora da lista até o filtro "Ocultos". */
  oculto: boolean;
  socialTaskId: string | null;
  programado: boolean;
};

type Linha = {
  aguardando_material?: boolean;
  oculto?: boolean;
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
  // O POST EXTRA NÃO TEM CAIXINHA DO MÊS: o "programado" dele é a última
  // etapa da demanda (ou do grupo) dele concluída, e quem sabe é o banco
  // (`pecas_programadas`, 0231/0233). Sem isto ele nunca ganhava o selo.
  const extras = linhas.filter((l) => !l.social_task_id).map((l) => l.id);
  if (extras.length > 0) {
    const { data: dosExtras } = await supabase.rpc("pecas_programadas", {
      p_ids: extras,
    });
    for (const id of (dosExtras ?? []) as string[]) programados.add(id);
  }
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
      aguardandoMaterial: l.aguardando_material === true,
      oculto: l.oculto === true,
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
    // O POST EXTRA NÃO TEM MÊS (`social_task_id` nulo) e aparece em todas as
    // vertentes: sem a opção "Todas", sumiria da conta com vertente.
    consulta = meses.length
      ? consulta.or(
          `social_task_id.is.null,social_task_id.in.(${meses.map((m) => m.id).join(",")})`,
        )
      : consulta.is("social_task_id", null);
  }

  const data = ouFalha("os posts do social", await consulta);
  return montar((data ?? []) as Linha[]);
}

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
  aprovacoesDoCliente: number;
  referencias: ReferenciaDoPost[];
  portao: PortaoDoMes | null;
  comentarios: ComentarioDoConteudo[];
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
        .select("task_extra_id, etapa_extra_id")
        .eq("id", id)
        .limit(1),
    );
    const taskExtra = ligacao[0]?.task_extra_id ?? null;
    // DENTRO DO MÊS (0233) as etapas do extra são as filhas do grupo dele; na
    // task avulsa, são as etapas da task.
    const grupoExtra = ligacao[0]?.etapa_extra_id ?? null;
    if (taskExtra) {
      const consulta = supabase
        .from("subtasks")
        .select("id, task_id, titulo, responsavel_id, prazo, status");
      const subs = ouFalha(
        "as etapas do post extra",
        await (grupoExtra
          ? consulta.eq("parent_id", grupoExtra)
          : consulta.eq("task_id", taskExtra)
        ).order("ordem"),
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

export async function correnteDoMes(taskId: string): Promise<{
  etapas: EtapaDoMes[];
  caixinhas: CaixinhaDoPost[];
}> {
  const supabase = await criarClienteServidor();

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
  /** "AAAA-MM": só os sem data DESTE mês (e os avulsos, que não têm mês). */
  mes?: string,
  /** Só os sem data do mês DESTA vertente: as vertentes não se misturam. */
  vertenteId?: string,
): Promise<PostDaAgencia[]> {
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("posts")
    .select(COLUNAS)
    .is("data_publicacao", null)
    .order("created_at")
    .limit(200);

  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  // O SEM DATA DE OUTRO MÊS NÃO APARECE AQUI (relato do usuário: o janeiro
  // aberto com antecedência aparecia dentro de dezembro).
  if (mes && clienteId) {
    const meses = ouFalha(
      "os meses de social da conta",
      await supabase
        .from("tasks")
        .select("id")
        .eq("client_id", clienteId)
        .eq("social_do_mes", `${mes}-01`)
        .or(vertenteId ? `vertente_id.eq.${vertenteId}` : "id.not.is.null"),
    );
    const ids = meses.map((t) => t.id);
    consulta = ids.length
      ? consulta.or(
          `social_task_id.is.null,social_task_id.in.(${ids.join(",")})`,
        )
      : consulta.is("social_task_id", null);
  }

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

  if (situacao === "arquivados") {
    consulta = consulta.not("arquivada_em", "is", null);
  } else if (situacao === "concluidos") {
    consulta = consulta.eq("status", "concluida").is("arquivada_em", null);
  } else if (situacao === "producao") {
    consulta = consulta.neq("status", "concluida").is("arquivada_em", null);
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

/** Posts extras de contas e meses que não têm mês de social aberto. */
export type ExtraSemMes = {
  clienteId: string;
  cliente: string;
  mes: string;
  quantos: number;
};

/**
 * OS POSTS EXTRAS QUE NÃO TÊM MÊS (relato do usuário: o post da Full não
 * aparecia porque a conta não tinha o mês de social aberto). Agrupa por conta
 * e mês para o índice mostrar um atalho.
 */
export async function extrasSemMes(): Promise<ExtraSemMes[]> {
  const supabase = await criarClienteServidor();
  const posts = ouFalha(
    "os posts extras",
    await supabase
      .from("posts")
      .select("client_id, data_publicacao")
      .is("social_task_id", null)
      .not("data_publicacao", "is", null)
      .gte("data_publicacao", `${hojeNaAgencia().slice(0, 7)}-01`)
      .limit(200),
  );
  if (!posts.length) return [];
  const meses = ouFalha(
    "os meses abertos",
    await supabase
      .from("tasks")
      .select("client_id, social_do_mes")
      .not("social_do_mes", "is", null)
      .in("client_id", [...new Set(posts.map((p) => p.client_id))]),
  );
  const abertos = new Set(
    meses.map((m) => `${m.client_id}|${m.social_do_mes!.slice(0, 7)}`),
  );
  const contas = ouFalha(
    "as contas dos posts extras",
    await supabase
      .from("clients")
      .select("id, nome_empresa")
      .in("id", [...new Set(posts.map((p) => p.client_id))]),
  );
  const nomeDa = new Map(contas.map((c) => [c.id, c.nome_empresa]));
  const grupos = new Map<string, ExtraSemMes>();
  for (const p of posts) {
    const mes = p.data_publicacao!.slice(0, 7);
    const chave = `${p.client_id}|${mes}`;
    if (abertos.has(chave)) continue;
    const g = grupos.get(chave);
    if (g) g.quantos += 1;
    else
      grupos.set(chave, {
        clienteId: p.client_id,
        cliente: nomeDa.get(p.client_id) ?? "",
        mes,
        quantos: 1,
      });
  }
  return [...grupos.values()].sort(
    (a, b) => a.cliente.localeCompare(b.cliente) || a.mes.localeCompare(b.mes),
  );
}
