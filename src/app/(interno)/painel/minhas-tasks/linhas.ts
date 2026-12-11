import { ClipboardList, FolderKanban, Images, type LucideIcon } from "lucide-react";

import type { MinhaSubtarefa, MinhaTask } from "@/lib/dados/minhas-tasks";
import type { Pessoa } from "@/lib/dados/tasks";
import { quemMaisEstaNa } from "@/lib/dominio/tasks";
import { ROTULOS_DE_SUBTAREFA, STATUS_DE_SUBTAREFA } from "@/lib/tasks/state-machine";
import type { SubtaskStatus, TaskStatus } from "@/lib/supabase/database.types";

export type LinhaPessoal = {
  chave: string;
  taskId: string;
  /** A demanda a que a etapa pertence — o contexto, nunca o item. */
  demanda: {
    titulo: string;
    cliente: string | null;
    status: TaskStatus;
    /** Quantas etapas a demanda tem ao todo, e quantas delas são minhas. */
    total: number;
    minhas: number;
    outros: Pessoa[];
    social: { clienteId: string; mes: string } | null;
  };
  subtarefa: MinhaSubtarefa;
};

function ordenar(a: LinhaPessoal, b: LinhaPessoal): number {
  const pa = a.subtarefa.prazo;
  const pb = b.subtarefa.prazo;
  if (pa !== pb) {
    if (!pa) return 1;
    if (!pb) return -1;
    return pa.localeCompare(pb);
  }
  const demandas = a.demanda.titulo.localeCompare(b.demanda.titulo, "pt-BR");
  if (demandas !== 0) return demandas;
  return a.subtarefa.ordem - b.subtarefa.ordem;
}

/** O prazo que manda na demanda: o da minha etapa em aberto mais próxima. */
export function meuPrazoNaTask(task: MinhaTask): string | null {
  const prazos = task.minhasSubtarefas
    .filter((s) => s.status !== "concluida" && s.prazo)
    .map((s) => s.prazo as string)
    .sort();
  return prazos[0] ?? null;
}

export function montarLinhas(tasks: MinhaTask[]): LinhaPessoal[] {
  return tasks
    .flatMap((task): LinhaPessoal[] =>
      task.minhasSubtarefas.map((sub) => ({
        chave: `etapa-${sub.id}`,
        taskId: task.id,
        demanda: {
          titulo: task.titulo,
          cliente: task.cliente?.nome_empresa ?? null,
          status: task.status,
          total: task.subtarefasTotal,
          minhas: task.minhasSubtarefas.length,
          outros: quemMaisEstaNa(task.outrasSubtarefas),
          social:
            task.social_do_mes && task.cliente
              ? { clienteId: task.cliente.id, mes: task.social_do_mes.slice(0, 7) }
              : null,
        },
        subtarefa: sub,
      })),
    )
    .sort(ordenar);
}

export const AREAS = ["demandas", "campanhas", "social"] as const;
export type AreaDeTrabalho = (typeof AREAS)[number];

export const ROTULOS_DE_AREA: Record<AreaDeTrabalho, string> = {
  demandas: "Demandas",
  campanhas: "Campanhas",
  social: "Social Media",
};

export const ROTA_DA_AREA = {
  demandas: null,
  campanhas: "/painel/aprovacoes",
  social: "/painel/social-media",
} as const satisfies Record<AreaDeTrabalho, string | null>;

export const ICONE_DA_AREA: Record<AreaDeTrabalho, LucideIcon> = {
  demandas: ClipboardList,
  campanhas: FolderKanban,
  social: Images,
};

export function areaDaLinha(linha: LinhaPessoal): AreaDeTrabalho {
  if (linha.subtarefa.social_papel) return "social";
  return linha.subtarefa.campanha ? "campanhas" : "demandas";
}

export function ehArea(valor: string | undefined): valor is AreaDeTrabalho {
  return Boolean(valor) && (AREAS as readonly string[]).includes(valor as string);
}

export function destinoDaEtapa(
  linha: LinhaPessoal,
): { href: string; rotulo: string; titulo: string } | null {
  const area = areaDaLinha(linha);

  if (area === "social") {
    // O MÊS E A CONTA, nunca o índice: `?aba=social` sem os dois abre a lista
    // de contas, que é de onde a pessoa teria de procurar o mês outra vez.
    const s = linha.demanda.social;
    if (!s) return null;
    return {
      href: `/painel/social-media?aba=social&mes=${s.mes}&cliente=${s.clienteId}`,
      rotulo: "Social Media",
      titulo: `Abrir ${linha.demanda.titulo} no Social Media`,
    };
  }

  if (area === "campanhas") {
    const c = linha.subtarefa.campanha;
    if (!c) return null;
    return {
      href: `/painel/aprovacoes/campanhas/${c.id}`,
      rotulo: "Campanhas",
      titulo: `Abrir a campanha ${c.nome}`,
    };
  }

  return null;
}

export const STATUS_EM_ORDEM: { status: SubtaskStatus; titulo: string }[] = [
  { status: "nao_iniciada", titulo: ROTULOS_DE_SUBTAREFA.nao_iniciada },
  { status: "em_andamento", titulo: ROTULOS_DE_SUBTAREFA.em_andamento },
  {
    status: "aguardando_informacoes",
    titulo: ROTULOS_DE_SUBTAREFA.aguardando_informacoes,
  },
  {
    status: "enviada_aprovacao",
    titulo: ROTULOS_DE_SUBTAREFA.enviada_aprovacao,
  },
  { status: "em_ajustes", titulo: ROTULOS_DE_SUBTAREFA.em_ajustes },
  { status: "concluida", titulo: ROTULOS_DE_SUBTAREFA.concluida },
];

const SEM_LUGAR = STATUS_DE_SUBTAREFA.filter(
  (status) => !STATUS_EM_ORDEM.some((linha) => linha.status === status),
);
if (SEM_LUGAR.length > 0) {
  throw new Error(
    `Status de subtarefa sem lugar em Minhas Tasks: ${SEM_LUGAR.join(", ")}. ` +
      "Toda etapa precisa cair em algum grupo, senão ela some da tela sem avisar.",
  );
}

/**
 * AS CONCLUÍDAS, DA MAIS RECENTE PARA A MAIS ANTIGA (pedido do usuário,
 * 11/12/2026): quem abre o grupo procura a última entrega. Os outros grupos
 * ficam como vieram.
 */
export function recentesPrimeiro(
  status: SubtaskStatus,
  itens: LinhaPessoal[],
): LinhaPessoal[] {
  if (status !== "concluida") return itens;
  const quando = (l: LinhaPessoal) => l.subtarefa.concluida_em ?? "";
  return [...itens].sort((a, b) => quando(b).localeCompare(quando(a)));
}
