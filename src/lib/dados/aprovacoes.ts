import "server-only";

import { ouFalha } from "@/lib/dados/consulta";
import { assinarArquivos, enderecoDaArte } from "@/lib/dados/conteudo";
import { PRAZO_DE_APROVACAO_PADRAO } from "@/lib/dominio/fluxo-do-cliente";
import { ROTULO_DA_PLATAFORMA } from "@/lib/dominio/posts";
import { criarClienteServidor } from "@/lib/supabase/server";
import { situacaoDasRodadas } from "@/lib/tasks/state-machine";
import type {
  ApprovalRound,
  PlataformaSocial,
  SubtaskEntrega,
  TipoAprovacao,
} from "@/lib/supabase/database.types";

import type { Pessoa } from "./tasks";

/** "Instagram + Facebook" — a mesma forma que o tema do post usa (0082). */
function redesPorExtenso(redes: PlataformaSocial[]): string {
  return redes.map((r) => ROTULO_DA_PLATAFORMA[r]).join(" + ");
}

/** O mesmo bucket privado de `lib/dados/social-media.ts`. */
const BUCKET_DAS_ARTES = "posts-artes";

/** E o da campanha, que é OUTRO: a policy dele pergunta pela pasta do cliente. */
const BUCKET_DAS_CAMPANHAS = "campanhas-arquivos";

export type AnexoDaFila = {
  id: string;
  nome: string;
  url: string;
  observacao: string | null;
};

export type ItemDaFila = {
  rodadaId: string | null;
  tipo: "subtask" | "post" | "deliverable";
  contentId: string;
  numeroRodada: number;
  /** O nome do que se decide: o título da etapa, ou o tema do post. */
  titulo: string;
  /** Onde ele vive: a demanda, ou a linha do social. */
  contexto: string;
  /** Para onde o clique leva. */
  rota: string;
  cliente: string | null;
  responsavel: Pessoa | null;
  tipoAprovacao: TipoAprovacao;
  /** Desde quando espera. */
  desde: string;
  /** O cliente da linha, para a conta do prazo combinado com ele. */
  clienteId: string | null;
  diasParada: number;
  atrasada: boolean;
  anexos: AnexoDaFila[];
};

export type FilaDeAprovacoes = {
  esperando: ItemDaFila[];
  prontasParaOCliente: ItemDaFila[];
};

type ItemSemPrazo = Omit<ItemDaFila, "diasParada" | "atrasada">;

type FilaCrua = {
  esperando: ItemSemPrazo[];
  prontasParaOCliente: ItemSemPrazo[];
};

/**
 * `minhas`: só as contas em que a pessoa é o Atendimento responsável
 * (`clients.responsavel_atendimento_id`); `gerais`: a agência toda.
 */
export async function filaDeAprovacoes(
  escopo: "minhas" | "gerais" = "gerais",
): Promise<FilaDeAprovacoes> {
  const [deEtapas, dePosts, dePecas] = await Promise.all([
    etapasNaFila(),
    postsNaFila(),
    entregaveisNaFila(),
  ]);

  const esperando = [
    ...deEtapas.esperando,
    ...dePosts.esperando,
    ...dePecas.esperando,
  ];
  const prontasParaOCliente = [
    ...deEtapas.prontasParaOCliente,
    ...dePosts.prontasParaOCliente,
    ...dePecas.prontasParaOCliente,
  ];

  const prazos = await prazosDasContas(
    [...esperando, ...prontasParaOCliente].map((item) => item.clienteId),
  );

  const agora = Date.now();
  const comPrazo = (item: ItemSemPrazo): ItemDaFila => {
    const dias = Math.floor(
      (agora - new Date(item.desde).getTime()) / 86_400_000,
    );
    const combinado = item.clienteId
      ? (prazos.get(item.clienteId) ?? PRAZO_DE_APROVACAO_PADRAO)
      : PRAZO_DE_APROVACAO_PADRAO;
    return {
      ...item,
      diasParada: Math.max(dias, 0),
      atrasada: dias > combinado,
    };
  };

  const maisAntigoPrimeiro = (a: ItemDaFila, b: ItemDaFila) =>
    a.desde.localeCompare(b.desde);

  const minhas = escopo === "minhas" ? await contasQueAtendo() : null;
  const daVez = (item: ItemSemPrazo) =>
    !minhas || (item.clienteId !== null && minhas.has(item.clienteId));

  return {
    esperando: esperando.filter(daVez).map(comPrazo).sort(maisAntigoPrimeiro),
    prontasParaOCliente: prontasParaOCliente
      .filter(daVez)
      .map(comPrazo)
      .sort(maisAntigoPrimeiro),
  };
}

