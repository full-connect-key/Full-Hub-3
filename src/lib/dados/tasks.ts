import "server-only";

import {
  assinarArquivos,
  enderecoDaArte,
  marcasDasEntregas,
  type MarcaNaEntrega,
} from "@/lib/dados/conteudo";
import { vertentesDasContas } from "@/lib/dados/vertentes";
import { ouFalha } from "@/lib/dados/consulta";
import { folhas, type TipoDeItemDeCalendario } from "@/lib/dominio/tasks";
import { situacaoDasRodadas } from "@/lib/tasks/state-machine";
import { hojeNaAgencia } from "@/lib/dominio/datas";
import { criarClienteServidor } from "@/lib/supabase/server";
import type {
  ApprovalRound,
  Subtask,
  SubtaskEntrega,
  SubtaskStatus,
  Task,
  TaskComentario,
  TaskHistory,
  TaskPrioridade,
  TaskReferencia,
  TaskStatus,
} from "@/lib/supabase/database.types";

export type FiltrosDeTask = {
  cliente?: string;
  vertente?: string;
  /** Quem trabalha na demanda — casa pelo responsável das SUBTAREFAS. */
  responsavel?: string;
  prioridade?: TaskPrioridade;
  status?: TaskStatus;
  tipo?: string;
  de?: string;
  ate?: string;
  soAtrasadas?: boolean;
};

export type Pessoa = { id: string; nome: string; avatar_url: string | null };

export type TaskDaLista = Task & {
  cliente: { id: string; nome_empresa: string } | null;
  vertente: { id: string; nome: string; ativa: boolean } | null;
  /** Quem está na demanda, pelos responsáveis das subtarefas. */
  equipe: Pessoa[];
  subtarefasTotal: number;
  subtarefasConcluidas: number;
  /** Soma das estimativas das subtarefas, em minutos. A Task não tem a sua. */
  estimativaMinutos: number | null;
  /** Soma do tempo real das subtarefas, em minutos. */
  tempoRealMinutos: number | null;
  /** O prazo mais apertado entre as subtarefas em aberto. */
  proximoPrazo: string | null;
  /** O início da etapa dona do próximo prazo, para o intervalo em palavras. */
  proximoInicio?: string | null;
  /** Título da subtarefa com aprovação esperando decisão, se houver. */
  aprovacaoPendenteEm: string | null;
  temSubtarefaEmAjustes: boolean;
};

const HOJE = () => hojeNaAgencia();

const CONCLUIDAS: TaskStatus[] = ["concluido"];

export function proximoPrazoAberto(
  linhas: LinhaDeSubtarefa[],
): Map<string, string> {
  const porTask = new Map<string, string>();
  for (const sub of folhas(linhas)) {
    if (sub.status === "concluida" || !sub.prazo) continue;
    const atual = porTask.get(sub.task_id);
    if (!atual || sub.prazo < atual) porTask.set(sub.task_id, sub.prazo);
  }
  return porTask;
}

export function demandaAtrasada(
  status: TaskStatus,
  proximoPrazo: string | null,
  hoje: string,
): boolean {
  return (
    !CONCLUIDAS.includes(status) && proximoPrazo !== null && proximoPrazo < hoje
  );
}

type LinhaDeSubtarefa = Pick<
  Subtask,
  | "id"
  | "task_id"
  | "parent_id"
  | "titulo"
  | "prazo"
  | "data_inicio"
  | "responsavel_id"
  | "status"
  | "estimativa_minutos"
  | "tempo_real_minutos"
>;

