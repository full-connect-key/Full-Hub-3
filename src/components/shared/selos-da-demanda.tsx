import { EyeOff, History } from "lucide-react";

import { Badge } from "@/components/ui/badge";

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
