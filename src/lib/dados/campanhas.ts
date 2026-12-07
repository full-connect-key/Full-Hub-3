import "server-only";

import {
  assinarArquivos,
  enderecoDaArte,
  nomesDe,
  rodadasDo,
  type RodadaDoConteudo,
  type VersaoDoConteudo,
} from "@/lib/dados/conteudo";
import { ouFalha } from "@/lib/dados/consulta";
import { criarClienteServidor } from "@/lib/supabase/server";
import type {
  AnaliseDaPeca,
  CampanhaDoPortal,
  ComposicaoDaCampanha,
  EntregavelDoPortal,
} from "@/lib/dominio/campanhas";
import type { EstruturaDeTemplate } from "@/lib/supabase/database.types";

/**
 * As campanhas e os entregáveis que o cliente enxerga.
 *
 * **O ISOLAMENTO NÃO MORA AQUI**, como em `lib/dados/posts.ts` e em
 * `lib/dados/portal.ts`. `campaigns_select_cliente` recusa a campanha de outra
 * empresa e `deliverables_select_cliente` exige `enviado_em is not null` —
 * mesmo que esta consulta esqueça o filtro, mesmo que alguém chame a API do
 * Supabase direto com o id na mão. Aqui só montamos o que passou.
 *
 * A assimetria entre as duas policies é de propósito e está escrita na 0033:
 * **a campanha o cliente vê desde o planejamento; o entregável, só depois de
 * enviado.** Ela tem nome, período e progresso, e é isso que responde "o que a
 * Full está fazendo para mim este mês".
 *
 * `clienteId` existe para a visualização administrativa em `/portal/{slug}`.
 * Para a pessoa cliente ele é dispensável; para quem é da equipe NÃO É:
 * `is_staff()` enxerga todos os clientes, e sem ele o portal de uma empresa
 * mostraria a campanha de outra.
 */

// prettier-ignore
// `clients(nome)` ESTAVA AQUI, E DERRUBAVA A CONSULTA INTEIRA. A coluna da
// tabela é `nome_empresa`; o PostgREST recusa o `select` quando o embutido
// cita coluna que não existe, e o erro descartado virava "Nenhuma campanha
// aberta" na tela de quem tinha acabado de criar uma.
//
// E ela nem era usada: `LinhaDeCampanha` não declara o embutido, e o nome da
// empresa sempre veio de `nomesDasEmpresas()`, logo abaixo. Um pedaço de
// consulta que ninguém lê e que quebra tudo.
const COLUNAS_DA_CAMPANHA = "id, client_id, nome, descricao, data_inicio, data_fim, status, capa_url, task_id";

// prettier-ignore
const COLUNAS_DO_ENTREGAVEL = "id, campaign_id, parent_id, nome, descricao, ordem, status, prazo, arte_url, thumbnail_url, arquivo_nome, versao_atual, enviado_em, visivel_no_portal, tipo_nome";

type LinhaDeCampanha = {
  id: string;
  client_id: string;
  capa_url: string | null;
  task_id: string | null;
  nome: string;
  descricao: string | null;
  data_inicio: string;
  data_fim: string;
  status: CampanhaDoPortal["status"];
};

type LinhaDeEntregavel = {
  id: string;
  campaign_id: string;
  parent_id: string | null;
  nome: string;
  descricao: string | null;
  ordem: number;
  status: EntregavelDoPortal["status"];
  prazo: string | null;
  visivel_no_portal?: boolean;
  tipo_nome?: string | null;
  arte_url: string | null;
  thumbnail_url: string | null;
  arquivo_nome: string | null;
  versao_atual: number;
  enviado_em: string | null;
};

async function nomesDasEmpresas(
  ids: string[],
): Promise<Map<string, { nome: string; slug: string | null }>> {
  const limpos = [...new Set(ids)];
  if (limpos.length === 0) return new Map();

  const supabase = await criarClienteServidor();
  const data = ouFalha(
    "as empresas das campanhas",
    await supabase
      .from("clients")
      .select("id, nome_empresa, slug")
      .in("id", limpos),
  );

  return new Map(
    data.map(
      (c) => [c.id, { nome: c.nome_empresa, slug: c.slug }] as const,
    ),
  );
}

