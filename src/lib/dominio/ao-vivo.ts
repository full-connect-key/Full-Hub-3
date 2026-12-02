export const CANAL_DA_EQUIPE = "equipe";

/** Só para o log dizer de onde veio o aviso. A tela não lê isto. */
export type MotivoDoAviso =
  | "task"
  | "etapa"
  | "comentario"
  | "aprovacao"
  | "post"
  | "campanha"
  // 0143: o Financeiro pediu as notas do mês. É o único motivo desta lista que
  // não nasce de alguém mexer num trabalho — ele é uma COBRANÇA, e o aviso
  // existe para o pop-up chegar à tela de quem está noutra aba sem recarregar.
  | "nota-fiscal";
