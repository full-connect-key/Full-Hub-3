import "server-only";

import {
  assinarArquivos,
  nomesDe,
  rodadasDo,
  type RodadaDoConteudo,
  type VersaoDoConteudo,
} from "@/lib/dados/conteudo";
import { ouFalha } from "./consulta";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { ArquivoDaVersao } from "@/lib/supabase/database.types";
import { deslocarMes, type PostDoPortal } from "@/lib/dominio/posts";

/**
 * Os posts que o cliente enxerga.
 *
 * **O ISOLAMENTO NÃO MORA AQUI, e é a mesma decisão de `lib/dados/portal.ts`.**
 * `posts_select_cliente` (migration 0032) já recusa o que é de outra empresa e
 * o que ainda não foi enviado — mesmo que esta consulta esqueça o filtro,
 * mesmo que alguém chame a API do Supabase direto com o id na mão. Aqui só
 * montamos o que passou.
 *
 * `clienteId` existe para a visualização administrativa em `/portal/{slug}`.
 * Para a pessoa cliente ele é dispensável; para quem é da equipe NÃO É:
 * `is_staff()` enxerga todos os clientes, e sem ele o portal de uma empresa
 * mostraria o material de outra.
 */

// Uma string literal, e nao uma concatenacao: o supabase-js tipa o retorno a
// partir do TEXTO do select, e um `+` no meio apaga esse tipo.
// prettier-ignore
const COLUNAS = "id, client_id, social_task_id, campanha_rotulo, tema, pauta, legenda, data_publicacao, horario, plataformas, formato, midia, status, video_url, video_caminho, arte_url, thumbnail_url, versao_atual, prazo_aprovacao, enviado_em";

type LinhaDePost = {
  id: string;
  client_id: string;
  social_task_id: string | null;
  campanha_rotulo: string | null;
  pauta: string | null;
  tema: string;
  legenda: string | null;
  data_publicacao: string | null;
  horario: string | null;
  plataformas: PostDoPortal["plataformas"];
  formato: string | null;
  midia: PostDoPortal["midia"];
  status: PostDoPortal["status"];
  video_url: string | null;
  video_caminho: string | null;
  arte_url: string | null;
  thumbnail_url: string | null;
  versao_atual: number;
  prazo_aprovacao: string | null;
  enviado_em: string | null;
};

function montar(
  linha: LinhaDePost,
  rodada: RodadaDoConteudo | undefined,
  nomes: Map<string, string>,
  portao?: { etapa: string; texto: string | null } | null,
  programado = false,
): PostDoPortal {
  return {
    id: linha.id,
    clienteId: linha.client_id,
    tema: linha.tema,
    legenda: linha.legenda,
    pauta: linha.pauta ?? null,
    dataPublicacao: linha.data_publicacao,
    mesId: linha.social_task_id,
    campanha: linha.campanha_rotulo,
    horario: linha.horario ? linha.horario.slice(0, 5) : null,
    plataformas: linha.plataformas,
    formato: linha.formato,
    midia: linha.midia,
    status: linha.status,
    videoUrl: linha.video_url,
    videoCaminho: linha.video_caminho,
    arteUrl: linha.arte_url,
    thumbnailUrl: linha.thumbnail_url ?? linha.arte_url,
    versaoAtual: linha.versao_atual,
    prazoAprovacao: linha.prazo_aprovacao,
    rodadaPendenteId: rodada?.status === "pendente" ? rodada.id : null,
    decididoPor: rodada?.decidido_por
      ? (nomes.get(rodada.decidido_por) ?? null)
      : null,
    decididoEm: rodada?.decidido_em ?? null,
    enviadoEm: linha.enviado_em,
    decisaoPedidaEm: rodada?.solicitado_em ?? null,
    portaoDoCliente: portao?.etapa ?? null,
    textoDoPortao: portao?.texto ?? null,
    programado,
  };
}

async function programadas(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  ids: string[],
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();

  const { data, error } = await supabase.rpc("pecas_programadas", {
    p_ids: ids,
  });

  if (error) {
    console.error("[consulta:as peças já programadas]", error);
    return new Set();
  }
  return new Set(data ?? []);
}

