import { Check, MessageSquareWarning, X, type LucideIcon } from "lucide-react";

import type { StatusRodada } from "@/lib/supabase/database.types";

export type Decisao = "aprovar" | "ajustar" | "recusar";

export const DECISOES: Record<
  Decisao,
  {
    rotulo: string;
    Icone: LucideIcon;
    /** O variant do `Button`, onde a cor está medida pelo `check:cores`. */
    variant: "aprovar" | "ajustar" | "recusar";
    /** A cor como TEXTO, para onde a decisão não cabe como botão cheio. */
    classeDeTexto: string;
  }
> = {
  aprovar: {
    rotulo: "Aprovar",
    Icone: Check,
    variant: "aprovar",
    classeDeTexto: "text-success",
  },
  ajustar: {
    rotulo: "Solicitar ajustes",
    Icone: MessageSquareWarning,
    variant: "ajustar",
    classeDeTexto: "text-warning",
  },
  recusar: {
    rotulo: "Recusar",
    Icone: X,
    variant: "recusar",
    classeDeTexto: "text-danger",
  },
};

export const DECISAO_DA_ACAO: Partial<Record<string, Decisao>> = {
  aprovar: "aprovar",
  solicitar_ajustes: "ajustar",
};

export const DESFECHO_DA_RODADA: Record<
  StatusRodada,
  { rotulo: string; classeDeTexto: string }
> = {
  pendente: { rotulo: "Pendente", classeDeTexto: "text-info" },
  aprovada: {
    rotulo: "Aprovada",
    classeDeTexto: DECISOES.aprovar.classeDeTexto,
  },
  ajustes_solicitados: {
    rotulo: "Ajustes solicitados",
    classeDeTexto: DECISOES.ajustar.classeDeTexto,
  },
  rejeitada: {
    rotulo: "Recusada",
    classeDeTexto: DECISOES.recusar.classeDeTexto,
  },
};