export async function enriquecer(tasks: Task[]): Promise<TaskDaLista[]> {
  if (tasks.length === 0) return [];
  const supabase = await criarClienteServidor();

  const ids = tasks.map((t) => t.id);
  // O rascunho ainda não tem cliente (0028) — ele só aparece na tela de quem
  // o criou, e é ali que a pessoa escolhe.
  const idsDeClientes = [
    ...new Set(tasks.map((t) => t.client_id).filter(Boolean)),
  ] as string[];

  const [{ data: clientes }, { data: subtarefas }, vertentesPorConta] =
    await Promise.all([
      supabase
        .from("clients")
        .select("id, nome_empresa")
        .in("id", idsDeClientes),
      // EM LOTES DE 150: a lista inteira de ids no endereço passava do
      // limite quando a agência cresceu ("fetch failed").
      Promise.all(
        Array.from({ length: Math.ceil(ids.length / 150) }, (_, i) =>
          supabase
            .from("subtasks")
            .select(
              "id, task_id, parent_id, titulo, prazo, data_inicio, responsavel_id, status, estimativa_minutos, tempo_real_minutos",
            )
            .in("task_id", ids.slice(i * 150, (i + 1) * 150)),
        ),
      ).then((lotes) => ({
        data: lotes.flatMap((l) => l.data ?? []),
        error: lotes.find((l) => l.error)?.error ?? null,
      })),
      vertentesDasContas(idsDeClientes),
    ]);

  const porVertente = new Map(
    [...vertentesPorConta.values()].flat().map((v) => [v.id, v]),
  );

  const todasAsLinhas = (subtarefas ?? []) as LinhaDeSubtarefa[];
  const linhas = folhas(todasAsLinhas);
  // O prazo em aberto sai da MESMA função que o contador do cabeçalho usa.
  // Enquanto a conta morava aqui dentro, o contador tinha a dele.
  const prazoAberto = proximoPrazoAberto(todasAsLinhas);

  const idsDasLinhas = new Set(linhas.map((s) => s.id));
  // Quais subtarefas têm rodada esperando decisão. É o que o board precisa
  // saber para recusar um arrasto com o motivo certo.
  const pendentes = linhas.length
    ? ouFalha(
        "as rodadas pendentes das etapas",
        // SEM A LISTA DE IDS NO ENDEREÇO: com centenas de etapas o endereço
        // passava do limite e a consulta falhava ("fetch failed"). Rodada
        // pendente é pouca; filtra-se aqui.
        await supabase
          .from("approval_rounds")
          .select("content_id")
          .eq("content_type", "subtask")
          .eq("status", "pendente"),
      )
    : [];

  const comRodadaPendente = new Set(pendentes.map((r) => r.content_id));

  const vinculos = linhas.length
    ? ouFalha(
        "as pessoas a mais das etapas",
        // A MESMA RAZÃO: a tabela é pequena, e a lista de ids no endereço não.
        await supabase
          .from("subtask_responsaveis")
          .select("subtask_id, user_id"),
      ).filter((v) => idsDasLinhas.has(v.subtask_id))
    : [];

  const maisDaEtapa = new Map<string, string[]>();
  for (const v of vinculos) {
    maisDaEtapa.set(v.subtask_id, [
      ...(maisDaEtapa.get(v.subtask_id) ?? []),
      v.user_id,
    ]);
  }

  const idsDePessoas = [
    ...new Set([
      ...linhas.map((s) => s.responsavel_id).filter(Boolean),
      ...vinculos.map((v) => v.user_id),
    ]),
  ] as string[];
  const pessoas = idsDePessoas.length
    ? ouFalha(
        "as pessoas das etapas",
        await supabase
          .from("profiles")
          .select("id, nome, avatar_url")
          .in("id", idsDePessoas),
      )
    : [];

  const porCliente = new Map((clientes ?? []).map((c) => [c.id, c]));
  const porPessoa = new Map(pessoas.map((p) => [p.id, p]));

  const resumos = new Map<string, ReturnType<typeof resumoVazio>>();
  for (const sub of linhas) {
    const atual = resumos.get(sub.task_id) ?? resumoVazio();
    atual.total += 1;
    if (sub.status === "concluida") atual.concluidas += 1;
    if (sub.status === "em_ajustes") atual.emAjustes = true;
    if (comRodadaPendente.has(sub.id) && !atual.aprovacaoPendenteEm) {
      atual.aprovacaoPendenteEm = sub.titulo;
    }
    if (sub.estimativa_minutos !== null)
      atual.estimativa += sub.estimativa_minutos;
    if (sub.tempo_real_minutos !== null)
      atual.tempoReal += sub.tempo_real_minutos;
    // UMA VEZ POR PESSOA E NÃO POR ETAPA: quem tem três etapas na mesma
    // demanda é um rosto, e três iguais lado a lado leriam como três pessoas.
    // É a regra da pilha de avatares de Minhas Tasks.
    for (const quem of [
      sub.responsavel_id,
      ...(maisDaEtapa.get(sub.id) ?? []),
    ]) {
      const pessoa = quem ? porPessoa.get(quem) : null;
      if (pessoa && !atual.equipe.some((p) => p.id === pessoa.id))
        atual.equipe.push(pessoa);
    }
    resumos.set(sub.task_id, atual);
  }

  // A EQUIPE DA DEMANDA DE CAMPANHA (pedido do usuário): ela não tem etapa
  // própria quando é feita de trabalhos ligados, e a coluna dizia "Ninguém
  // ainda". Entram as pessoas das etapas das tasks ligadas à campanha. Só a
  // equipe: contagens e tempo continuam sendo os da própria demanda.
  const campanhas = ouFalha(
    "as campanhas das demandas",
    await supabase.from("campaigns").select("id, task_id").in("task_id", ids),
  );
  if (campanhas.length > 0) {
    const ligadas = ouFalha(
      "os trabalhos das campanhas",
      await supabase
        .from("tasks")
        .select("id, campanha_id")
        .in(
          "campanha_id",
          campanhas.map((c) => c.id),
        ),
    );
    const daCampanha = new Map(campanhas.map((c) => [c.id, c.task_id]));
    const demandaDoTrabalho = new Map(
      ligadas.map((t) => [
        t.id,
        t.campanha_id ? daCampanha.get(t.campanha_id) : null,
      ]),
    );
    if (ligadas.length > 0) {
      const etapas = ouFalha(
        "as etapas dos trabalhos das campanhas",
        await supabase
          .from("subtasks")
          .select("id, task_id, responsavel_id")
          .in(
            "task_id",
            ligadas.map((t) => t.id),
          ),
      );
      const extras = etapas.length
        ? ouFalha(
            "as pessoas a mais dos trabalhos das campanhas",
            await supabase
              .from("subtask_responsaveis")
              .select("subtask_id, user_id")
              .in(
                "subtask_id",
                etapas.map((e) => e.id),
              ),
          )
        : [];
      const quemPorDemanda = new Map<string, Set<string>>();
      const tarefaDaEtapa = new Map(etapas.map((e) => [e.id, e.task_id]));
      const anotar = (etapaTask: string | undefined, quem: string | null) => {
        const demanda = etapaTask ? demandaDoTrabalho.get(etapaTask) : null;
        if (!demanda || !quem) return;
        quemPorDemanda.set(
          demanda,
          (quemPorDemanda.get(demanda) ?? new Set()).add(quem),
        );
      };
      for (const e of etapas) anotar(e.task_id, e.responsavel_id);
      for (const x of extras)
        anotar(tarefaDaEtapa.get(x.subtask_id), x.user_id);

      const faltam = [
        ...new Set([...quemPorDemanda.values()].flatMap((s) => [...s])),
      ].filter((id) => !porPessoa.has(id));
      if (faltam.length) {
        for (const p of ouFalha(
          "as pessoas dos trabalhos das campanhas",
          await supabase
            .from("profiles")
            .select("id, nome, avatar_url")
            .in("id", faltam),
        ))
          porPessoa.set(p.id, p);
      }
      for (const [demanda, quem] of quemPorDemanda) {
        const atual = resumos.get(demanda) ?? resumoVazio();
        for (const id of quem) {
          const pessoa = porPessoa.get(id);
          if (pessoa && !atual.equipe.some((p) => p.id === pessoa.id))
            atual.equipe.push(pessoa);
        }
        resumos.set(demanda, atual);
      }
    }
  }

  return tasks.map((task) => {
    const r = resumos.get(task.id) ?? resumoVazio();
    return {
      ...task,
      cliente: task.client_id ? (porCliente.get(task.client_id) ?? null) : null,
      vertente: task.vertente_id
        ? (() => {
            const v = porVertente.get(task.vertente_id);
            return v ? { id: v.id, nome: v.nome, ativa: v.ativa } : null;
          })()
        : null,
      equipe: r.equipe,
      subtarefasTotal: r.total,
      subtarefasConcluidas: r.concluidas,
      estimativaMinutos: r.estimativa > 0 ? r.estimativa : null,
      tempoRealMinutos: r.tempoReal > 0 ? r.tempoReal : null,
      proximoPrazo: prazoAberto.get(task.id) ?? null,
      proximoInicio:
        linhas.find(
          (s) =>
            s.task_id === task.id &&
            s.status !== "concluida" &&
            s.prazo === prazoAberto.get(task.id),
        )?.data_inicio ?? null,
      aprovacaoPendenteEm: r.aprovacaoPendenteEm,
      temSubtarefaEmAjustes: r.emAjustes,
    };
  });
}

