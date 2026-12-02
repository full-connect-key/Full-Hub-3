import { ROTULO_DA_PLATAFORMA } from "@/lib/dominio/posts";
import { IconeDaRede } from "@/components/shared/icone-da-rede";
import type { PlataformaSocial } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

export function SeloDaRede({
  plataforma,
  className,
}: {
  plataforma: PlataformaSocial;
  className?: string;
}) {
  const nome = ROTULO_DA_PLATAFORMA[plataforma];

  return (
    <span
      title={nome}
      className={cn(
        "bg-neutral-soft text-neutral inline-flex h-5 min-w-6 items-center justify-center rounded px-1 text-[0.65rem] font-semibold tracking-wide",
        className,
      )}
    >
      <IconeDaRede plataforma={plataforma} />
    </span>
  );
}

export function SelosDasRedes({
  plataformas,
  className,
  classeDoSelo,
}: {
  plataformas: PlataformaSocial[];
  className?: string;
  /** Repassada a CADA selo — é o tamanho que a célula do calendário aperta. */
  classeDoSelo?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)}>
      {plataformas.map((p) => (
        <SeloDaRede key={p} plataforma={p} className={classeDoSelo} />
      ))}
    </span>
  );
}
