import Link from "next/link";

import { cn } from "@/lib/utils";

const TONS = {
  neutro: "",
  atencao: "bg-warning-soft",
  alerta: "bg-danger-soft",
  bom: "bg-success-soft",
} as const;

const COR_DO_VALOR = {
  neutro: "text-text-primary",
  atencao: "text-warning",
  alerta: "text-danger",
  bom: "text-success",
} as const;

const COR_DO_ROTULO = {
  neutro: "text-text-muted",
  atencao: "text-text-secondary",
  alerta: "text-text-secondary",
  bom: "text-text-secondary",
} as const;

export function CartaoDeNumero({
  rotulo,
  valor,
  apoio,
  tom = "neutro",
  href,
}: {
  rotulo: string;
  valor: string | number;
  apoio?: string;
  tom?: keyof typeof TONS;
  href?: string;
}) {
  const conteudo = (
    <>
      <p className={cn("text-xs", COR_DO_ROTULO[tom])}>{rotulo}</p>
      <p className={cn("mt-1 text-2xl font-semibold tabular-nums", COR_DO_VALOR[tom])}>{valor}</p>
      {apoio ? <p className={cn("mt-1 text-xs", COR_DO_ROTULO[tom])}>{apoio}</p> : null}
    </>
  );

  const classes = cn("rounded-card block border p-4", TONS[tom] || "bg-surface-card");

  if (!href) return <div className={classes}>{conteudo}</div>;

  return (
    <Link
      href={href}
      className={cn(classes, "hover:border-blue-muted focus-visible:ring-ring/50 transition-colors focus-visible:ring-2 focus-visible:outline-none")}
    >
      {conteudo}
    </Link>
  );
}