function resumoVazio() {
  return {
    total: 0,
    concluidas: 0,
    estimativa: 0,
    tempoReal: 0,
    aprovacaoPendenteEm: null as string | null,
    emAjustes: false,
    equipe: [] as Pessoa[],
  };
}

export async function listarTasks(
  filtros: FiltrosDeTask = {},
): Promise<TaskDaLista[]> {
  const supabase = await criarClienteServidor();

  // O filtro por pessoa casa pelas SUBTAREFAS: o "responsável da task" não
  // existe mais, e quem trabalha na demanda é quem tem etapa dentro dela.
  let idsPorPessoa: string[] | null = null;
  if (filtros.responsavel) {
    const suas = ouFalha(
      "as demandas em que a pessoa tem etapa",
      await supabase
        .from("subtasks")
        .select("task_id")
        .eq("responsavel_id", filtros.responsavel),
    );
    idsPorPessoa = [...new Set(suas.map((s) => s.task_id))];
    if (idsPorPessoa.length === 0) return [];
  }

  // RASCUNHO NÃO ENTRA EM LISTA NENHUMA (migration 0028). A RLS já esconde o
  // rascunho DOS OUTROS; este filtro esconde o MEU — ele tem a tela própria,
  // no grupo Rascunhos, e no board ou no calendário seria uma demanda que a
  // equipe vê na minha tela e não vê na dela.
  let consulta = supabase
    .from("tasks")
    .select("*")
    .not("publicada_em", "is", null);

  // A DEMANDA LIGADA A UMA CAMPANHA (0166) MORA DENTRO DA DEMANDA DA
  // CAMPANHA — pedido do usuário: ela sai do board, da lista e do calendário
  // e aparece no detalhe da campanha ("Demandas desta campanha").
  // SÓ DEPOIS DE A CAMPANHA FINALIZAR (pedido do usuário, 11/12/2026):
  // enquanto ela está ativa, a demanda continua aparecendo sozinha, fora dela.
  const finalizadas = ouFalha(
    "as campanhas finalizadas",
    await supabase.from("campaigns").select("id").eq("status", "finalizada"),
  );
  if (finalizadas.length > 0) {
    consulta = consulta.or(
      `campanha_id.is.null,campanha_id.not.in.(${finalizadas.map((c) => c.id).join(",")})`,
    );
  }

  if (idsPorPessoa) consulta = consulta.in("id", idsPorPessoa);
  if (filtros.cliente) consulta = consulta.eq("client_id", filtros.cliente);
  // A VERTENTE É FILTRO DE COLUNA, e não de nome: `vertente_id` viaja na
  // própria linha desde a 0118, então não há join nenhum aqui. É isso que
  // faz o recorte valer no board, na lista e no calendário de uma vez — as
  // três leem esta função.
  if (filtros.vertente) consulta = consulta.eq("vertente_id", filtros.vertente);
  if (filtros.prioridade)
    consulta = consulta.eq("prioridade", filtros.prioridade);
  if (filtros.status) consulta = consulta.eq("status", filtros.status);
  if (filtros.tipo) consulta = consulta.eq("task_type_id", filtros.tipo);

  // O período da Task é uma janela: entra tudo que cruza o intervalo pedido.
  if (filtros.de)
    consulta = consulta.or(`data_fim.gte.${filtros.de},data_fim.is.null`);
  if (filtros.ate) consulta = consulta.lte("data_inicio", filtros.ate);

  const linhasDeTask = ouFalha(
    "a lista de demandas",
    await consulta.order("data_fim", {
      ascending: true,
      nullsFirst: false,
    }),
  );
  // AS CONCLUÍDAS, DA MAIS RECENTE PARA A MAIS ANTIGA (pedido do usuário):
  // quem abre a coluna procura a última entrega. As outras seguem pelo prazo.
  const quando = (t: { concluida_em: string | null }) => t.concluida_em ?? "";
  linhasDeTask.sort((a, b) =>
    a.status === "concluido" && b.status === "concluido"
      ? quando(b).localeCompare(quando(a))
      : 0,
  );
  const tasks = await enriquecer(linhasDeTask);

  if (filtros.soAtrasadas) {
    // Atraso é da SUBTAREFA: a Task não tem prazo próprio. A pergunta mora em
    // `demandaAtrasada()`, que é a mesma que o contador do cabeçalho faz.
    const hoje = HOJE();
    return tasks.filter((t) => demandaAtrasada(t.status, t.proximoPrazo, hoje));
  }

  return tasks;
}