function montarCampanha(
  linha: LinhaDeCampanha,
  empresas: Map<string, { nome: string; slug: string | null }>,
): CampanhaDoPortal {
  return {
    id: linha.id,
    clienteId: linha.client_id,
    cliente: empresas.get(linha.client_id)?.nome ?? "",
    // O slug abre o portal DAQUELE cliente, que é a única tela de detalhe de
    // campanha que existe hoje. Sem ele a tela da agência lista a campanha e
    // não leva a lugar nenhum — que foi exatamente o que aconteceu.
    slug: empresas.get(linha.client_id)?.slug ?? null,
    nome: linha.nome,
    descricao: linha.descricao,
    dataInicio: linha.data_inicio,
    dataFim: linha.data_fim,
    status: linha.status,
    capaUrl: linha.capa_url,
    taskId: linha.task_id,
    // ASSINADA POR QUEM LISTA, e não aqui: `montarCampanha` é síncrona e
    // assinar é ida à rede. Uma lista de oito campanhas faria oito idas em
    // série — a listagem inteira paga o preço de uma.
    capaAssinada: null,
  };
}

function montarEntregavel(
  linha: LinhaDeEntregavel,
  rodada: RodadaDoConteudo | undefined,
  nomes: Map<string, string>,
): EntregavelDoPortal {
  return {
    id: linha.id,
    campanhaId: linha.campaign_id,
    paiId: linha.parent_id,
    nome: linha.nome,
    descricao: linha.descricao,
    ordem: linha.ordem,
    status: linha.status,
    prazo: linha.prazo,
    arteUrl: linha.arte_url,
    thumbnailUrl: linha.thumbnail_url ?? linha.arte_url,
    arquivoNome: linha.arquivo_nome,
    versaoAtual: linha.versao_atual,
    enviadoEm: linha.enviado_em,
    visivelNoPortal: linha.visivel_no_portal ?? true,
    tipoNome: linha.tipo_nome ?? null,
    rodadaPendenteId: rodada?.status === "pendente" ? rodada.id : null,
    decididoPor: rodada?.decidido_por
      ? (nomes.get(rodada.decidido_por) ?? null)
      : null,
    decididoEm: rodada?.decidido_em ?? null,
    motivo: rodada?.comentario ?? null,
    esperandoDesde:
      rodada?.status === "pendente" ? (rodada.solicitado_em ?? null) : null,
    decisaoPedidaEm: rodada?.solicitado_em ?? null,
  };
}

/** O par que o seletor de campanha do pedido precisa, e nada mais. */
export type CampanhaParaEscolher = {
  id: string;
  nome: string;
  clientId: string;
};

export async function campanhasParaEscolher(
  clienteId?: string,
): Promise<CampanhaParaEscolher[]> {
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("campaigns")
    .select("id, nome, client_id")
    .in("status", ["planejamento", "ativa"])
    .order("data_fim", { ascending: false });

  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  const linhas =
    ouFalha("campanhas para escolher", await consulta) ??
    ([] as { id: string; nome: string; client_id: string }[]);

  return linhas.map((l) => ({
    id: l.id,
    nome: l.nome,
    clientId: l.client_id,
  }));
}

export async function campanhasDoCliente(
  clienteId?: string,
): Promise<CampanhaDoPortal[]> {
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("campaigns")
    .select(COLUNAS_DA_CAMPANHA)
    .order("data_fim", { ascending: false });

  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  const linhas = (ouFalha("campanhas do cliente", await consulta) ??
    []) as LinhaDeCampanha[];
  const empresas = await nomesDasEmpresas(linhas.map((l) => l.client_id));

  // UMA ASSINATURA PARA A LISTA INTEIRA. O bucket é privado, e a URL vale uma
  // hora — assinar campanha a campanha seriam oito idas à rede para desenhar
  // oito cartões.
  const capas = await urlsDosArquivos(linhas.map((l) => l.capa_url));

  return linhas.map((linha) => ({
    ...montarCampanha(linha, empresas),
    // `enderecoDaArte` e NAO `capas[...]`: nem toda capa mora no bucket. A do
    // seed e um caminho do proprio site, e assinar um endereco que nao e do
    // Storage devolve erro — a imagem sumiria da tela sem nada avisando.
    capaAssinada: enderecoDaArte(linha.capa_url, capas),
  }));
}