export async function criacaoERevisaoDasPecas(
  ids: string[],
): Promise<
  Map<string, { producaoEm: string | null; revisaoEm: string | null }>
> {
  const mapa = new Map<
    string,
    { producaoEm: string | null; revisaoEm: string | null }
  >();
  if (ids.length === 0) return mapa;

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("criacao_e_revisao_das_pecas", {
    p_ids: ids,
  });

  if (error) {
    console.error(
      "[consulta:quando a peça entrou em criação e em revisão]",
      error,
    );
    return mapa;
  }
  for (const linha of data ?? []) {
    mapa.set(linha.post_id, {
      producaoEm: linha.producao_em,
      revisaoEm: linha.revisao_em,
    });
  }
  return mapa;
}

export async function postsDoMes(
  mes: string,
  clienteId?: string,
  vertenteId?: string | null,
): Promise<PostDoPortal[]> {
  const supabase = await criarClienteServidor();

  // O intervalo fecha no primeiro dia do mês seguinte, exclusivo: `lt` em vez
  // de `lte` no último dia evita a conta de quantos dias tem fevereiro.
  const inicio = `${mes}-01`;
  const fim = `${deslocarMes(mes, 1)}-01`;

  // OS MESES DA COMPETÊNCIA, um por vertente (0200): a conta que separa o
  // social por vertente vê as duas no mesmo calendário.
  const { data: demandas, error: erroDoMes } = await supabase.rpc(
    "social_tasks_do_portal",
    { p_mes: mes, p_client_id: clienteId ?? null },
  );

  if (erroDoMes)
    console.error("[consulta:o mês de social do portal]", erroDoMes);

  // A BARRA DE VERTENTE DO PORTAL (0201): com uma escolhida, só os meses dela.
  const todosOsMeses = demandas ?? [];
  const meses = vertenteId
    ? todosOsMeses.filter((d) => d.vertente_id === vertenteId)
    : todosOsMeses;
  const doMes = meses.map((d) => d.task_id);
  const vertenteDoMes = new Map(
    todosOsMeses.map((d) => [d.task_id, d.vertente_nome] as const),
  );

  let consulta = supabase
    .from("posts")
    .select(COLUNAS)
    .order("data_publicacao");

  // `or()` E NÃO DOIS `select`: duas consultas devolveriam duas listas para
  // juntar, e a peça que está nos dois ramos — datada E do mês — apareceria
  // duas vezes na grade.
  consulta = vertenteId
    ? consulta.in(
        "social_task_id",
        doMes.length ? doMes : ["00000000-0000-0000-0000-000000000000"],
      )
    : doMes.length
      ? consulta.or(
          // A DATA VALE PARA TODO POST, e não só para o avulso: um post do
          // mês de janeiro marcado para dezembro aparecia no calendário da
          // agência (que é por data) e sumia do portal (que era só por mês).
          `social_task_id.in.(${doMes.join(",")}),and(data_publicacao.gte.${inicio},data_publicacao.lt.${fim})`,
        )
      : consulta.gte("data_publicacao", inicio).lt("data_publicacao", fim);

  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  // O PORTAL MOSTRA SÓ O QUE FOI ENVIADO, também para a equipe que o abre:
  // o cliente já só vê isso pela policy (`posts_select_cliente`), e a equipe
  // conferindo o portal tem de ver a mesma tela que ele.
  consulta = consulta.not("enviado_em", "is", null);

  const linhas = (ouFalha("os posts do mês", await consulta) ??
    []) as LinhaDePost[];
  if (linhas.length === 0) return [];

  const rodadas = await rodadasDo(
    "post",
    linhas.map((l) => l.id),
  );
  const nomes = await nomesDe([...rodadas.values()].map((r) => r.decidido_por));
  const agendadas = await programadas(
    supabase,
    linhas.map((l) => l.id),
  );

  return linhas.map((linha) => ({
    ...montar(
      linha,
      rodadas.get(linha.id),
      nomes,
      null,
      agendadas.has(linha.id),
    ),
    // Com uma vertente escolhida na barra, todos são dela: a etiqueta sai.
    vertente:
      !vertenteId && linha.social_task_id
        ? (vertenteDoMes.get(linha.social_task_id) ?? null)
        : null,
  }));
}

