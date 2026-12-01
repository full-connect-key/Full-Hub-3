import { EyeOff, History } from "lucide-react";

import { Badge } from "@/components/ui/badge";

/**
 * OS SELOS DA DEMANDA NO PAINEL (0194).
 *
 * "Migrada do ClickUp" — pedido do usuário, e é a ÚNICA exceção à regra de
 * não citar ferramenta externa na interface (registrada em `check-cores.mjs`
 * e em `docs/decisoes.md`). Mora neste arquivo para a exceção caber num lugar
 * só; o cliente nunca a vê (o portal não usa este componente).
 *
 * "Interna" — a demanda não vai ao cliente nem aparece no portal.
 */
export function SelosDaDemanda({
  migrada,
  interna,
}: {
  migrada?: boolean;
  interna?: boolean;
}) {
  if (!migrada && !interna) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {interna ? (
        <Badge
          variant="secondary"
          title="Não vai ao cliente nem aparece no portal"
        >
          <EyeOff aria-hidden />
          Interna
        </Badge>
      ) : null}
      {migrada ? (
        <Badge variant="outline" title="Trazida do histórico da agência">
          <History aria-hidden />
          Migrada do ClickUp
        </Badge>
      ) : null}
    </span>
  );
}
