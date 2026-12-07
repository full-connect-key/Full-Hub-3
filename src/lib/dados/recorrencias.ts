import "server-only";

import { ouFalha } from "./consulta";
import { feriadosComNome } from "./full-days";

import { hojeNaAgencia } from "@/lib/dominio/datas";

import { criarClienteServidor } from "@/lib/supabase/server";
import type { TaskRecurrence } from "@/lib/supabase/database.types";

export type RecorrenciaNaTela = TaskRecurrence & {
  cliente: string;
  /** Nome de quem configurou. A tela mostra "por Carla", não um uuid. */
  criadoPor: string | null;
  /** Quantas tasks já saíram dela. */
  geradas: number;
  /**
   * Quantas das últimas três execuções deram erro. Três é o que a lista
   * destaca — uma falha isolada é ruído, três seguidas é uma regra parada.
   */
  errosRecentes: number;
};

export async function listarRecorrencias(): Promise<RecorrenciaNaTela[]> {
  const supabase = await criarClienteServidor();

  const [respostaDeRegras, respostaDeClientes, respostaDePessoas] =
    await Promise.all([
      supabase
        .from("task_recurrences")
        .select("*")
        .order("ativo", { ascending: false })
        .order("proxima_geracao_em", { ascending: true, nullsFirst: false })
        .order("nome"),
      supabase.from("clients").select("id, nome_empresa"),
      supabase.from("profiles").select("id, nome"),
    ]);
  const lista = ouFalha("as regras de recorrência", respostaDeRegras);
  const clientes = ouFalha("as empresas das regras", respostaDeClientes);
  const pessoas = ouFalha("as pessoas das regras", respostaDePessoas);

  if (lista.length === 0) return [];

  const nomeDoCliente = new Map(clientes.map((c) => [c.id, c.nome_empresa]));
  const nomeDaPessoa = new Map(pessoas.map((p) => [p.id, p.nome]));

  // AS EXECUÇÕES VÊM DE UMA CONSULTA SÓ, para todas as regras. Uma por regra
  // seria uma consulta por linha da lista — o problema clássico, e numa tela
  // que a agência abre para conferir vinte regras de uma vez.
  const execucoes = ouFalha(
    "as execuções de cada regra",
    await supabase
      .from("recurrence_runs")
      .select("recurrence_id, status, created_at")
      .in("recurrence_id", lista.map((r) => r.id))
      .order("created_at", { ascending: false }),
  );

  const porRegra = new Map<string, { status: string }[]>();
  for (const linha of execucoes) {
    const atual = porRegra.get(linha.recurrence_id) ?? [];
    atual.push({ status: linha.status });
    porRegra.set(linha.recurrence_id, atual);
  }

  return lista.map((regra) => {
    const corridas = porRegra.get(regra.id) ?? [];
    return {
      ...regra,
      cliente: nomeDoCliente.get(regra.client_id) ?? "—",
      criadoPor: nomeDaPessoa.get(regra.criado_por) ?? null,
      geradas: corridas.filter((c) => c.status === "gerada").length,
      errosRecentes: corridas.slice(0, 3).filter((c) => c.status === "erro").length,
    };
  });
}

export type ExecucaoNaTela = {
  id: string;
  chave: string;
  status: "gerada" | "pulada" | "erro";
  taskId: string | null;
  tituloDaTask: string | null;
  motivo: string | null;
  avisos: string[];
  subtarefas: number | null;
  quando: string;
};

/** Uma regra só, para a tela de edição. */
export async function buscarRecorrencia(id: string) {
  const supabase = await criarClienteServidor();
  // `limit(1)` E NÃO `maybeSingle()`: a resposta dele é uma união de duas
  // formas, e o genérico de `ouFalha` resolve a união para `never` — o erro não
  // sai aqui, sai em quem lê um campo da regra.
  const [regra] = ouFalha(
    "a regra de recorrência",
    await supabase.from("task_recurrences").select("*").eq("id", id).limit(1),
  );
  if (!regra) return null;

  const vinculos = ouFalha(
    "as contas da recorrência",
    await supabase
      .from("task_recurrence_clients")
      .select("client_id")
      .eq("recurrence_id", id)
      .order("created_at"),
  );

  return {
    ...regra,
    outras_contas: vinculos
      .map((v) => v.client_id)
      .filter((c) => c !== regra.client_id),
  };
}

export async function feriadosParaAPrevia(): Promise<string[]> {
  const hoje = hojeNaAgencia();
  const fim = `${Number(hoje.slice(0, 4)) + 3}-12-31`;
  const feriados = await feriadosComNome(hoje, fim);
  return feriados.map((f) => f.data);
}

export async function modeloDeUmaTask(taskId: string) {
  const supabase = await criarClienteServidor();

  const [task] = ouFalha(
    "a demanda que vai virar recorrente",
    await supabase
      .from("tasks")
      .select("id, titulo, client_id, prioridade, link_entrega, briefing_rico, data_inicio")
      .eq("id", taskId)
      .limit(1),
  );
  if (!task) return null;

  const todas = ouFalha(
    "as etapas da demanda",
    await supabase
      .from("subtasks")
      .select("id, parent_id, titulo, responsavel_id, prazo, prioridade, estimativa_minutos, requer_aprovacao, tipo_aprovacao, ordem")
      .eq("task_id", taskId)
      .order("ordem"),
  );
  const temFilha = new Set(todas.map((e) => e.parent_id).filter(Boolean));
  const folhas = todas.filter((e) => !temFilha.has(e.id));

  const inicio = task.data_inicio ? new Date(`${task.data_inicio}T12:00:00`) : null;

  return {
    clienteId: task.client_id,
    modelo: {
      titulo: task.titulo,
      // SEM PADRÃO ao vir de uma task: as etapas dela já têm dono, e um
      // padrão aqui só cobriria as que não têm — que é o que a pessoa vai
      // decidir olhando a lista.
      responsavel_padrao: null,
      briefing_rico: task.briefing_rico,
      prioridade: task.prioridade,
      pasta_entrega: task.link_entrega ?? "",
      subtarefa_diaria: null,
      subtarefas: folhas.map((e) => ({
        titulo: e.titulo,
        responsavel_id: e.responsavel_id,
        prazo_offset_dias:
          e.prazo && inicio
            ? Math.max(
                0,
                Math.round(
                  (new Date(`${e.prazo}T12:00:00`).getTime() - inicio.getTime()) /
                    86_400_000,
                ),
              )
            : 0,
        prioridade: e.prioridade,
        estimativa_minutos: e.estimativa_minutos,
        requer_aprovacao: e.requer_aprovacao,
        tipo_aprovacao: e.tipo_aprovacao,
        depende_de_ordem: null,
      })),
      referencias: [] as { tipo: "link"; url: string; titulo: string | null }[],
    },
  };
}
