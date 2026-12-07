import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  titleSecundario,
  subtitulo,
  actions,
  className,
}: {
  title: string;
  /** A segunda metade do título, em tom mais fraco. Entra no mesmo `<h1>`. */
  titleSecundario?: string;
  /** A linha embaixo: data, contagem, o que situa a página. */
  subtitulo?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-start justify-between gap-4",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="text-[clamp(24px,3.4vw,34px)] leading-[1.1] font-bold tracking-[-0.045em] text-balance">
          {title}
          {titleSecundario ? (
            <span className="text-text-muted"> {titleSecundario}</span>
          ) : null}
        </h1>
        {subtitulo ? (
          <p className="text-text-secondary mt-1.5 text-sm font-semibold">
            {subtitulo}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}
