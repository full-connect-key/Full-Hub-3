import { vertenteDoPortal, vertenteDosMateriais } from "@/lib/dados/vertentes";
import { obterUsuario } from "@/lib/auth/dal";
import "server-only";

import { ouFalha } from "./consulta";
import { fimDaSemanaNaAgencia, hojeNaAgencia } from "@/lib/dominio/datas";
import { criarClienteServidor } from "@/lib/supabase/server";
import { statusParaOCliente, type ItemDoPortal } from "@/lib/dominio/portal";
import { assinarArquivos, enderecoDaArte } from "./conteudo";
import { urlsDosArquivos } from "./campanhas";
import { lerPostsDoCliente, urlsDasArtes } from "./posts";
import { ROTULO_DA_PLATAFORMA } from "@/lib/dominio/posts";
import type { StatusRodada } from "@/lib/supabase/database.types";

export type Prazos = { hoje: string; fimDaSemana: string };

export function prazosDoPortal(): Prazos {
  const agora = new Date();
  return { hoje: hojeNaAgencia(agora), fimDaSemana: fimDaSemanaNaAgencia(agora) };
}

export async function itensDoPortal(
  clienteId?: string,
): Promise<ItemDoPortal[]> {
  const todos = [
    ...(await etapasComoItens(clienteId)),
    ...(await postsComoItens(clienteId)),
    ...(await entregaveisComoItens(clienteId)),
  ];

  // A BARRA DE VERTENTE (0201): com uma escolhida, ficam os materiais dela e
  // os gerais da conta (sem vertente). Vale para as cinco telas que leem daqui.
  const vertente = await vertenteDoPortal(clienteId);
  let itens = todos;
  if (vertente) {
    const ids = (tipo: string) =>
      todos.filter((i) => i.tipo === tipo).map((i) => i.conteudoId);
    const deCada = await vertenteDosMateriais({
      subtasks: ids("subtask"),
      posts: ids("post"),
      entregaveis: ids("deliverable"),
    });
    itens = todos.filter((i) => {
      const v = deCada.get(`${i.tipo}-${i.conteudoId}`) ?? null;
      return v === null || v === vertente;
    });
  }

  return assinarAsMiniaturas(itens);
}

async function assinarAsMiniaturas(
  itens: ItemDoPortal[],
): Promise<ItemDoPortal[]> {
  const doTipo = (tipo: ItemDoPortal["tipo"]) =>
    itens.filter((i) => i.tipo === tipo).map((i) => i.miniatura);

  const [daEtapa, doPost, daPeca] = await Promise.all([
    assinarArquivos("task-arquivos", doTipo("subtask")),
    urlsDasArtes(doTipo("post")),
    urlsDosArquivos(doTipo("deliverable")),
  ]);

  const mapa = {
    subtask: daEtapa,
    post: doPost,
    deliverable: daPeca,
  } as const;

  return itens.map((item) => ({
    ...item,
    miniatura: enderecoDaArte(item.miniatura, mapa[item.tipo]),
  }));
}

