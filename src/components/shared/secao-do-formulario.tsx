import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function SecaoDoFormulario({
  numero,
  titulo,
  acao,
  children,
  className,
}: {
  numero: number;
  titulo: string;
  /** Botão do canto direito do cabeçalho, quando a seção tem um. */
  acao?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-text-primary flex items-center gap-2 text-sm font-semibold">
            <span
              aria-hidden
              className="bg-blue-soft text-accent-strong flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums"
            >
              {numero}
            </span>
            {titulo}
          </h3>
        </div>
        {acao ? <div className="shrink-0">{acao}</div> : null}
      </div>

      {children}
    </section>
  );
}