/** Uma campanha, ou null quando o RLS não deixa ver. */
export async function obterCampanha(
  id: string,
  clienteId?: string,
): Promise<CampanhaDoPortal | null> {
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("campaigns")
    .select(COLUNAS_DA_CAMPANHA)
    .eq("id", id);
  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  const data = ouFalha("a campanha", await consulta.maybeSingle());
  if (!data) return null;

  const linha = data as LinhaDeCampanha;
  const capas = await urlsDosArquivos([linha.capa_url]);
  return {
    ...montarCampanha(linha, await nomesDasEmpresas([linha.client_id])),
    capaAssinada: enderecoDaArte(linha.capa_url, capas),
  };
}

export async function briefingDaCampanha(
  campanhaId: string,
): Promise<{ rico: unknown; texto: string } | null> {
  const supabase = await criarClienteServidor();

  const [campanha] = ouFalha(
    "a demanda da campanha",
    await supabase.from("campaigns").select("task_id").eq("id", campanhaId).limit(1),
  );
  if (!campanha?.task_id) return null;

  const [demanda] = ouFalha(
    "o briefing da campanha",
    await supabase
      .from("tasks")
      .select("briefing_rico, briefing_texto")
      .eq("id", campanha.task_id)
      .limit(1),
  );
  if (!demanda) return null;

  return { rico: demanda.briefing_rico, texto: demanda.briefing_texto ?? "" };
}

export async function briefingsParaCopiar(
  clienteId: string,
  excetoId?: string,
): Promise<{ id: string; nome: string }[]> {
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("campaigns")
    .select("id, nome, task_id")
    .eq("client_id", clienteId)
    .not("task_id", "is", null)
    .order("data_inicio", { ascending: false })
    .limit(20);

  if (excetoId) consulta = consulta.neq("id", excetoId);

  const campanhas = ouFalha("os briefings para copiar", await consulta);
  if (campanhas.length === 0) return [];

  const comBriefing = ouFalha(
    "as demandas dos briefings para copiar",
    await supabase
      .from("tasks")
      .select("id, briefing_texto")
      .in("id", campanhas.map((c) => c.task_id as string)),
  );

  const escritos = new Set(
    comBriefing.filter((t) => t.briefing_texto?.trim()).map((t) => t.id),
  );

  return campanhas
    .filter((c) => escritos.has(c.task_id as string))
    .map((c) => ({ id: c.id, nome: c.nome }));
}

export async function entregaveisDaCampanha(
  campanhaId: string,
): Promise<EntregavelDoPortal[]> {
  const supabase = await criarClienteServidor();

  const data = ouFalha(
    "os materiais da campanha",
    await supabase
      .from("deliverables")
      .select(COLUNAS_DO_ENTREGAVEL)
      .eq("campaign_id", campanhaId)
      .order("ordem"),
  );

  const linhas = data as LinhaDeEntregavel[];
  if (linhas.length === 0) return [];

  const rodadas = await rodadasDo(
    "deliverable",
    linhas.map((l) => l.id),
  );
  const nomes = await nomesDe([...rodadas.values()].map((r) => r.decidido_por));

  return linhas.map((l) => montarEntregavel(l, rodadas.get(l.id), nomes));
}

/** Um entregável, ou null quando o RLS não deixa ver. */
export async function obterEntregavel(
  id: string,
): Promise<EntregavelDoPortal | null> {
  const supabase = await criarClienteServidor();

  // `limit(1)` E NÃO `maybeSingle()`: o genérico de `ouFalha` resolve a união de
  // duas formas que ele devolve para `never`.
  const [data] = ouFalha(
    "o material da campanha",
    await supabase
      .from("deliverables")
      .select(COLUNAS_DO_ENTREGAVEL)
      .eq("id", id)
      .limit(1),
  );

  if (!data) return null;

  const linha = data as LinhaDeEntregavel;
  const rodadas = await rodadasDo("deliverable", [linha.id]);
  const nomes = await nomesDe([rodadas.get(linha.id)?.decidido_por ?? null]);

  return montarEntregavel(linha, rodadas.get(linha.id), nomes);
}

const EH_IMAGEM = /\.(png|jpe?g|gif|webp|avif)$/i;