/** As contas em que quem lê é o Atendimento responsável. */
async function contasQueAtendo(): Promise<Set<string>> {
  const supabase = await criarClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Set();
  const contas = ouFalha(
    "as contas do atendimento",
    await supabase
      .from("clients")
      .select("id")
      .eq("responsavel_atendimento_id", user.id),
  );
  return new Set(contas.map((c) => c.id));
}

/** O prazo combinado com cada conta, só das que aparecem na fila. */
async function prazosDasContas(
  ids: (string | null)[],
): Promise<Map<string, number>> {
  const unicos = [...new Set(ids.filter(Boolean))] as string[];
  if (unicos.length === 0) return new Map();

  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "os prazos de aprovação das contas",
    await supabase
      .from("client_flow_defaults")
      .select("client_id, prazo_aprovacao_cliente_dias")
      .in("client_id", unicos),
  );

  return new Map(
    (linhas ?? []).map((l) => [l.client_id, l.prazo_aprovacao_cliente_dias]),
  );
}

/**
 * AS RODADAS DOS ITENS QUE PODEM ESTAR NA FILA — e só deles.
 *
 * A fila buscava TODAS as rodadas de um tipo e, em seguida, todos os itens que
 * já tinham passado por aprovação, num `id=in.(...)` só. Com 398 posts o
 * endereço do pedido passou do que o servidor aceita e a página inteira caiu
 * (relato do usuário, no dia em que dez posts foram enviados de uma vez). E a
 * leitura das rodadas estava a caminho do teto de mil linhas, depois do qual
 * os itens NOVOS sumiriam da fila em silêncio.
 *
 * Aqui as rodadas são lidas em páginas (sem teto) e só fica quem pode estar
 * na fila:
 *
 *   - quem tem rodada interna PENDENTE (esperando decisão); ou
 *   - quem tem aval interno na rodada mais recente e ainda não tem rodada de
 *     cliente nela (pronto para enviar).
 *
 * O que já foi enviado ou decidido sai da conta, que é o que mantém a lista
 * de ids pequena para sempre — ela é do tamanho do trabalho em aberto, não do
 * histórico.
 */
async function rodadasQuePodemEstarNaFila(
  tipo: "subtask" | "post" | "deliverable",
): Promise<ApprovalRound[]> {
  const supabase = await criarClienteServidor();
  const PAGINA = 1000;
  const todas: ApprovalRound[] = [];

  for (let inicio = 0; ; inicio += PAGINA) {
    const pagina = ouFalha(
      "as rodadas da fila de aprovações",
      await supabase
        .from("approval_rounds")
        .select("*")
        .eq("content_type", tipo)
        .order("numero_rodada", { ascending: false })
        .order("id")
        .range(inicio, inicio + PAGINA - 1),
    ) as ApprovalRound[];
    todas.push(...pagina);
    if (pagina.length < PAGINA) break;
  }

  const porItem = new Map<string, ApprovalRound[]>();
  for (const r of todas) {
    const lista = porItem.get(r.content_id);
    if (lista) lista.push(r);
    else porItem.set(r.content_id, [r]);
  }

  const naFila = new Set<string>();
  for (const [id, rodadas] of porItem) {
    if (rodadas.some((r) => r.escopo === "interna" && r.status === "pendente")) {
      naFila.add(id);
      continue;
    }
    const ultima = Math.max(...rodadas.map((r) => r.numero_rodada));
    const daUltima = rodadas.filter((r) => r.numero_rodada === ultima);
    if (
      daUltima.some((r) => r.escopo === "interna" && r.status === "aprovada") &&
      !daUltima.some((r) => r.escopo === "cliente")
    ) {
      naFila.add(id);
    }
  }

  return todas.filter((r) => naFila.has(r.content_id));
}

