import "server-only";

import {
  assinarArquivos,
  enderecoDaArte,
  marcasDasEntregas,
  type MarcaNaEntrega,
} from "@/lib/dados/conteudo";
import { ouFalha } from "./consulta";

// PELO ALIAS, e não por caminho relativo: o gerador de protótipo troca
// `@/lib/dados/portal` por um stub através do `paths` do TypeScript, e um
// `./portal` escaparia da troca.
import { itensDoPortal } from "@/lib/dados/portal";
import { criarClienteServidor } from "@/lib/supabase/server";

import type {
  ApprovalRound,
  SubtaskEntrega,
  TipoDeConteudo,
} from "@/lib/supabase/database.types";

export type AprovacaoDoCliente = {
  rodadaId: string;
  tipo: TipoDeConteudo;
  /** Onde o material abre, quando ele tem tela própria. Relativo à base. */
  caminho: string | null;
  subtaskId: string;
  /** A demanda de onde o material vem — o filtro `?projeto=` usa isto. */
  taskId?: string;
  titulo: string;
  /** A demanda a que o material pertence. */
  demanda: string;
  numeroRodada: number;
  /** O prazo da etapa, quando ela tem um. É por ele que a fila ordena. */
  prazo: string | null;
  status: ApprovalRound["status"];
  enviadaEm: string;
  decididaEm: string | null;
  comentario: string | null;
  entregas: (Pick<
    SubtaskEntrega,
    "id" | "subtask_id" | "tipo" | "url" | "nome" | "created_at"
  > & { assinado: string | null; marcas?: MarcaNaEntrega[] })[];
  /** Os comentários que a agência marcou como visíveis ao cliente. */
  conversa: { id: string; texto: string; created_at: string; meu: boolean }[];
};

export async function minhasAprovacoes(
  usuarioId: string,
  clienteId?: string,
): Promise<{
  esperando: AprovacaoDoCliente[];
  decididas: AprovacaoDoCliente[];
}> {
  const [montadas, outros] = await Promise.all([
    aprovacoesDeEtapa(usuarioId, clienteId),
    materiaisDasOutrasFrentes(clienteId),
  ]);

  return {
    esperando: [
      ...montadas.filter((a) => a.status === "pendente"),
      ...outros,
    ].sort(porUrgencia),
    decididas: montadas.filter((a) => a.status !== "pendente"),
  };
}

async function aprovacoesDeEtapa(
  usuarioId: string,
  clienteId?: string,
): Promise<AprovacaoDoCliente[]> {
  const supabase = await criarClienteServidor();

  // Com cliente definido, a pergunta começa pelas tasks dele: assim o filtro
  // acontece no banco, e não depois de trazer o que não interessa.
  let idsPermitidos: string[] | null = null;
  if (clienteId) {
    const tasksDoCliente = ouFalha(
      "as demandas da empresa",
      await supabase.from("tasks").select("id").eq("client_id", clienteId),
    );

    const ids = tasksDoCliente.map((t) => t.id);
    if (ids.length === 0) return [];

    const subtarefasDoCliente = ouFalha(
      "as etapas das demandas da empresa",
      await supabase.from("subtasks").select("id").in("task_id", ids),
    );

    idsPermitidos = subtarefasDoCliente.map((s) => s.id);
    if (idsPermitidos.length === 0) return [];
  }

  let consulta = supabase
    .from("approval_rounds")
    .select("*")
    .eq("escopo", "cliente")
    // Idem: esta tela monta cada item a partir de uma subtarefa. Post e
    // entregável entram nos Sprints 12 e 13, com a consulta deles.
    .eq("content_type", "subtask");
  if (idsPermitidos) consulta = consulta.in("content_id", idsPermitidos);

  const rodadas = ouFalha(
    "as aprovações do cliente",
    await consulta.order("solicitado_em", { ascending: false }),
  );

  const todas = rodadas as ApprovalRound[];
  if (todas.length === 0) return [];

  const idsDeSubtarefas = [...new Set(todas.map((r) => r.content_id))];

  const [respostaDeSubtarefas, respostaDeEntregas] = await Promise.all([
    supabase
      .from("subtasks")
      .select("id, task_id, titulo, prazo")
      .in("id", idsDeSubtarefas),
    supabase
      .from("subtask_entregas")
      .select("id, subtask_id, tipo, url, nome, created_at")
      .in("subtask_id", idsDeSubtarefas),
  ]);
  const subtarefas = ouFalha("as etapas em aprovação", respostaDeSubtarefas);
  const entregas = ouFalha("os arquivos entregues", respostaDeEntregas);

  const assinadasDasEntregas = await assinarArquivos(
    "task-arquivos",
    entregas.map((e) => e.url),
  );

  const marcas = await marcasDasEntregas(entregas.map((e) => e.id));

  const idsDeTasks = [...new Set(subtarefas.map((s) => s.task_id))];

  const [respostaDeTasks, respostaDeComentarios] = await Promise.all([
    idsDeTasks.length
      ? supabase.from("tasks").select("id, titulo").in("id", idsDeTasks)
      : Promise.resolve({
          data: [] as { id: string; titulo: string }[],
          error: null,
        }),
    supabase
      .from("task_comentarios")
      .select("id, subtask_id, autor_id, texto, created_at")
      .eq("interno", false)
      .in("subtask_id", idsDeSubtarefas)
      .order("created_at"),
  ]);
  const tasks = ouFalha("as demandas em aprovação", respostaDeTasks);
  const comentarios = ouFalha(
    "a conversa de cada material",
    respostaDeComentarios,
  );

  const porSubtarefa = new Map(subtarefas.map((s) => [s.id, s]));
  const porTask = new Map(tasks.map((t) => [t.id, t]));

  const montar = (rodada: ApprovalRound): AprovacaoDoCliente | null => {
    const sub = porSubtarefa.get(rodada.content_id);
    if (!sub) return null;
    return {
      rodadaId: rodada.id,
      tipo: "subtask",
      caminho: null,
      subtaskId: sub.id,
      taskId: sub.task_id,
      titulo: sub.titulo,
      demanda: porTask.get(sub.task_id)?.titulo ?? "",
      numeroRodada: rodada.numero_rodada,
      prazo: sub.prazo,
      status: rodada.status,
      enviadaEm: rodada.solicitado_em,
      decididaEm: rodada.decidido_em,
      comentario: rodada.comentario,
      entregas: entregas
        .filter((e) => e.subtask_id === sub.id)
        .map((e) => ({
          ...e,
          assinado: enderecoDaArte(e.url, assinadasDasEntregas),
          marcas: marcas.get(e.id) ?? [],
        })),
      conversa: comentarios
        .filter((c) => c.subtask_id === sub.id)
        .map((c) => ({
          id: c.id,
          texto: c.texto,
          created_at: c.created_at,
          meu: c.autor_id === usuarioId,
        })),
    };
  };

  return todas.map(montar).filter(Boolean) as AprovacaoDoCliente[];
}