/** O histórico de arquivos, do mais novo para o mais antigo. */
/** Um arquivo da entrega, para o cliente decidir sobre ele (0186). */
export type ArquivoParaDecidir = {
  caminho: string;
  nome: string;
  /** Já foi aprovado numa rodada anterior e veio junto para a versão nova. */
  aprovadoAntes: boolean;
};

/**
 * OS ARQUIVOS DA VERSÃO ATUAL, UM A UM (0186) — só as imagens, que é o que a
 * prévia desenha e o que o cliente consegue conferir antes de decidir.
 */
export async function arquivosParaDecidir(
  entregavelId: string,
  versao: number,
): Promise<ArquivoParaDecidir[]> {
  const supabase = await criarClienteServidor();

  const versoes = ouFalha(
    "os arquivos da entrega",
    await supabase
      .from("deliverable_versions")
      .select("arquivos")
      .eq("deliverable_id", entregavelId)
      .eq("numero_versao", versao)
      .limit(1),
  );
  const arquivos = (Array.isArray(versoes[0]?.arquivos) ? versoes[0].arquivos : [])
    .map((a) => a as { url?: string; nome?: string })
    .filter((a): a is { url: string; nome?: string } =>
      Boolean(a.url) && EH_IMAGEM.test(a.url!),
    );
  if (arquivos.length === 0) return [];

  const rodadas = ouFalha(
    "as rodadas da peça",
    await supabase
      .from("approval_rounds")
      .select("id")
      .eq("content_type", "deliverable")
      .eq("content_id", entregavelId),
  );
  const aprovados = new Set<string>();
  if (rodadas.length > 0) {
    const decisoes = ouFalha(
      "as decisões por arquivo",
      await supabase
        .from("decisoes_por_arquivo")
        .select("arquivo, decisao")
        .in(
          "round_id",
          rodadas.map((r) => r.id),
        ),
    );
    for (const d of decisoes) if (d.decisao === "aprovado") aprovados.add(d.arquivo);
  }

  return arquivos.map((a, i) => ({
    caminho: a.url,
    nome: a.nome || `Arquivo ${i + 1}`,
    aprovadoAntes: aprovados.has(a.url),
  }));
}

export async function versoesDoEntregavel(
  entregavelId: string,
): Promise<VersaoDoConteudo[]> {
  const supabase = await criarClienteServidor();

  const linhas = ouFalha(
    "as versões do material",
    await supabase
      .from("deliverable_versions")
      .select(
        "id, numero_versao, arte_url, arquivo_nome, arquivos, notas_mudanca, criado_por, created_at",
      )
      .eq("deliverable_id", entregavelId)
      .order("numero_versao", { ascending: false }),
  );
  const nomes = await nomesDe(linhas.map((l) => l.criado_por));

  return linhas.map((l) => ({
    id: l.id,
    numero: l.numero_versao,
    arteUrl: l.arte_url,
    // OS ARQUIVOS DA VERSÃO (0053). Só as IMAGENS entram aqui: quem lê esta
    // lista é o visualizador, que desenha `<img>` — um PSD ali apareceria
    // como moldura quebrada. Os outros aparecem como arquivo para baixar, e
    // quem os lista é a tela da agência.
    arquivos: (Array.isArray(l.arquivos) ? l.arquivos : [])
      .map((a) => (a as { url?: string }).url)
      .filter((url): url is string => Boolean(url) && EH_IMAGEM.test(url!)),
    // No post o texto é a legenda; aqui é o nome do arquivo. É o que muda
    // junto com a arte e o que a pessoa confere depois de pedir ajuste.
    texto: l.arquivo_nome,
    notas: l.notas_mudanca,
    quando: l.created_at,
    quem: l.criado_por ? (nomes.get(l.criado_por) ?? null) : null,
  }));
}

export async function arquivosDasPecas(
  ids: string[],
): Promise<{ id: string; arte_url: string | null; arquivo_nome: string | null }[]> {
  if (ids.length === 0) return [];
  const supabase = await criarClienteServidor();
  return ouFalha(
    "os arquivos das peças de campanha",
    await supabase
      .from("deliverables")
      .select("id, arte_url, arquivo_nome")
      .in("id", ids),
  );
}