/** As rodadas internas de ETAPA de demanda. */
async function etapasNaFila(): Promise<FilaCrua> {
  const supabase = await criarClienteServidor();

  // Trazer as decididas junto é o que permite descobrir quais já têm aval e
  // estão só esperando o envio.
  const todas = await rodadasQuePodemEstarNaFila("subtask");
  if (todas.length === 0) return { esperando: [], prontasParaOCliente: [] };

  const idsDeSubtarefas = [...new Set(todas.map((r) => r.content_id))];

  const [subtarefas, entregas] = await Promise.all([
    supabase
      .from("subtasks")
      .select(
        "id, task_id, titulo, responsavel_id, tipo_aprovacao, requer_aprovacao, status",
      )
      .in("id", idsDeSubtarefas)
      .then((r) => ouFalha("as etapas da fila", r)),
    supabase
      .from("subtask_entregas")
      .select("*")
      .in("subtask_id", idsDeSubtarefas)
      .then((r) => ouFalha("as entregas da fila", r)),
  ]);

  const assinadasDasEntregas = await assinarArquivos(
    "task-arquivos",
    (entregas ?? []).map((e: SubtaskEntrega) => e.url),
  );

  const idsDeTasks = [...new Set((subtarefas ?? []).map((s) => s.task_id))];

  const [tasks, pessoas] = await Promise.all([
    idsDeTasks.length === 0
      ? Promise.resolve(
          [] as {
            id: string;
            titulo: string;
            client_id: string;
            status: string;
          }[],
        )
      : supabase
          .from("tasks")
          .select("id, titulo, client_id, status")
          .in("id", idsDeTasks)
          .not("publicada_em", "is", null)
          .then((r) => ouFalha("as demandas da fila", r)),
    supabase
      .from("profiles")
      .select("id, nome, avatar_url")
      .in("id", [
        ...new Set(
          (subtarefas ?? []).map((s) => s.responsavel_id).filter(Boolean),
        ),
      ] as string[])
      .then((r) => ouFalha("os nomes da fila", r)),
  ]);

  const idsDeClientes = [
    ...new Set((tasks ?? []).map((t) => t.client_id).filter(Boolean)),
  ] as string[];
  const clientes: { id: string; nome_empresa: string }[] =
    idsDeClientes.length === 0
      ? []
      : ouFalha(
          "os clientes da fila",
          await supabase
            .from("clients")
            .select("id, nome_empresa")
            .in("id", idsDeClientes),
        );

  const porTask = new Map((tasks ?? []).map((t) => [t.id, t]));
  const porCliente = new Map((clientes ?? []).map((c) => [c.id, c]));
  const porPessoa = new Map((pessoas ?? []).map((p) => [p.id, p]));

  const esperando: ItemSemPrazo[] = [];
  const prontasParaOCliente: ItemSemPrazo[] = [];

  for (const sub of subtarefas ?? []) {
    const minhas = todas.filter((r) => r.content_id === sub.id);
    const situacao = situacaoDasRodadas(minhas, sub.tipo_aprovacao);
    const task = porTask.get(sub.task_id);
    if (!task) continue;

    const base = {
      tipo: "subtask" as const,
      contentId: sub.id,
      titulo: sub.titulo,
      contexto: `em ${task.titulo}`,
      rota: `/painel/gestao-tasks/${sub.task_id}`,
      cliente: task.client_id
        ? (porCliente.get(task.client_id)?.nome_empresa ?? null)
        : null,
      clienteId: task.client_id ?? null,
      responsavel: sub.responsavel_id
        ? (porPessoa.get(sub.responsavel_id) ?? null)
        : null,
      tipoAprovacao: (sub.tipo_aprovacao ?? "interna") as TipoAprovacao,
      anexos: (entregas ?? [])
        .filter((e: SubtaskEntrega) => e.subtask_id === sub.id)
        .map((e: SubtaskEntrega) => ({
          id: e.id,
          nome: e.nome ?? "Entrega",
          url: enderecoDaArte(e.url, assinadasDasEntregas),
          observacao: e.observacao,
        }))
        .filter((a): a is AnexoDaFila => a.url !== null),
    };

    const pendenteInterna = minhas.find(
      (r) => r.status === "pendente" && r.escopo === "interna",
    );
    if (pendenteInterna) {
      esperando.push({
        ...base,
        rodadaId: pendenteInterna.id,
        numeroRodada: pendenteInterna.numero_rodada,
        desde: pendenteInterna.solicitado_em,
      });
      continue;
    }

    if (
      sub.tipo_aprovacao === "cliente" &&
      situacao.avalInterno &&
      !situacao.enviadaAoCliente &&
      sub.status !== "concluida"
    ) {
      const interna = minhas.find(
        (r) =>
          r.numero_rodada === situacao.rodadaAtual && r.escopo === "interna",
      );
      prontasParaOCliente.push({
        ...base,
        rodadaId: null,
        numeroRodada: situacao.rodadaAtual,
        desde:
          interna?.decidido_em ??
          interna?.solicitado_em ??
          new Date().toISOString(),
      });
    }
  }

  return { esperando, prontasParaOCliente };
}

