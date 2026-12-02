import { cn } from "@/lib/utils";
import {
  ROTULOS_PARA_A_EQUIPE,
  ROTULOS_PARA_O_CLIENTE,
  TOM_DA_SOLICITACAO,
} from "@/lib/dominio/solicitacoes";
import type { SolicitacaoStatus } from "@/lib/supabase/database.types";

const CLASSE = {
  neutro: "bg-neutral-soft text-neutral",
  aviso: "bg-warning-soft text-warning",
  ok: "bg-success-soft text-success",
  erro: "bg-danger-soft text-danger",
} as const;

export function SeloDaSolicitacao({
  status,
  lado,
  className,
}: {
  status: SolicitacaoStatus;
  lado: "equipe" | "cliente";
  className?: string;
}) {
  const rotulo =
    lado === "equipe" ? ROTULOS_PARA_A_EQUIPE[status] : ROTULOS_PARA_O_CLIENTE[status];

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium",
        CLASSE[TOM_DA_SOLICITACAO[status]],
        className,
      )}
    >
      {rotulo}
    </span>
  );
}