export async function lerPostsDoCliente(
  clienteId?: string,
): Promise<LinhaDePost[]> {
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("posts")
    .select(COLUNAS)
    .order("data_publicacao");

  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  return (ouFalha("os posts do cliente", await consulta) ??
    []) as LinhaDePost[];
}

export type LoteDoPortal = {
  portao: string;
  recado: string | null;
  pecas: number;
  decididas: number;
};

export async function loteAbertoDoMes(
  mes: string,
  clienteId?: string,
): Promise<LoteDoPortal | null> {
  const supabase = await criarClienteServidor();

  const { data: demandas } = await supabase.rpc("social_tasks_do_portal", {
    p_mes: mes,
    p_client_id: clienteId ?? null,
  });
  const ids = (demandas ?? []).map((d) => d.task_id);
  if (ids.length === 0) return null;

  // `ouFalha` NÃO, e a exceção é a de `portaoDoPost()`: a área de Social
  // funciona inteira sem o cabeçalho, e derrubá-la por causa de uma faixa que
  // quase sempre não existe seria trocar uma imprecisão por uma falha total.
  // O que ela não pode é falhar calada — o erro vai para o log.
  const { data: lote, error } = await supabase
    .from("social_lotes")
    .select("id, etapa_id, recado")
    .in("task_id", ids)
    .is("fechado_em", null)
    .order("enviado_em", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[consulta:o lote aberto do mês]", error);
    return null;
  }
  if (!lote) return null;

  const rodadas = await supabase
    .from("approval_rounds")
    .select("status")
    .eq("lote_id", lote.id);

  if (rodadas.error) {
    console.error("[consulta:as rodadas do lote]", rodadas.error);
    return null;
  }

  const linhas = rodadas.data ?? [];

  // O NOME DO PORTÃO SAI DA ETAPA, numa segunda ida e não num embutido: o
  // PostgREST recusa o `select` INTEIRO quando não acha a relação pelo nome
  // escrito, e foi assim que uma campanha recém-criada não aparecia em lugar
  // nenhum. Duas idas ao banco custam menos que essa classe de bug.
  const etapa = await supabase
    .from("subtasks")
    .select("titulo")
    .eq("id", lote.etapa_id)
    .maybeSingle();

  return {
    portao: etapa.data?.titulo ?? "Material",
    recado: lote.recado,
    pecas: linhas.length,
    decididas: linhas.filter((r) => r.status !== "pendente").length,
  };
}

export async function postsDoMesmoMes(
  post: PostDoPortal,
  clienteId?: string,
): Promise<PostDoPortal[]> {
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("posts")
    .select(COLUNAS)
    .order("data_publicacao");

  if (post.mesId) {
    consulta = consulta.eq("social_task_id", post.mesId);
  } else if (post.dataPublicacao) {
    const mes = post.dataPublicacao.slice(0, 7);
    consulta = consulta
      .is("social_task_id", null)
      .gte("data_publicacao", `${mes}-01`)
      .lt("data_publicacao", `${deslocarMes(mes, 1)}-01`);
  } else {
    // Sem mês e sem data não há vizinhança: ele é uma peça só. Devolver a
    // lista inteira do cliente poria as setas "anterior/próximo" levando a
    // peças de outros meses, que é pior que não ter setas.
    return [];
  }

  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  const linhas = (ouFalha("os posts do mesmo mês", await consulta) ??
    []) as LinhaDePost[];
  if (linhas.length === 0) return [];

  const rodadas = await rodadasDo(
    "post",
    linhas.map((l) => l.id),
  );
  const nomes = await nomesDe([...rodadas.values()].map((r) => r.decidido_por));
  const agendadas = await programadas(
    supabase,
    linhas.map((l) => l.id),
  );

  return linhas.map((linha) =>
    montar(linha, rodadas.get(linha.id), nomes, null, agendadas.has(linha.id)),
  );
}

