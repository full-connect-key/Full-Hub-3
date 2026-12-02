import { cn } from "@/lib/utils";

export function LinhaDeTrabalho({
  status,
  nome,
  prioridade,
  vencimento,
  antes,
  extras,
  className,
  ...resto
}: {
  /** Primeiro. Nulo quando quem o diz é o cabeçalho do grupo ou a coluna. */
  status?: React.ReactNode;
  /** Segundo, e é ele que cede largura: os outros são `shrink-0`. */
  nome: React.ReactNode;
  prioridade?: React.ReactNode;
  vencimento?: React.ReactNode;
  /** Antes do status: a alça de arrastar, o recuo da sub-etapa. */
  antes?: React.ReactNode;
  extras?: React.ReactNode;
  className?: string;
} & Omit<React.ComponentProps<"div">, "children">) {
  return (
    <div
      className={cn("flex flex-wrap items-center gap-2", className)}
      {...resto}
    >
      {antes}
      {status ? (
        <div className="flex shrink-0 items-center">{status}</div>
      ) : null}

      <div className="min-w-[10rem] flex-1">{nome}</div>

      {prioridade || vencimento || extras ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {prioridade}
          {vencimento}
          {extras}
        </div>
      ) : null}
    </div>
  );
}