export function contarDemandas(tasks: TaskDaLista[], hoje: string) {
  const primeiroDoMes = `${hoje.slice(0, 7)}-01`;

  let abertas = 0;
  let atrasadas = 0;
  let concluidasNoMes = 0;

  for (const task of tasks) {
    if (!CONCLUIDAS.includes(task.status)) abertas += 1;
    if (demandaAtrasada(task.status, task.proximoPrazo, hoje)) atrasadas += 1;
    if (
      task.status === "concluido" &&
      task.concluida_em !== null &&
      task.concluida_em.slice(0, 10) >= primeiroDoMes
    ) {
      concluidasNoMes += 1;
    }
  }

  return { abertas, atrasadas, concluidasNoMes };
}

export async function demandasDaAba(filtros: FiltrosDeTask) {
  const hoje = HOJE();
  const todas = await listarTasks({ ...filtros, soAtrasadas: false });

  return {
    tasks: filtros.soAtrasadas
      ? todas.filter((t) => demandaAtrasada(t.status, t.proximoPrazo, hoje))
      : todas,
    contadores: contarDemandas(todas, hoje),
  };
}

// ---------------------------------------------------------------------------
// Detalhe
// ---------------------------------------------------------------------------

export type RodadaDetalhada = ApprovalRound & {
  solicitante: Pessoa | null;
  decisor: Pessoa | null;
  aprovador: Pessoa | null;
  aprovadores: Pessoa[];
};