/** Um post, ou null quando o RLS não deixa ver. */
export async function obterPost(
  id: string,
  clienteId?: string,
): Promise<PostDoPortal | null> {
  const supabase = await criarClienteServidor();

  let consulta = supabase.from("posts").select(COLUNAS).eq("id", id);
  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  const data = ouFalha("o post", await consulta.maybeSingle());
  if (!data) return null;

  const linha = data as LinhaDePost;
  const rodadas = await rodadasDo("post", [linha.id]);
  const nomes = await nomesDe([rodadas.get(linha.id)?.decidido_por ?? null]);

  const [portao, agendadas] = await Promise.all([
    portaoDoPost(supabase, linha.id),
    programadas(supabase, [linha.id]),
  ]);

  return montar(
    linha,
    rodadas.get(linha.id),
    nomes,
    portao,
    agendadas.has(linha.id),
  );
}

async function portaoDoPost(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  postId: string,
): Promise<{ etapa: string; texto: string | null } | null> {
  const { data, error } = await supabase.rpc("o_que_o_cliente_decide", {
    p_post_id: postId,
  });

  if (error) {
    console.error("[consulta:o portão do cliente no post]", error);
    return null;
  }

  const primeiro = data?.[0];
  if (!primeiro) return null;
  return { etapa: primeiro.etapa, texto: primeiro.texto };
}

/** O histórico de versões, da mais nova para a mais antiga. */
export async function versoesDoPost(
  postId: string,
): Promise<VersaoDoConteudo[]> {
  const supabase = await criarClienteServidor();

  const linhas =
    ouFalha(
      "as versões do post",
      await supabase
        .from("post_versions")
        .select(
          "id, numero_versao, arte_url, arquivos, legenda, notas_mudanca, criado_por, created_at",
        )
        .eq("post_id", postId)
        .order("numero_versao", { ascending: false }),
    ) ?? [];
  const nomes = await nomesDe(linhas.map((l) => l.criado_por));

  return linhas.map((l) => ({
    id: l.id,
    numero: l.numero_versao,
    arteUrl: l.arte_url,
    // OS SLIDES DA VERSÃO, e não só a capa: é o que permite o cliente andar
    // pelo carrossel em vez de decidir sobre a primeira imagem.
    arquivos: ((l.arquivos ?? []) as ArquivoDaVersao[]).map((a) => a.url),
    texto: l.legenda,
    notas: l.notas_mudanca,
    quando: l.created_at,
    quem: l.criado_por ? (nomes.get(l.criado_por) ?? null) : null,
  }));
}

export function urlsDasArtes(
  caminhos: (string | null)[],
): Promise<Record<string, string>> {
  return assinarArquivos("posts-artes", caminhos);
}

export type MesDoPortal = {
  /** `AAAA-MM`, que é a forma que a aba de Social lê na URL. */
  mes: string;
  pecas: number;
  esperando: number;
};

export async function mesesDeSocialDoCliente(
  clienteId?: string,
): Promise<MesDoPortal[]> {
  const supabase = await criarClienteServidor();

  const { data, error } = await supabase.rpc("meses_de_social_do_portal", {
    p_client_id: clienteId ?? null,
  });

  if (error) {
    console.error("[consulta:os meses de social do portal]", error);
    return [];
  }

  // UMA LINHA POR MÊS, somando as vertentes (0200): a função devolve um
  // social por vertente, e a navegação do portal é por competência.
  const porMes = new Map<string, MesDoPortal>();
  for (const linha of data ?? []) {
    const mes = linha.mes.slice(0, 7);
    const atual = porMes.get(mes);
    if (atual) {
      atual.pecas += linha.pecas;
      atual.esperando += linha.esperando;
    } else {
      porMes.set(mes, { mes, pecas: linha.pecas, esperando: linha.esperando });
    }
  }
  return [...porMes.values()];
}
