import { cn } from "@/lib/utils";

export function SimboloDaMarca({
  sobreEscuro = false,
  className,
}: {
  sobreEscuro?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 1080 1080"
      aria-hidden
      data-marca={sobreEscuro ? "azul" : undefined}
      className={cn("shrink-0", className)}
    >
      <circle cx="540" cy="540" r="540" className="fill-marca-disco" />
      <circle cx="544.5" cy="320.4" r="88.6" className="fill-marca-ponto" />
      <path
        d="M539 518.3 L731.8 860.5 L346.2 860.5 Z"
        fill="none"
        strokeWidth="19"
        strokeLinejoin="miter"
        className="stroke-marca-traco"
      />
    </svg>
  );
}

export function IconeDoFullHub({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 632 632" aria-hidden className={cn("shrink-0", className)}>
      <rect width="632" height="632" rx="95.6" className="fill-marca-hub" />
      <circle cx="316" cy="180" r="48" className="fill-marca-hub-ponto" />
      <path
        fillRule="evenodd"
        className="fill-marca-hub-traco"
        d="M315.5 257.4 L443.6 500 L187.4 500 Z M315.5 294.4 L413.5 481 L217.5 481 Z"
      />
    </svg>
  );
}

export function MarcaDoFullHub({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 538 363"
      role="img"
      aria-label="Full Hub"
      className={cn("shrink-0", className)}
    >
      <path
        fillRule="evenodd"
        className="fill-marca-hub"
        d="M23 110v-33h-23v-24h23v-16h1v-6h1v-4h1v-2h1v-3l2 -1v-2h1v-2h1v-1h1v-1l2 -1v-2h1v-1h2v-1h1v-1h1l1 -2h2v-1h2v-1h2v-1h2v-1h3v-1h3v-1h5v-1h17v1h5v1h4v1h2v26h-2v-1h-3v-1h-3v-1h-5v-1h-9v1h-3v1h-2v1h-2v1h-1v1h-1v1h-1v1h-1v1l-2 1v2h-1v4h-1v13h31v1h1v23h-32v157h-1v15h2v-2l2 -1v-2h1v-1h1v-1h1v-1h1v-1h1l1 -2h2l1 -2h2l1 -2h2v-1h2v-1h2v-1h3v-1h3v-1h4v-1h20v1h4v1h4v1h2v1h3l1 2h2v1h2v1h1l1 2h2v1h1v1h1v1l2 1v2h1v1l2 1v2h1v2h1v2h1v2h1v3h1v3h1v4h1v6h1v89h-27v-85h-1v-4h-1v-2h-1v-2h-1v-2h-1v-1l-2 -1v-2h-1v-1h-2v-1h-1l-1 -2h-2v-1h-2v-1h-3v-1h-17v1h-3v1h-2v1h-2l-1 2h-2v1h-1v1h-1v1h-1v1h-1v1l-2 1v2h-1v1l-2 1v2h-1v2h-1v2h-1v3h-1v3h-1v5h-1v74h-27zM464 229v-2h-1v-5h-1v-2h1v-5h1v-2h1v-2h1v-2h1v-1h1v-1h1v-1h1l1 -2h2v-1h2v-1h4v-1h8v1h3v1h2v1h2v1h1v1h1v1h1v1h1v1l2 1v2h1v2h1v5h1v5h-1v4h-1v2h-1v2l-2 1v2h-1l-1 2h-2l-1 2h-2v1h-3v1h-11v-1h-3v-1h-2v-1h-1l-1 -2h-2v-2h-1v-1l-2 -1v-2z"
      />
      <path
        fillRule="evenodd"
        className="fill-text-primary"
        d="M247 27v-25h27v178h-27zM343 263v1h-1v1l-2 1v2h-1v1l-2 1v2h-1v2h-1v2h-1v2h-1v4h-1v4h-1v18h1v5h1v3h1v2h1v3l2 1v2h1v2h1v1l2 1v2h1v1h1l1 2h2v1h1l1 2h2l1 2h2v1h3v1h2v1h4v1h14v-1h4v-1h3v-1h2v-1h2v-1h2l1 -2h2v-1h1v-1h1v-1h1v-1h1v-1h1v-1l2 -1v-2l2 -1v-2h1v-2h1v-2h1v-2h1v-3h1v-4h1v-21h-1v-4h-1v-3h-1v-3h-1v-2l-2 -1v-2h-1v-2h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1l-1 -2h-2l-1 -2h-2v-1h-2v-1h-3v-1h-3v-1h-7v-1h-4v1h-7v1h-3v1h-2v1h-2v1h-2v1h-2l-1 2h-2v1h-1zM332 104v136h-1v9h2v-2h1v-1l2 -1v-2h1v-1h1l1 -2h2v-1h1v-1h1l1 -2h2l1 -2h2v-1h2v-1h3v-1h2v-1h3v-1h5v-1h19v1h5v1h4v1h2v1h3v1h2v1h2v1h2v1h1v1h2l1 2h2v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1l2 1v2h1v1l2 1v2h1v2l2 1v2h1v2h1v2h1v3h1v3h1v3h1v4h1v6h1v22h-1v6h-1v4h-1v4h-1v3h-1v2h-1v2h-1v2h-1v2h-1v2h-1v2h-1v1h-1v2h-1v1l-2 1v2h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1l-1 2h-2v1h-1l-1 2h-2l-1 2h-2v1h-2v1h-2v1h-2v1h-3v1h-3v1h-4v1h-6v1h-14v-1h-5v-1h-4v-1h-3v-1h-2v-1h-2v-1h-2v-1h-2l-1 -2h-2v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1l-2 -1v-2h-2v17h-26v-357h27zM281 324v35h-25v-17h-2v1l-2 1v2h-1v1h-1v1h-1v1h-1v1h-1l-1 2h-2v1h-1l-1 2h-2v1h-2l-1 2h-3v1h-2v1h-3v1h-3v1h-5v1h-14v-1h-6v-1h-4v-1h-3v-1h-2v-1h-2v-1h-2v-1h-2l-1 -2h-2v-1h-1v-1h-1v-1l-2 -1v-2h-1v-1l-2 -1v-2l-2 -1v-2h-1v-2h-1v-2h-1v-3h-1v-3h-1v-4h-1v-6h-1v-89h27v83h1v5h1v3h1v2h1v2h1v1l2 1v2h1v1h2v1h1l1 2h2v1h3v1h3v1h14v-1h4v-1h2v-1h2v-1h2v-1h1v-1h1l1 -2h2v-1l2 -1v-2h1v-1l2 -1v-2h1v-2h1v-2h1v-3h1v-3h1v-4h1v-76h27zM203 53h13v128h-25v-18h-1v1h-1v1l-2 1v2h-1v1h-1v1h-1v1h-1l-1 2h-2v1h-1l-1 2h-2l-1 2h-2v1h-2v1h-2v1h-3v1h-3v1h-4v1h-21v-1h-4v-1h-4v-1h-2v-1h-2v-1h-2v-1h-2v-1h-1v-1h-2v-1h-1v-1h-1v-1h-1v-1h-1v-1l-2 -1v-2h-1v-1l-2 -1v-2h-1v-2h-1v-2h-1v-2h-1v-3h-1v-3h-1v-5h-1v-7h-1v-87h27v82h1v6h1v3h1v2h1v2l2 1v2h1v1h1v1h1l1 2h2l1 2h3v1h2v1h5v1h8v-1h5v-1h3v-1h2v-1h2v-1h2v-1h1v-1h1v-1h1v-1h1v-1h1v-1h1v-1l2 -1v-2l2 -1v-2h1v-2h1v-2h1v-3h1v-4h1v-77h1v-1zM530 358h-102v-2h1v-2h1v-2h1v-2l2 -1v-2h1v-2h1v-2h1v-2h1v-2h1v-2h1v-2l2 -1v-2h1v-2h1v-2h1v-2h1v-2h1v-2h1v-2l2 -1v-2h1v-2h1v-2h1v-2h1v-2h1v-2h1v-2h1v-2l2 -1v-2h1v-2h1v-2h1v-2h1v-2h1v-2h1v-2l2 -1v-2h1v-2h1v-2h1v-2h1v-2h1v-2h1v-2l2 -1v-2h1v-2h1v-2h1v-2h1v-2h1v-2h1v-2l2 -1v-2l2 1v2h1v2h1v2h1v2l2 1v2h1v2h1v2h1v2h1v2h1v2h1v2l2 1v2h1v2h1v2h1v2h1v2h1v2h1v2l2 1v2h1v2h1v2h1v2h1v2h1v2h1v2h1v2l2 1v2h1v2h1v2h1v2h1v2h1v2h1v2l2 1v2h1v2h1v2h1v2h1v2h1v2h1v2l2 1v2h1v2h1v2h1v2h1v2h1v2h1v2h1v2zM455 323v1h-1v2h-1v2h-1v2h-1v2h-1v2h-1v2l-2 1v2h-1v2h-1v2h-1v2h-1v2h-1v2h-1v1h83v-2l-2 -1v-2h-1v-2h-1v-2h-1v-2h-1v-2h-1v-2h-1v-2l-2 -1v-2h-1v-2h-1v-2h-1v-2h-1v-2h-1v-2h-1v-2l-2 -1v-2h-1v-2h-1v-2h-1v-2h-1v-2h-1v-2h-1v-2l-2 -1v-2h-1v-2h-1v-2h-1v-2h-1v-2h-1v-2h-1v-2l-2 -1v-2h-1v-2h-1v-2h-1v-2h-1v-2h-1v-2h-1v-2h-1v-1h-1v2l-2 1v2h-1v2h-1v2h-1v2h-1v2h-1v2h-1v2l-2 1v2h-1v2h-1v2h-1v2h-1v2h-1v2h-1v2l-2 1v2h-1v2h-1v2h-1v2h-1v2h-1v2h-1v2h-1v2z"
      />
    </svg>
  );
}

export function Logo({
  tamanho = "md",
  assinatura = "texto",
  className,
}: {
  tamanho?: "sm" | "md" | "lg";
  /** `nenhuma` é para onde o nome da agência já está escrito logo abaixo. */
  assinatura?: "texto" | "nenhuma";
  className?: string;
}) {
  const medidas = {
    sm: { marca: "h-8", assinatura: "text-[9px]" },
    md: { marca: "h-10", assinatura: "text-[10px]" },
    lg: { marca: "h-14", assinatura: "text-[11px]" },
  }[tamanho];

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <MarcaDoFullHub className={cn("w-auto", medidas.marca)} />

      {assinatura === "texto" ? (
        <span
          className={cn(
            "text-text-muted font-medium tracking-widest uppercase",
            medidas.assinatura,
          )}
        >
          Full Connect Key
        </span>
      ) : null}
    </div>
  );
}