async function etapasComoItens(clienteId?: string): Promise<ItemDoPortal[]> {
  const supabase = await criarClienteServidor();

  // Só as de escopo cliente. A aprovação interna inteira — quem pediu, quem
  // validou, o que foi comentado — fica do lado de cá da parede.
  const todas = ouFalha(
    "as rodadas de aprovação do portal",
    await supabase
      .from("approval_rounds")
      .select(
        "id, content_type, content_id, status, solicitado_em, numero_rodada",
      )
      .eq("escopo", "cliente")
      .eq("content_type", "subtask")
      .order("numero_rodada", { ascending: false }),
  );

  if (todas.length === 0) return [];

  const idsDeConteudo = [...new Set(todas.map((r) => r.content_id))];

  const subtarefas = ouFalha(
    "as etapas do portal",
    await supabase
      .from("subtasks")
      .select("id, task_id, titulo, prazo, status")
      .in("id", idsDeConteudo),
  );

  const idsDeTasks = [...new Set(subtarefas.map((s) => s.task_id))];
  if (idsDeTasks.length === 0) return [];

  const tasks = ouFalha(
    "as demandas do portal",
    await supabase
      .from("tasks")
      .select("id, titulo, client_id")
      .in("id", idsDeTasks),
  );

  const idsDeClientes = [
    ...new Set(tasks.map((t) => t.client_id).filter(Boolean)),
  ] as string[];

  const clientes = idsDeClientes.length
    ? ouFalha(
        "as empresas dos materiais do portal",
        await supabase
          .from("clients")
          .select("id, nome_empresa")
          .in("id", idsDeClientes),
      )
    : [];

  const entregas = ouFalha(
    "os arquivos entregues em cada etapa",
    await supabase
      .from("subtask_entregas")
      .select("subtask_id, tipo, url")
      .in("subtask_id", idsDeConteudo),
  );

  const porTask = new Map(tasks.map((t) => [t.id, t]));
  const porCliente = new Map(clientes.map((c) => [c.id, c]));

  const itens: ItemDoPortal[] = [];

  for (const sub of subtarefas) {
    const task = porTask.get(sub.task_id);
    if (!task || !task.client_id) continue;
    if (clienteId && task.client_id !== clienteId) continue;

    // A rodada que vale é a de maior número: as anteriores são o histórico de
    // um ciclo que já fechou.
    const minhas = todas.filter((r) => r.content_id === sub.id);
    const atual = minhas[0] ?? null;

    itens.push({
      rodadaId: atual?.status === "pendente" ? atual.id : null,
      tipo: "subtask",
      conteudoId: sub.id,
      titulo: sub.titulo,
      demanda: task.titulo,
      demandaId: task.id,
      clienteId: task.client_id,
      cliente: porCliente.get(task.client_id)?.nome_empresa ?? "",
      status: statusParaOCliente({
        rodada: atual?.status ?? null,
        etapaConcluida: sub.status === "concluida",
        aguardandoInformacoes: sub.status === "aguardando_informacoes",
      }),
      prazo: sub.prazo,
      enviadoEm: atual?.solicitado_em ?? null,
      // A primeira entrega em imagem serve de miniatura. Link de Figma ou de
      // Drive não vira imagem, então a maioria fica sem — e o cartão sem
      // miniatura é o caso normal, não a exceção.
      miniatura:
        (entregas ?? []).find(
          (e) =>
            e.subtask_id === sub.id && /\.(png|jpe?g|webp|gif)$/i.test(e.url),
        )?.url ?? null,
      // O material que vem de uma demanda se decide na fila de aprovações —
      // e o cartão LEVA até ela. Com `null` o cartão da Home era uma caixa
      // que não respondia ao clique (relato do usuário).
      caminho: "/aprovacoes",
    });
  }

  return itens;
}

export async function entregasDasEtapas(
  ids: string[],
): Promise<{ subtask_id: string; url: string; nome: string | null }[]> {
  if (ids.length === 0) return [];
  const supabase = await criarClienteServidor();
  return ouFalha(
    "os arquivos entregues das etapas",
    await supabase
      .from("subtask_entregas")
      .select("subtask_id, url, nome")
      .in("subtask_id", ids),
  );
}

export async function materiaisDaDemanda(
  clienteId: string,
  demandaId: string,
): Promise<ItemDoPortal[]> {
  const itens = await itensDoPortal(clienteId);
  return itens.filter((i) => i.demandaId === demandaId);
}

async function postsComoItens(clienteId?: string): Promise<ItemDoPortal[]> {
  const supabase = await criarClienteServidor();

  const posts = await lerPostsDoCliente(clienteId);
  if (posts.length === 0) return [];

  const rodadas = ouFalha(
    "as rodadas dos posts do portal",
    await supabase
      .from("approval_rounds")
      .select("id, content_id, status, numero_rodada")
      .eq("content_type", "post")
      .eq("escopo", "cliente")
      .in(
        "content_id",
        posts.map((p) => p.id),
      )
      .order("numero_rodada", { ascending: false }),
  );

  const pendentePorPost = new Map<string, string>();
  const vistos = new Set<string>();
  for (const r of rodadas) {
    if (vistos.has(r.content_id)) continue;
    vistos.add(r.content_id);
    if (r.status === "pendente") pendentePorPost.set(r.content_id, r.id);
  }

  const idsDeClientes = [...new Set(posts.map((p) => p.client_id))];
  const clientes = ouFalha(
    "as empresas dos posts do portal",
    await supabase
      .from("clients")
      .select("id, nome_empresa")
      .in("id", idsDeClientes),
  );
  const porCliente = new Map(clientes.map((c) => [c.id, c.nome_empresa]));

  return posts.map((post) => ({
    rodadaId: pendentePorPost.get(post.id) ?? null,
    tipo: "post" as const,
    conteudoId: post.id,
    titulo: post.tema,
    // A DEMANDA DE UM POST SÃO AS REDES EM QUE ELE VAI AO AR. Ele pode ter
    // nascido de uma etapa de campanha, mas o nome dela é vocabulário interno
    // — e muitos posts não têm etapa nenhuma, que é caso normal e não exceção.
    demanda: post.plataformas.map((p) => ROTULO_DA_PLATAFORMA[p]).join(" + "),
    // Sem demanda no sentido de `tasks.id`: a dele é o mês de social
    // (`posts.social_task_id` desde a 0088), que nunca nasce de um pedido —
    // e por isso a coluna não entra no `select` acima. O tipo explica a
    // escolha.
    demandaId: null,
    clienteId: post.client_id,
    cliente: porCliente.get(post.client_id) ?? "",
    status: post.status,
    // O prazo que conta para o cliente é o de DECIDIR, e não o de publicação:
    // é o único dos dois que depende dele. Sem prazo de decisão, a data de
    // publicação serve de referência — depois dela não adianta mais aprovar.
    prazo: post.prazo_aprovacao ?? post.data_publicacao,
    enviadoEm: post.enviado_em,
    miniatura: post.thumbnail_url ?? post.arte_url,
    caminho: `/social-media/${post.id}`,
  }));
}