async function postsNaFila(): Promise<FilaCrua> {
  const supabase = await criarClienteServidor();

  const todas = await rodadasQuePodemEstarNaFila("post");
  if (todas.length === 0) return { esperando: [], prontasParaOCliente: [] };

  const idsDePosts = [...new Set(todas.map((r) => r.content_id))];

  const posts = ouFalha(
    "os posts da fila",
    await supabase
      .from("posts")
      .select(
        "id, client_id, tema, plataformas, data_publicacao, versao_atual, responsavel_id, enviado_em, arte_url, thumbnail_url",
      )
      .in("id", idsDePosts),
  );

  if (!posts || posts.length === 0)
    return { esperando: [], prontasParaOCliente: [] };

  const [clientes, pessoas, assinadas] = await Promise.all([
    supabase
      .from("clients")
      .select("id, nome_empresa")
      .in("id", [...new Set(posts.map((p) => p.client_id))])
      .then((r) => ouFalha("os clientes da fila de post", r)),
    supabase
      .from("profiles")
      .select("id, nome, avatar_url")
      .in("id", [
        ...new Set(posts.map((p) => p.responsavel_id).filter(Boolean)),
      ] as string[])
      .then((r) => ouFalha("os nomes da fila de post", r)),
    // A ARTE ASSINADA, para a gestão OLHAR antes de decidir. O bucket é
    // privado, e uma URL sem assinatura aqui seria um link quebrado no lugar
    // onde a pessoa precisa conferir o material.
    assinarArquivos(
      BUCKET_DAS_ARTES,
      posts.map((p) => p.thumbnail_url ?? p.arte_url),
    ),
  ]);

  const porCliente = new Map(
    (clientes ?? []).map((c) => [c.id, c.nome_empresa]),
  );
  const porPessoa = new Map((pessoas ?? []).map((p) => [p.id, p]));

  const esperando: ItemSemPrazo[] = [];
  const prontasParaOCliente: ItemSemPrazo[] = [];

  for (const post of posts) {
    const minhas = todas.filter((r) => r.content_id === post.id);
    const caminho = post.thumbnail_url ?? post.arte_url;
    const assinada = caminho ? assinadas[caminho] : null;

    const base = {
      tipo: "post" as const,
      contentId: post.id,
      titulo: post.tema,
      // AS REDES POR EXTENSO, e não a chave do enum: a linha dizia
      // `instagram · 15/10`, que é a camada em inglês na tela de quem aprova
      // — o mesmo descuido que a ausência do Calendário Full já pagou. Com a
      // peça saindo em duas, vira "Instagram + Facebook".
      contexto: post.data_publicacao
        ? `${redesPorExtenso(post.plataformas)} · ${post.data_publicacao.slice(8, 10)}/${post.data_publicacao.slice(5, 7)}`
        : `${redesPorExtenso(post.plataformas)} · sem data ainda`,
      rota: `/painel/social-media?post=${post.id}`,
      cliente: porCliente.get(post.client_id) ?? null,
      clienteId: post.client_id,
      responsavel: post.responsavel_id
        ? (porPessoa.get(post.responsavel_id) ?? null)
        : null,
      // SEMPRE `cliente`, e não é atalho: a corrente do post termina no ar,
      // passando pelo cliente. Não existe post que pare no aval interno.
      tipoAprovacao: "cliente" as TipoAprovacao,
      anexos: assinada
        ? [{ id: post.id, nome: "Arte", url: assinada, observacao: null }]
        : [],
    };

    const pendente = minhas.find(
      (r) => r.status === "pendente" && r.escopo === "interna",
    );
    if (pendente) {
      esperando.push({
        ...base,
        rodadaId: pendente.id,
        numeroRodada: pendente.numero_rodada,
        desde: pendente.solicitado_em,
      });
      continue;
    }

    // A MESMA CONTA DO `avalInterno` DE `lib/dados/social-media.ts`, e o
    // `>= versao_atual` é o que importa: subir uma versão nova depois do aval
    // invalida o aval, porque o que a gestão aprovou não é mais o que iria.
    const temAval = minhas.some(
      (r) =>
        r.escopo === "interna" &&
        r.status === "aprovada" &&
        r.numero_rodada >= post.versao_atual,
    );

    if (temAval && !post.enviado_em) {
      const interna = minhas.find(
        (r) => r.escopo === "interna" && r.status === "aprovada",
      );
      prontasParaOCliente.push({
        ...base,
        rodadaId: null,
        numeroRodada: post.versao_atual,
        desde:
          interna?.decidido_em ??
          interna?.solicitado_em ??
          new Date().toISOString(),
      });
    }
  }

  return { esperando, prontasParaOCliente };
}