export function urlsDosArquivos(
  caminhos: (string | null)[],
): Promise<Record<string, string>> {
  return assinarArquivos("campanhas-arquivos", caminhos);
}

/** Os templates disponíveis para um cliente: os da casa mais os dele. */
export type TemplateDeCampanha = {
  id: string;
  nome: string;
  descricao: string | null;
  estrutura: EstruturaDeTemplate;
  /** Null é template da casa, que serve a todo cliente. */
  clienteId: string | null;
};

export async function campanhaDaTask(
  taskId: string,
): Promise<{ id: string; nome: string } | null> {
  const supabase = await criarClienteServidor();

  const [campanha] = ouFalha(
    "a campanha desta demanda",
    await supabase
      .from("campaigns")
      .select("id, nome")
      .eq("task_id", taskId)
      .limit(1),
  );

  return campanha ?? null;
}

export async function analiseDosEntregaveis(
  itens: { id: string; versaoAtual: number }[],
): Promise<Map<string, AnaliseDaPeca>> {
  const mapa = new Map<string, AnaliseDaPeca>();
  if (itens.length === 0) return mapa;

  const supabase = await criarClienteServidor();
  const rodadas = ouFalha(
    "as rodadas internas dos entregáveis",
    await supabase
      .from("approval_rounds")
      // `comentario` e `decidido_em` entraram com a 0079: é o pedido de ajuste
      // que a tela mostra. Sem eles a peça voltava e nada na tela dizia por
      // quê — a rodada recusada ficava igual à peça que nunca foi à análise.
      .select("content_id, numero_rodada, escopo, status, comentario, decidido_em")
      .eq("content_type", "deliverable")
      .eq("escopo", "interna")
      .in(
        "content_id",
        itens.map((i) => i.id),
      )
      .order("numero_rodada", { ascending: false }),
  );

  for (const item of itens) {
    const minhas = (rodadas ?? []).filter((r) => r.content_id === item.id);

    // O AJUSTE É DA VERSÃO QUE ESTÁ NO AR, e não o último de qualquer versão:
    // subir a v3 depois de a v2 ter sido recusada devolve a peça ao começo do
    // ciclo, e carregar a recusa da v2 adiante travaria o botão para sempre.
    const ajuste =
      minhas.find(
        (r) =>
          r.numero_rodada === item.versaoAtual &&
          (r.status === "ajustes_solicitados" || r.status === "rejeitada"),
      ) ?? null;

    mapa.set(item.id, {
      pendente: minhas.some((r) => r.status === "pendente"),
      aprovado: minhas.some(
        (r) => r.status === "aprovada" && r.numero_rodada >= item.versaoAtual,
      ),
      ajuste: ajuste
        ? {
            recusada: ajuste.status === "rejeitada",
            comentario: ajuste.comentario,
            quando: ajuste.decidido_em ?? "",
          }
        : null,
    });
  }

  return mapa;
}

export async function composicaoDaCampanha(
  campanhaId: string,
): Promise<ComposicaoDaCampanha[]> {
  const supabase = await criarClienteServidor();

  const [derivadas, planejadas] = await Promise.all([
    supabase.rpc("composicao_da_campanha", { p_campanha: campanhaId }),
    supabase
      .from("campaign_composicao")
      .select("tipo, formato, dimensoes")
      .eq("campaign_id", campanhaId),
  ]);

  if (derivadas.error) {
    console.error("[composicaoDaCampanha]", derivadas.error);
    return [];
  }

  // A SEGUNDA IDA NÃO DERRUBA A PRIMEIRA, pela razão escrita acima: o painel
  // funciona inteiro sem o formato — ele acrescenta duas células a uma tabela
  // que já diz o que importa. Sem este ramo, uma falha aqui apagaria as
  // cinco contagens junto.
  if (planejadas.error) {
    console.error("[composicaoDaCampanha] o plano", planejadas.error);
  }

  const plano = new Map(
    (planejadas.data ?? []).map((l) => [
      l.tipo,
      { formato: l.formato, dimensoes: l.dimensoes },
    ]),
  );

  return (derivadas.data ?? []).map((linha) => ({
    tipo: linha.tipo,
    planejada: linha.planejada,
    criadas: linha.criadas,
    produzidas: linha.produzidas,
    entregues: linha.entregues,
    aprovadas: linha.aprovadas,
    // O NOME MUDA DE CAMADA AQUI, e é a convenção: o banco fala
    // `em_ajustes`, o domínio fala `emAjustes`. O tipo de domínio não é o Row.
    emAjustes: linha.em_ajustes,
    formato: plano.get(linha.tipo)?.formato ?? null,
    dimensoes: plano.get(linha.tipo)?.dimensoes ?? null,
  }));
}