async function materiaisDasOutrasFrentes(
  clienteId?: string,
): Promise<AprovacaoDoCliente[]> {
  return (await itensDoPortal(clienteId))
    .filter((item) => item.tipo !== "subtask" && item.rodadaId)
    .map(
      (item): AprovacaoDoCliente => ({
        rodadaId: item.rodadaId!,
        tipo: item.tipo,
        caminho: item.caminho,
        // SEM SUBTAREFA, e o campo fica vazio em vez de inventar um id: ele é
        // a chave do material de demanda, e aqui não há um.
        subtaskId: "",
        titulo: item.titulo,
        demanda: item.demanda,
        // A RODADA é a corrente, e o número dela não viaja em `ItemDoPortal`.
        // Um número inventado apareceria como "Rodada 1" numa peça que já foi
        // e voltou três vezes — e a tela esconde o selo quando ele é zero.
        numeroRodada: 0,
        prazo: item.prazo,
        status: "pendente",
        enviadaEm: item.enviadoEm ?? "",
        decididaEm: null,
        comentario: null,
        // OS ARQUIVOS E A CONVERSA FICAM VAZIOS DE PROPÓSITO: eles moram na
        // tela do material, que é onde a arte abre grande. Trazê-los para cá
        // seria oferecer a decisão sem a peça, que é o erro que aquela tela
        // existe para evitar.
        entregas: [],
        conversa: [],
      }),
    );
}

/** Prazo crescente, e quem não tem prazo no fim. */
function porUrgencia(a: AprovacaoDoCliente, b: AprovacaoDoCliente): number {
  if (a.prazo !== b.prazo) {
    if (!a.prazo) return 1;
    if (!b.prazo) return -1;
    return a.prazo.localeCompare(b.prazo);
  }
  // O DESEMPATE É A CHEGADA, da mais antiga para a mais nova: entre dois
  // materiais que vencem no mesmo dia, o que está esperando há mais tempo vem
  // primeiro.
  return a.enviadaEm.localeCompare(b.enviadaEm);
}

export async function quantasEsperamDecisao(): Promise<number> {
  const supabase = await criarClienteServidor();

  // AS TRÊS FRENTES, e não só `subtask`: o selo conta o que a fila lista, e
  // ela passou a listar as três. Contar uma só fazia o selo dizer 2 numa tela
  // em que o Início dizia "3 esperando você".
  const { count, error } = await supabase
    .from("approval_rounds")
    .select("id", { count: "exact", head: true })
    .eq("escopo", "cliente")
    .eq("status", "pendente");

  if (error) {
    console.error("[consulta:o selo de aprovações do portal]", error);
    return 0;
  }
  return count ?? 0;
}