export type EntregaDetalhada = SubtaskEntrega & {
  autor: Pessoa | null;
  assinado: string | null;
  /** Os pontos que o cliente marcou sobre este arquivo (0165). */
  marcas?: MarcaNaEntrega[];
};

export type SubtarefaDetalhada = Subtask & {
  responsavel: Pessoa | null;
  outrosResponsaveis: Pessoa[];
  /** De quem ela depende, com o estado de cada uma. */
  dependeDe: { id: string; titulo: string; status: SubtaskStatus }[];
  /** Só os títulos do que ainda não terminou — é o texto do cadeado. */
  dependenciasAbertas: string[];
  rodadas: RodadaDetalhada[];
  entregas: EntregaDetalhada[];
  rodadaPendente: boolean;
  avalInterno: boolean;
  avalFinal: boolean;
  enviadaAoCliente: boolean;
  rodadaAtual: number;
};

export type TaskCompleta = TaskDaLista & {
  subtarefas: SubtarefaDetalhada[];
  referencias: TaskReferencia[];
  comentarios: (TaskComentario & { autor: Pessoa | null })[];
  historico: (TaskHistory & { autor: Pessoa | null })[];
  tipo: { id: string; nome: string } | null;
  autor: Pessoa | null;
};

export async function obterTask(id: string): Promise<TaskCompleta | null> {
  const supabase = await criarClienteServidor();

  const task = ouFalha<Task>(
    "a demanda",
    await supabase.from("tasks").select("*").eq("id", id).maybeSingle(),
  );
  if (!task) return null;

  const [respEtapas, respReferencias, respComentarios, respHistorico] =
    await Promise.all([
      supabase.from("subtasks").select("*").eq("task_id", id).order("ordem"),
      supabase
        .from("task_referencias")
        .select("*")
        .eq("task_id", id)
        .order("created_at"),
      supabase
        .from("task_comentarios")
        .select("*")
        .eq("task_id", id)
        .order("created_at"),
      supabase
        .from("task_history")
        .select("*")
        .eq("task_id", id)
        .order("created_at", { ascending: false }),
    ]);

  const subtarefas = ouFalha("as etapas da demanda", respEtapas);
  const referencias = ouFalha("as referências da demanda", respReferencias);
  const comentarios = ouFalha("os comentários da demanda", respComentarios);
  const historico = ouFalha("o histórico da demanda", respHistorico);

  const idsDeSubtarefas = subtarefas.map((s) => s.id);

  const [respRodadas, respEntregas, respDependencias] = await Promise.all([
    idsDeSubtarefas.length
      ? supabase
          .from("approval_rounds")
          .select("*")
          .eq("content_type", "subtask")
          .in("content_id", idsDeSubtarefas)
          .order("numero_rodada", { ascending: false })
      : Promise.resolve({ data: [] as ApprovalRound[], error: null }),
    idsDeSubtarefas.length
      ? supabase
          .from("subtask_entregas")
          .select("*")
          .in("subtask_id", idsDeSubtarefas)
          .order("created_at")
      : Promise.resolve({ data: [] as SubtaskEntrega[], error: null }),
    idsDeSubtarefas.length
      ? supabase
          .from("subtask_dependencies")
          .select("subtask_id, depende_de_id")
          .in("subtask_id", idsDeSubtarefas)
      : Promise.resolve({
          data: [] as { subtask_id: string; depende_de_id: string }[],
          error: null,
        }),
  ]);

  const rodadas = ouFalha("as rodadas da demanda", respRodadas);
  const entregas = ouFalha("as entregas das etapas", respEntregas);
  const dependencias = ouFalha("as dependências das etapas", respDependencias);

  const aprovadoresExtras = rodadas.length
    ? ouFalha(
        "quem mais recebeu cada envio",
        await supabase
          .from("approval_round_aprovadores")
          .select("round_id, user_id")
          .in(
            "round_id",
            rodadas.map((r) => r.id),
          )
          .order("created_at"),
      )
    : [];

  const extras = ouFalha(
    "quem mais faz cada etapa",
    await supabase
      .from("subtask_responsaveis")
      .select("subtask_id, user_id")
      .in(
        "subtask_id",
        subtarefas.map((s) => s.id),
      )
      .order("created_at"),
  );

  const assinadasDasEntregas = await assinarArquivos(
    "task-arquivos",
    entregas.map((e) => e.url),
  );
  const marcasPorEntrega = await marcasDasEntregas(entregas.map((e) => e.id));

  const ids = [
    ...new Set(
      [
        task.criado_por,
        ...subtarefas.map((s) => s.responsavel_id),
        ...extras.map((e) => e.user_id),
        ...comentarios.map((c) => c.autor_id),
        ...historico.map((h) => h.autor_id),
        ...rodadas.flatMap((r) => [
          r.solicitado_por,
          r.decidido_por,
          r.aprovador_id,
        ]),
        ...aprovadoresExtras.map((a) => a.user_id),
        ...entregas.map((e) => e.enviado_por),
      ].filter(Boolean),
    ),
  ] as string[];

  const [respPessoas, respTipo] = await Promise.all([
    ids.length
      ? supabase.from("profiles").select("id, nome, avatar_url").in("id", ids)
      : Promise.resolve({ data: [] as Pessoa[], error: null }),
    task.task_type_id
      ? supabase
          .from("task_types")
          .select("id, nome")
          .eq("id", task.task_type_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const pessoas = ouFalha("as pessoas da demanda", respPessoas);
  const tipo = ouFalha<{ id: string; nome: string } | null>(
    "o workflow da demanda",
    respTipo,
  );

  const porPessoa = new Map(pessoas.map((p) => [p.id, p]));
  const porSubtarefa = new Map(subtarefas.map((s) => [s.id, s]));
  const [enriquecida] = await enriquecer([task]);

  const detalhadas: SubtarefaDetalhada[] = subtarefas.map((sub) => {
    const minhasRodadas = rodadas.filter((r) => r.content_id === sub.id);
    const situacao = situacaoDasRodadas(minhasRodadas, sub.tipo_aprovacao);

    const dependeDe = dependencias
      .filter((d) => d.subtask_id === sub.id)
      .map((d) => porSubtarefa.get(d.depende_de_id))
      .filter(Boolean)
      .map((dep) => ({
        id: dep!.id,
        titulo: dep!.titulo,
        status: dep!.status,
      }));

    return {
      ...sub,
      responsavel: sub.responsavel_id
        ? (porPessoa.get(sub.responsavel_id) ?? null)
        : null,
      outrosResponsaveis: extras
        .filter(
          (e) => e.subtask_id === sub.id && e.user_id !== sub.responsavel_id,
        )
        .map((e) => porPessoa.get(e.user_id))
        .filter((p): p is Pessoa => Boolean(p)),
      dependeDe,
      dependenciasAbertas: dependeDe
        .filter((d) => d.status !== "concluida")
        .map((d) => d.titulo),
      rodadas: minhasRodadas.map((r) => ({
        ...r,
        solicitante: porPessoa.get(r.solicitado_por) ?? null,
        decisor: r.decidido_por
          ? (porPessoa.get(r.decidido_por) ?? null)
          : null,
        aprovador: r.aprovador_id
          ? (porPessoa.get(r.aprovador_id) ?? null)
          : null,
        aprovadores: [
          ...(r.aprovador_id ? [r.aprovador_id] : []),
          ...aprovadoresExtras
            .filter((a) => a.round_id === r.id && a.user_id !== r.aprovador_id)
            .map((a) => a.user_id),
        ]
          // O NOME QUE NÃO VOLTOU FICA DE FORA: `profiles_select` é `own or
          // is_gestor()`, então o colaborador lê UM perfil — o dele. A lista
          // mais curta diz o que ela sabe; um "—" afirmaria que há alguém sem
          // nome.
          .map((id) => porPessoa.get(id))
          .filter((p): p is Pessoa => Boolean(p)),
      })),
      entregas: entregas
        .filter((e) => e.subtask_id === sub.id)
        .map((e) => ({
          ...e,
          autor: porPessoa.get(e.enviado_por) ?? null,
          assinado: enderecoDaArte(e.url, assinadasDasEntregas),
          marcas: marcasPorEntrega.get(e.id) ?? [],
        })),
      ...situacao,
    };
  });

  return {
    ...enriquecida,
    autor: porPessoa.get(task.criado_por) ?? null,
    tipo: tipo ?? null,
    subtarefas: detalhadas,
    referencias: referencias ?? [],
    comentarios: comentarios.map((comentario) => ({
      ...comentario,
      autor: porPessoa.get(comentario.autor_id) ?? null,
    })),
    historico: historico.map((evento) => ({
      ...evento,
      autor: evento.autor_id ? (porPessoa.get(evento.autor_id) ?? null) : null,
    })),
  };
}

// ---------------------------------------------------------------------------
// Calendário
// ---------------------------------------------------------------------------

export type ItemDeCalendario = {
  chave: string;
  tipo: TipoDeItemDeCalendario;
  taskId: string;
  titulo: string;
  demanda: string | null;
  inicio: string | null;
  prazo: string;
  prioridade: TaskPrioridade;
  status: TaskStatus;
  concluida: boolean;
  /** A etapa ainda não começou: o calendário a pinta de "A produzir". */
  naoIniciada?: boolean;
  responsavel: Pessoa | null;
  cliente: string | null;
  href?: string;
};

export async function itensDoCalendario(
  filtros: FiltrosDeTask = {},
): Promise<ItemDeCalendario[]> {
  const tasks = await listarTasks({
    ...filtros,
    de: undefined,
    ate: undefined,
  });
  if (tasks.length === 0) return [];

  const supabase = await criarClienteServidor();

  // Sem o filtro de prazo na consulta, de propósito: para saber quem é
  // agrupadora é preciso ver as filhas, e filha sem prazo não voltaria. O
  // filtro entra depois, em `comPrazo`.
  const todas = ouFalha(
    "as etapas do calendário",
    await supabase
      .from("subtasks")
      .select("*")
      .in(
        "task_id",
        tasks.map((t) => t.id),
      ),
  );

  // A agrupadora fica FORA do calendário. O prazo dela, quando existe, é o que
  // sobrou de quando ela era folha — mostrar os dois poria a mesma entrega
  // duas vezes no mesmo mês, uma delas com uma data que ninguém mais usa.
  const subtarefas = folhas(todas).filter((s) => s.prazo !== null);

  const idsDePessoas = [
    ...new Set(subtarefas.map((s) => s.responsavel_id).filter(Boolean)),
  ] as string[];

  const pessoas = idsDePessoas.length
    ? ouFalha(
        "as pessoas do calendário",
        await supabase
          .from("profiles")
          .select("id, nome, avatar_url")
          .in("id", idsDePessoas),
      )
    : [];

  const porPessoa = new Map(pessoas.map((p) => [p.id, p]));
  const porTask = new Map(tasks.map((t) => [t.id, t]));

  const itens: ItemDeCalendario[] = [];

  for (const sub of subtarefas ?? []) {
    const mae = porTask.get(sub.task_id);
    if (!mae || !sub.prazo) continue;
    // O filtro de pessoa vale pelo responsável da SUBTAREFA: é a pauta dela
    // que se quer enxergar, não a da demanda inteira.
    if (filtros.responsavel && sub.responsavel_id !== filtros.responsavel)
      continue;
    itens.push({
      chave: `subtarefa-${sub.id}`,
      tipo: "subtarefa",
      taskId: sub.task_id,
      titulo: sub.titulo,
      demanda: mae.titulo,
      inicio: sub.data_inicio,
      prazo: sub.prazo,
      prioridade: sub.prioridade,
      status: mae.status,
      concluida: sub.status === "concluida",
      naoIniciada: sub.status === "nao_iniciada",
      responsavel: sub.responsavel_id
        ? (porPessoa.get(sub.responsavel_id) ?? null)
        : null,
      cliente: mae.cliente?.nome_empresa ?? null,
    });
  }

  if (!filtros.vertente) {
    itens.push(...(await campanhasNoCalendario(filtros)));
  }

  return itens.sort((a, b) => a.prazo.localeCompare(b.prazo));
}

async function campanhasNoCalendario(
  filtros: FiltrosDeTask,
): Promise<ItemDeCalendario[]> {
  // Com "pauta da Marina" selecionado, campanha e entregável somem em vez de
  // aparecerem todos: mostrar tudo seria a tela desmentindo o próprio filtro.
  // Eles não têm responsável — `deliverables.responsavel_id` existe, mas
  // ninguém o preenche até a tela interna de produção existir.
  if (filtros.responsavel) return [];

  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("campaigns")
    .select("id, client_id, nome, data_fim, status")
    .order("data_fim");

  if (filtros.cliente) consulta = consulta.eq("client_id", filtros.cliente);

  const linhasDeCampanha = ouFalha(
    "as campanhas do calendário",
    await consulta,
  );
  const campanhas = linhasDeCampanha.filter((c) => c.status !== "cancelada");
  if (campanhas.length === 0) return [];

  // UMA IDA SÓ: a consulta de `deliverables` saiu com as linhas deles.
  const clientes = ouFalha(
    "os clientes das campanhas do calendário",
    await supabase
      .from("clients")
      .select("id, nome_empresa, slug")
      .in("id", [...new Set(campanhas.map((c) => c.client_id))]),
  );

  const porCliente = new Map(clientes.map((c) => [c.id, c]));

  const destino = (clienteId: string, resto: string) => {
    const slug = porCliente.get(clienteId)?.slug;
    return slug ? `/portal/${slug}/campanhas/${resto}` : undefined;
  };

  return campanhas.map((campanha) => ({
    chave: `campanha-${campanha.id}`,
    tipo: "campanha" as const,
    taskId: campanha.id,
    titulo: campanha.nome,
    demanda: null,
    inicio: null,
    prazo: campanha.data_fim,
    prioridade: "normal" as TaskPrioridade,
    status: "em_andamento" as TaskStatus,
    concluida: campanha.status === "finalizada",
    responsavel: null,
    cliente: porCliente.get(campanha.client_id)?.nome_empresa ?? null,
    href: destino(campanha.client_id, campanha.id),
  }));
}

export async function urlsDosArquivos(
  caminhos: string[],
): Promise<Record<string, string>> {
  if (caminhos.length === 0) return {};

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.storage
    .from("task-arquivos")
    .createSignedUrls(caminhos, 3600);
  if (error) console.error("[storage:assinar]", error);

  const mapa: Record<string, string> = {};
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) mapa[item.path] = item.signedUrl;
  }
  return mapa;
}

// ---------------------------------------------------------------------------
// Os rascunhos (migration 0028)
// ---------------------------------------------------------------------------

export type RascunhoDaLista = {
  id: string;
  titulo: string;
  cliente: string | null;
  subtarefas: number;
  /** Quando foi mexido pela última vez — é por ela que os 7 dias contam. */
  updated_at: string;
};

export async function meusRascunhos(): Promise<RascunhoDaLista[]> {
  const supabase = await criarClienteServidor();

  const lista = ouFalha(
    "os meus rascunhos",
    await supabase
      .from("tasks")
      .select("id, titulo, client_id, updated_at")
      .is("publicada_em", null)
      .order("updated_at", { ascending: false }),
  );
  if (lista.length === 0) return [];

  const idsDeClientes = [
    ...new Set(lista.map((r) => r.client_id).filter(Boolean)),
  ] as string[];

  const [{ data: clientes }, { data: etapas }] = await Promise.all([
    idsDeClientes.length
      ? supabase
          .from("clients")
          .select("id, nome_empresa")
          .in("id", idsDeClientes)
      : Promise.resolve({ data: [] as { id: string; nome_empresa: string }[] }),
    supabase
      .from("subtasks")
      .select("task_id")
      .in(
        "task_id",
        lista.map((r) => r.id),
      ),
  ]);

  const porCliente = new Map(
    (clientes ?? []).map((c) => [c.id, c.nome_empresa]),
  );

  return lista.map((r) => ({
    id: r.id,
    titulo: r.titulo,
    cliente: r.client_id ? (porCliente.get(r.client_id) ?? null) : null,
    subtarefas: (etapas ?? []).filter((e) => e.task_id === r.id).length,
    updated_at: r.updated_at,
  }));
}

export async function rascunhosAExpirar(): Promise<
  { id: string; titulo: string }[]
> {
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "os rascunhos a expirar",
    await supabase.rpc("rascunhos_a_expirar"),
  );
  return linhas.map((r) => ({ id: r.id, titulo: r.titulo }));
}

