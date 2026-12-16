import type {
  SubtaskStatus,
  TaskPrioridade,
  TaskStatus,
} from "@/lib/supabase/database.types";

export const STATUS_DE_TASK: TaskStatus[] = [
  "nao_iniciada",
  "em_andamento",
  "aguardando_informacoes",
  "em_aprovacao",
  "em_ajustes",
  "entregue",
  "concluida",
];

export const ROTULOS_DE_STATUS: Record<TaskStatus, string> = {
  nao_iniciada: "Iniciar",
  em_andamento: "Em andamento",
  aguardando_informacoes: "Aguardando informações",
  em_aprovacao: "Aguardando aprovação",
  em_ajustes: "Em ajuste",
  entregue: "Entregue",
  concluida: "Concluída",
  cancelada: "Cancelada",
};

export const PRIORIDADES: TaskPrioridade[] = ["baixa", "normal", "alta", "urgente"];

export const ROTULOS_DE_PRIORIDADE: Record<TaskPrioridade, string> = {
  baixa: "Baixa",
  normal: "Normal",
  alta: "Alta",
  urgente: "Urgente",
};

/** Ordem de peso, para ordenar listas por urgência. */
export const PESO_DA_PRIORIDADE: Record<TaskPrioridade, number> = {
  baixa: 0,
  normal: 1,
  alta: 2,
  urgente: 3,
};

/** Cor da barra no calendário e da faixa do card. Tokens, não literais. */
export const COR_DA_PRIORIDADE: Record<TaskPrioridade, string> = {
  baixa: "bg-muted-foreground/40",
  normal: "bg-info",
  alta: "bg-warning",
  urgente: "bg-destructive",
};

/**
 * Colunas do board da Gestão de Tasks — uma por status, na ordem em que a
 * demanda anda.
 */
export type ColunaDoBoard = { id: string; titulo: string; status: TaskStatus };

export const COLUNAS_POR_STATUS: ColunaDoBoard[] = [
  { id: "nao_iniciada", titulo: "Iniciar", status: "nao_iniciada" },
  { id: "em_andamento", titulo: "Em andamento", status: "em_andamento" },
  { id: "aguardando_informacoes", titulo: "Aguardando informações", status: "aguardando_informacoes" },
  { id: "em_aprovacao", titulo: "Aguardando aprovação", status: "em_aprovacao" },
  { id: "em_ajustes", titulo: "Em ajuste", status: "em_ajustes" },
  { id: "entregue", titulo: "Entregue", status: "entregue" },
  { id: "concluida", titulo: "Concluído", status: "concluida" },
];

/**
 * Status que contam como "em aberto": o trabalho ainda está com alguém.
 * É o que precisa ser transferido antes de desligar uma pessoa.
 */
export const STATUS_EM_ABERTO: TaskStatus[] = [
  "nao_iniciada",
  "em_andamento",
  "aguardando_informacoes",
  "entregue",
  "em_aprovacao",
  "em_ajustes",
];

/** O mesmo, do lado da subtarefa — e é por ela que a transferência passa. */
export const SUBTAREFAS_EM_ABERTO: SubtaskStatus[] = [
  "nao_iniciada",
  "em_andamento",
  "aguardando_informacoes",
  "enviada_aprovacao",
  "em_ajustes",
];

export function ehImagem(nome: string | null): boolean {
  if (!nome) return false;
  return /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(nome);
}

export type SituacaoDePrazo = "concluida" | "atrasada" | "hoje" | "semana" | "futura" | "sem-prazo";

export function situacaoDoPrazo(
  prazo: string | null,
  concluido: boolean,
  hoje: string,
  fimDaSemana: string,
  /**
   * O INÍCIO DA ETAPA (pedido do usuário, 11/12/2026): a etapa do dia 10 ao
   * dia 11 é trabalho dos DOIS dias, e não só do último. Com o início
   * informado, ela é "hoje" em todos os dias do intervalo.
   */
  inicio?: string | null,
): SituacaoDePrazo {
  if (concluido) return "concluida";
  if (!prazo) return "sem-prazo";
  if (prazo < hoje) return "atrasada";
  if (prazo === hoje) return "hoje";
  if (inicio && inicio <= hoje) return "hoje";
  if (prazo <= fimDaSemana) return "semana";
  return "futura";
}

/** Os três focos do cabeçalho. "Esta semana" inclui hoje e o que está atrasado. */
export type FocoDoDia = "atrasadas" | "hoje" | "semana";