async function entregaveisComoItens(
  clienteId?: string,
): Promise<ItemDoPortal[]> {
  const supabase = await criarClienteServidor();

  // Sem filtro de `enviado_em`: `deliverables_select_cliente` já recusa o que
  // não foi enviado, e repetir a regra aqui criaria um segundo lugar onde ela
  // pode divergir.
  let consulta = supabase
    .from("campaigns")
    .select("id, client_id, nome")
    .order("data_fim");

  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  const campanhas = ouFalha("as campanhas do portal", await consulta);
  if (campanhas.length === 0) return [];

  const linhas = ouFalha(
    "os materiais de campanha do portal",
    await supabase
      .from("deliverables")
      .select(
        "id, campaign_id, parent_id, nome, prazo, status, thumbnail_url, arte_url, enviado_em",
      )
      .in(
        "campaign_id",
        campanhas.map((c) => c.id),
      )
      .order("ordem"),
  );
  if (linhas.length === 0) return [];

  const comFilho = new Set(
    linhas.map((d) => d.parent_id).filter(Boolean) as string[],
  );
  const folhasDaArvore = linhas.filter((d) => !comFilho.has(d.id));
  if (folhasDaArvore.length === 0) return [];

  const rodadas = ouFalha(
    "as rodadas dos materiais de campanha",
    await supabase
      .from("approval_rounds")
      .select("id, content_id, status, numero_rodada, solicitado_em")
      .eq("content_type", "deliverable")
      .eq("escopo", "cliente")
      .in(
        "content_id",
        folhasDaArvore.map((d) => d.id),
      )
      .order("numero_rodada", { ascending: false }),
  );

  const atual = new Map<string, { id: string; status: StatusRodada }>();
  for (const r of rodadas) {
    // A de maior número é a que vale; as anteriores são o histórico de um
    // ciclo que já fechou.
    if (!atual.has(r.content_id)) atual.set(r.content_id, r);
  }

  const porCampanha = new Map(campanhas.map((c) => [c.id, c]));

  const idsDeClientes = [...new Set(campanhas.map((c) => c.client_id))];
  const clientes = ouFalha(
    "as empresas das campanhas do portal",
    await supabase
      .from("clients")
      .select("id, nome_empresa")
      .in("id", idsDeClientes),
  );
  const porCliente = new Map(
    clientes.map((c) => [c.id, c.nome_empresa]),
  );

  return folhasDaArvore.flatMap((item) => {
    const campanha = porCampanha.get(item.campaign_id);
    if (!campanha) return [];

    const rodada = atual.get(item.id);

    return [
      {
        rodadaId: rodada?.status === "pendente" ? rodada.id : null,
        tipo: "deliverable" as const,
        conteudoId: item.id,
        titulo: item.nome,
        // A DEMANDA DE UM ENTREGÁVEL É A CAMPANHA. É o que situa a peça, e é
        // o nome que o cliente reconhece — "Wave Outubro Rosa" diz muito
        // mais que o nome do grupo onde ela está pendurada.
        demanda: campanha.nome,
        // Pelo mesmo motivo do post: a demanda dele é a da campanha, e
        // `abrir_campanha()` abre a própria.
        demandaId: null,
        clienteId: campanha.client_id,
        cliente: porCliente.get(campanha.client_id) ?? "",
        status: item.status,
        prazo: item.prazo,
        enviadoEm: item.enviado_em,
        miniatura: item.thumbnail_url ?? item.arte_url,
        caminho: `/campanhas/${campanha.id}/${item.id}`,
      },
    ];
  });
}