async function entregaveisNaFila(): Promise<FilaCrua> {
  const supabase = await criarClienteServidor();

  const todas = await rodadasQuePodemEstarNaFila("deliverable");
  if (todas.length === 0) return { esperando: [], prontasParaOCliente: [] };

  const pecas = ouFalha(
    "as peças de campanha da fila",
    await supabase
      .from("deliverables")
      .select(
        "id, campaign_id, nome, versao_atual, responsavel_id, enviado_em, arte_url, thumbnail_url",
      )
      .in("id", [...new Set(todas.map((r) => r.content_id))]),
  );

  if (!pecas || pecas.length === 0)
    return { esperando: [], prontasParaOCliente: [] };

  const campanhas = ouFalha(
    "as campanhas da fila",
    await supabase
      .from("campaigns")
      .select("id, nome, client_id")
      .in("id", [...new Set(pecas.map((p) => p.campaign_id))]),
  );

  const porCampanha = new Map((campanhas ?? []).map((c) => [c.id, c]));

  const [clientes, pessoas, assinadas] = await Promise.all([
    supabase
      .from("clients")
      .select("id, nome_empresa")
      .in("id", [...new Set((campanhas ?? []).map((c) => c.client_id))])
      .then((r) => ouFalha("os clientes da fila de campanha", r)),
    supabase
      .from("profiles")
      .select("id, nome, avatar_url")
      .in("id", [
        ...new Set(pecas.map((p) => p.responsavel_id).filter(Boolean)),
      ] as string[])
      .then((r) => ouFalha("os nomes da fila de campanha", r)),
    assinarArquivos(
      BUCKET_DAS_CAMPANHAS,
      pecas.map((p) => p.thumbnail_url ?? p.arte_url),
    ),
  ]);

  const porCliente = new Map(
    (clientes ?? []).map((c) => [c.id, c.nome_empresa]),
  );
  const porPessoa = new Map((pessoas ?? []).map((p) => [p.id, p]));

  const esperando: ItemSemPrazo[] = [];
  const prontasParaOCliente: ItemSemPrazo[] = [];

  for (const peca of pecas) {
    const campanha = porCampanha.get(peca.campaign_id);
    const minhas = todas.filter((r) => r.content_id === peca.id);
    const caminho = peca.thumbnail_url ?? peca.arte_url;
    const assinada = caminho ? assinadas[caminho] : null;

    const base = {
      tipo: "deliverable" as const,
      contentId: peca.id,
      titulo: peca.nome,
      contexto: campanha ? campanha.nome : "Campanha",
      rota: `/painel/aprovacoes/campanhas/${peca.campaign_id}?item=${peca.id}`,
      cliente: campanha ? (porCliente.get(campanha.client_id) ?? null) : null,
      clienteId: campanha?.client_id ?? null,
      responsavel: peca.responsavel_id
        ? (porPessoa.get(peca.responsavel_id) ?? null)
        : null,
      // SEMPRE `cliente`: a peça de campanha existe para o cliente decidir.
      // Não há material de campanha que pare no aval interno — ele é o portão,
      // nunca o destino.
      tipoAprovacao: "cliente" as TipoAprovacao,
      anexos: assinada
        ? [{ id: peca.id, nome: "Arte", url: assinada, observacao: null }]
        : [],
    };

    const pendente = minhas.find(
      (r) => r.status === "pendente" && r.escopo === "interna",
    );
    if (pendente) {
      esperando.push({
        ...base,
        rodadaId: pendente.id,
        numeroRodada: pendente.numero_rodada,
        desde: pendente.solicitado_em,
      });
      continue;
    }

    // `>= versao_atual`, a mesma conta de `analiseDosEntregaveis()` e do
    // `avalInterno` do Social: subir uma versão nova depois do aval invalida o
    // aval, porque o que a gestão aprovou não é mais o que iria ao cliente.
    const comAval = minhas
      .filter(
        (r) =>
          r.escopo === "interna" &&
          r.status === "aprovada" &&
          r.numero_rodada >= peca.versao_atual,
      )
      .sort((a, b) => b.numero_rodada - a.numero_rodada)[0];

    const jaFoiNestaVersao = minhas.some(
      (r) => r.escopo === "cliente" && r.numero_rodada >= peca.versao_atual,
    );

    if (comAval && !jaFoiNestaVersao) {
      prontasParaOCliente.push({
        ...base,
        rodadaId: comAval.id,
        numeroRodada: comAval.numero_rodada,
        desde: comAval.decidido_em ?? comAval.solicitado_em,
      });
    }
  }

  return { esperando, prontasParaOCliente };
}

/** Um material que espera o aval interno de quem está olhando (0178). */
export type AvalEsperando = {
  rodadaId: string;
  tipo: "subtask" | "post" | "deliverable";
  titulo: string;
  cliente: string;
  contexto: string;
  quem: string;
  quemAvatar: string | null;
  quando: string;
  link: string;
};

export async function avaisEsperandoPorMim(): Promise<AvalEsperando[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("avais_esperando_por_mim");
  if (error) {
    console.error("[consulta:os avais que esperam por mim]", error);
    return [];
  }
  return (data ?? [])
    .filter((l) => l.link)
    .map((l) => ({
      rodadaId: l.round_id,
      tipo: l.tipo as AvalEsperando["tipo"],
      titulo: l.titulo ?? "Material",
      cliente: l.cliente ?? "",
      contexto: l.contexto ?? "",
      quem: l.quem ?? "Alguém da equipe",
      quemAvatar: l.quem_avatar,
      quando: l.quando,
      link: l.link!,
    }));
}