export function combinaComFoco(situacao: SituacaoDePrazo, foco: FocoDoDia | null): boolean {
  if (!foco) return true;
  if (foco === "atrasadas") return situacao === "atrasada";
  if (foco === "hoje") return situacao === "hoje";
  return situacao === "atrasada" || situacao === "hoje" || situacao === "semana";
}

export const ROTULOS_DE_FOCO: Record<FocoDoDia, string> = {
  atrasadas: "Atrasadas",
  hoje: "Para hoje",
  semana: "Esta semana",
};

export const TINTA_DA_SITUACAO: Record<
  SituacaoDePrazo,
  { chip: string; barra: string; rotulo: string }
> = {
  atrasada: { chip: "bg-danger-soft", barra: "bg-danger", rotulo: "text-danger" },
  hoje: { chip: "bg-warning-soft", barra: "bg-warning", rotulo: "text-warning" },
  semana: { chip: "bg-accent", barra: "bg-accent-foreground", rotulo: "text-accent-foreground" },
  futura: { chip: "bg-accent", barra: "bg-accent-foreground", rotulo: "text-accent-foreground" },
  concluida: { chip: "bg-success-soft", barra: "bg-success", rotulo: "text-success" },
  "sem-prazo": { chip: "bg-neutral-soft", barra: "bg-neutral", rotulo: "text-neutral" },
};

export const LEGENDA_DO_CALENDARIO: { situacao: SituacaoDePrazo; rotulo: string }[] = [
  { situacao: "atrasada", rotulo: "Vencido" },
  { situacao: "hoje", rotulo: "Vence hoje" },
  { situacao: "futura", rotulo: "Em produção" },
  { situacao: "sem-prazo", rotulo: "A produzir" },
  { situacao: "concluida", rotulo: "Concluído" },
];

type ComPai = { id: string; parent_id: string | null; titulo?: string | null };

/**
 * O AJUSTE NÃO FAZ A ETAPA VIRAR AGRUPADORA (pedido do usuário, 0256): o
 * "Ajuste V2 · …" nasce dentro da fase que refaz, e a fase continua sendo
 * trabalho de quem a fez — aparece na lista dela, com tempo e prazo próprios.
 */
export function ehAjuste(sub: { titulo?: string | null }): boolean {
  return (sub.titulo ?? "").startsWith("Ajuste V");
}

export function agrupadoras(subtarefas: ComPai[]): Set<string> {
  const comFilha = new Set<string>();
  for (const sub of subtarefas) {
    if (sub.parent_id && !ehAjuste(sub)) comFilha.add(sub.parent_id);
  }
  return comFilha;
}

export function folhas<T extends ComPai>(subtarefas: T[]): T[] {
  const mae = agrupadoras(subtarefas);
  return subtarefas.filter((sub) => !mae.has(sub.id));
}

/** Uma etapa de primeiro nível com as sub-etapas dela, na ordem. */
export type EtapaComFilhas<T> = { etapa: T; filhas: T[] };

export function emArvore<T extends ComPai & { ordem: number }>(
  subtarefas: T[],
): EtapaComFilhas<T>[] {
  const existe = new Set(subtarefas.map((s) => s.id));
  const porOrdem = (a: T, b: T) => a.ordem - b.ordem;

  const raizes = subtarefas
    .filter((s) => !s.parent_id || !existe.has(s.parent_id))
    .sort(porOrdem);

  return raizes.map((etapa) => ({
    etapa,
    filhas: subtarefas.filter((s) => s.parent_id === etapa.id).sort(porOrdem),
  }));
}

export type TipoDeItemDeCalendario = "subtarefa" | "campanha";

export const ROTULO_DO_ITEM_DE_CALENDARIO: Record<
  TipoDeItemDeCalendario,
  string | null
> = {
  subtarefa: null,
  campanha: "Campanha",
};

export function quemMaisEstaNa<P extends { id: string }>(
  outrasSubtarefas: { responsavel: P | null }[],
): P[] {
  const porPessoa = new Map<string, P>();
  for (const sub of outrasSubtarefas) {
    if (!sub.responsavel) continue;
    if (!porPessoa.has(sub.responsavel.id)) porPessoa.set(sub.responsavel.id, sub.responsavel);
  }
  return [...porPessoa.values()];
}

export function fazASubtarefa(
  subtarefa: { responsavel_id: string | null; outrosResponsaveis: { id: string }[] },
  usuarioId: string,
): boolean {
  return (
    subtarefa.responsavel_id === usuarioId ||
    subtarefa.outrosResponsaveis.some((p) => p.id === usuarioId)
  );
}