export async function referenciasDaDemanda(taskId: string): Promise<{
  referencias: TaskReferencia[];
  urls: Record<string, string>;
}> {
  const supabase = await criarClienteServidor();

  const referencias = ouFalha(
    "as referências da demanda",
    await supabase
      .from("task_referencias")
      .select("*")
      .eq("task_id", taskId)
      .order("created_at"),
  );

  const urls = await urlsDosArquivos(
    referencias.filter((r) => r.tipo === "arquivo").map((r) => r.url),
  );

  return { referencias, urls };
}

export type DemandaLigada = { id: string; titulo: string; status: string };

/**
 * AS DEMANDAS LIGADAS À CAMPANHA DESTA DEMANDA (0166) — quando a demanda é a
 * de uma campanha. É o que o board deixou de mostrar solto.
 */
export async function demandasLigadasACampanhaDaTask(
  taskId: string,
): Promise<DemandaLigada[]> {
  const supabase = await criarClienteServidor();
  const campanha = ouFalha(
    "a campanha da demanda",
    await supabase
      .from("campaigns")
      .select("id")
      .eq("task_id", taskId)
      .limit(1),
  )[0];
  if (!campanha) return [];
  return ouFalha(
    "as demandas da campanha",
    await supabase
      .from("tasks")
      .select("id, titulo, status")
      .eq("campanha_id", campanha.id)
      .not("publicada_em", "is", null)
      .order("data_inicio"),
  );
}

/**
 * O post extra que esta task acompanha (0212), com o endereço do social do mês
 * da conta já aberto nele (pedido do usuário).
 */
export async function postDoExtra(taskId: string): Promise<string | null> {
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "o post do extra",
    await supabase
      .from("posts")
      .select("id, client_id, data_publicacao")
      .eq("task_extra_id", taskId)
      // Só a task AVULSA de um post: a demanda do mês pode abrigar vários
      // extras (0233), e aí não há "o post" dela.
      .is("etapa_extra_id", null)
      .limit(1),
  );
  const post = linhas[0];
  if (!post) return null;
  const mes = (post.data_publicacao ?? hojeNaAgencia()).slice(0, 7);
  return `/painel/social-media?mes=${mes}&cliente=${post.client_id}&post=${post.id}`;
}