/** As campanhas de uma conta, para o seletor "Campanha" da demanda (0166). */
export async function campanhasDaConta(
  clienteId: string,
): Promise<{ id: string; nome: string }[]> {
  if (!clienteId) return [];
  const supabase = await criarClienteServidor();
  return ouFalha(
    "as campanhas da conta",
    await supabase
      .from("campaigns")
      .select("id, nome")
      .eq("client_id", clienteId)
      .order("created_at", { ascending: false }),
  );
}

export type DemandaLigada = { id: string; titulo: string; status: string };

/**
 * As demandas que foram ligadas a esta campanha (0166) — as que nasceram fora
 * dela. A demanda da própria campanha não entra: ela é `campaigns.task_id`.
 */
export async function demandasLigadas(
  campanhaId: string,
): Promise<DemandaLigada[]> {
  const supabase = await criarClienteServidor();
  return ouFalha(
    "as demandas ligadas à campanha",
    await supabase
      .from("tasks")
      .select("id, titulo, status")
      .eq("campanha_id", campanhaId)
      .order("created_at"),
  );
}

/**
 * As demandas da conta que ainda podem ser ligadas a uma campanha: publicadas,
 * fora de qualquer campanha, e que não são a demanda de nenhuma delas.
 */
export async function demandasParaLigar(
  clienteId: string,
): Promise<{ id: string; titulo: string }[]> {
  if (!clienteId) return [];
  const supabase = await criarClienteServidor();
  const [tasks, campanhas] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, titulo")
      .eq("client_id", clienteId)
      .is("campanha_id", null)
      .is("social_do_mes", null)
      .is("arquivada_em", null)
      .not("publicada_em", "is", null)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("campaigns").select("task_id").eq("client_id", clienteId),
  ]);
  const daCampanha = new Set(
    ouFalha("as campanhas da conta", campanhas).map((c) => c.task_id),
  );
  return ouFalha("as demandas da conta", tasks).filter(
    (t) => !daCampanha.has(t.id),
  );
}

export type EtapaDaCampanhaNoPortal = {
  id: string;
  paiId: string | null;
  nome: string;
  status: string;
  prazo: string | null;
  enviado: boolean;
};

export async function andamentoDaCampanhaNoPortal(
  campanhaId: string,
): Promise<EtapaDaCampanhaNoPortal[]> {
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "as etapas da campanha",
    await supabase.rpc("etapas_da_campanha_para_o_cliente", {
      p_campanha: campanhaId,
    }),
  );
  return [...linhas]
    .sort((a, b) => a.ordem - b.ordem)
    .map((l) => ({
      id: l.id,
      paiId: l.parent_id,
      nome: l.nome,
      status: l.status,
      prazo: l.prazo,
      enviado: l.enviado,
    }));
}

export type TipoDeEntregavel = {
  id: string;
  clienteId: string | null;
  cliente: string | null;
  nome: string;
  ativo: boolean;
};

/** O catálogo de tipos de entregável que a agência cadastra (0167). */
export async function tiposDeEntregavel(): Promise<TipoDeEntregavel[]> {
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "os tipos de entregável",
    await supabase
      .from("tipos_de_entregavel")
      .select("id, client_id, nome, ativo")
      .order("nome"),
  );
  const ids = [
    ...new Set(linhas.map((l) => l.client_id).filter((v): v is string => !!v)),
  ];
  const contas =
    ids.length === 0
      ? []
      : ouFalha(
          "as contas dos tipos",
          await supabase.from("clients").select("id, nome_empresa").in("id", ids),
        );
  const nomes = new Map(contas.map((c) => [c.id, c.nome_empresa]));
  return linhas.map((l) => ({
    id: l.id,
    clienteId: l.client_id,
    cliente: l.client_id ? (nomes.get(l.client_id) ?? null) : null,
    nome: l.nome,
    ativo: l.ativo,
  }));
}