export type Atividade = {
  id: string;
  acao: string;
  quando: string;
  sobre: string;
};

const ACOES_VISIVEIS: Record<string, string> = {
  enviada_ao_cliente: "Enviado para a sua aprovação",
  cliente_aprovou: "Você aprovou",
  cliente_pediu_ajustes: "Você pediu ajustes",
};

const ACOES_PARA_A_EQUIPE: Record<string, string> = {
  enviada_ao_cliente: "Enviado para a aprovação do cliente",
  cliente_aprovou: "O cliente aprovou",
  cliente_pediu_ajustes: "O cliente pediu ajustes",
};

export async function atividadeRecente(
  clienteId?: string,
  comoEquipe = false,
): Promise<Atividade[]> {
  const supabase = await criarClienteServidor();

  const data = ouFalha(
    "a atividade recente do portal",
    await supabase
      .from("task_history")
      .select("id, task_id, subtask_id, acao, created_at")
      .in("acao", Object.keys(ACOES_VISIVEIS))
      .order("created_at", { ascending: false })
      .limit(30),
  );

  const linhas = data;
  if (linhas.length === 0) return [];

  const idsDeTasks = [...new Set(linhas.map((l) => l.task_id))];
  const tasks = ouFalha(
    "as demandas da atividade recente",
    await supabase
      .from("tasks")
      .select("id, titulo, client_id")
      .in("id", idsDeTasks),
  );

  const idsDeSubs = [
    ...new Set(linhas.map((l) => l.subtask_id).filter(Boolean)),
  ] as string[];
  const subs = idsDeSubs.length
    ? ouFalha(
        "as etapas da atividade recente",
        await supabase
          .from("subtasks")
          .select("id, titulo")
          .in("id", idsDeSubs),
      )
    : [];

  const porTask = new Map(tasks.map((t) => [t.id, t]));
  const porSub = new Map(subs.map((s) => [s.id, s]));

  return linhas
    .filter((l) => {
      const task = porTask.get(l.task_id);
      if (!task) return false;
      return !clienteId || task.client_id === clienteId;
    })
    .slice(0, 8)
    .map((l) => ({
      id: l.id,
      acao:
        (comoEquipe ? ACOES_PARA_A_EQUIPE : ACOES_VISIVEIS)[l.acao] ?? l.acao,
      quando: l.created_at,
      sobre:
        (l.subtask_id ? porSub.get(l.subtask_id)?.titulo : null) ??
        porTask.get(l.task_id)?.titulo ??
        "",
    }));
}

export async function registrarAcesso(
  clienteId: string,
  acao: "login" | "visualizou_item" | "download",
  entidade?: { tipo: string; id: string },
): Promise<void> {
  const supabase = await criarClienteServidor();
  const data = { user: await obterUsuario() };
  if (!data.user) return;

  const { error } = await supabase.from("client_access_log").insert({
    user_id: data.user.id,
    client_id: clienteId,
    acao,
    entity_type: entidade?.tipo ?? null,
    entity_id: entidade?.id ?? null,
  });

  if (error) {
    console.error("[registrarAcesso] não gravou o acesso do portal:", error);
  }
}

/** As pessoas com acesso às empresas de quem pergunta, e o último login. */
export type UsuarioDoCliente = {
  user_id: string;
  nome: string;
  email: string;
  ultimo_acesso: string | null;
};

export async function usuariosDoMeuCliente(): Promise<UsuarioDoCliente[]> {
  const supabase = await criarClienteServidor();
  const data = ouFalha(
    "os usuários do portal",
    await supabase.rpc("usuarios_do_meu_cliente"),
  );
  return (data ?? []) as UsuarioDoCliente[];
}

export type PreferenciasDeAviso = {
  novo_conteudo: boolean;
  novo_comentario: boolean;
  lembrete_pendencias: boolean;
  frequencia: "imediato" | "diario" | "nunca";
};

const PADRAO: PreferenciasDeAviso = {
  novo_conteudo: true,
  novo_comentario: true,
  lembrete_pendencias: true,
  frequencia: "imediato",
};

export async function minhasPreferencias(): Promise<PreferenciasDeAviso> {
  const supabase = await criarClienteServidor();

  const linhas = ouFalha(
    "as suas preferências de aviso",
    await supabase
      .from("client_notification_prefs")
      .select("novo_conteudo, novo_comentario, lembrete_pendencias, frequencia")
      .limit(1),
  );

  return (linhas[0] as PreferenciasDeAviso | undefined) ?? PADRAO;
}
