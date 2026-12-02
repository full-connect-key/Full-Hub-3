"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

export type MesDoSaldo = { rotulo: string; valor: number };

export function GraficoDeSaldo({
  meses,
  formatarValor,
  className,
}: {
  meses: MesDoSaldo[];
  formatarValor: (valor: number) => string;
  className?: string;
}) {
  const id = useId();

  if (meses.length === 0) {
    return (
      <p className="text-text-muted rounded-card border border-dashed p-8 text-center text-sm">
        Sem lançamentos ainda.
      </p>
    );
  }

  const maximo = Math.max(1, ...meses.map((m) => Math.abs(m.valor)));

  return (
    <div className={cn("space-y-2", className)}>
      <div
        className="flex h-40 items-stretch gap-2"
        role="img"
        aria-labelledby={`${id}-titulo`}
      >
        <span id={`${id}-titulo`} className="sr-only">
          Saldo dos últimos {meses.length} meses.{" "}
          {meses.map((m) => `${m.rotulo}: ${formatarValor(m.valor)}`).join(". ")}
        </span>

        {meses.map((mes) => {
          const proporcao = Math.abs(mes.valor) / maximo;
          const positivo = mes.valor >= 0;
          return (
            <div key={mes.rotulo} className="flex min-w-0 flex-1 flex-col">
              {/* Metade de cima e metade de baixo, com a linha do zero entre
                  elas. A coluna cresce a partir da linha, nunca da borda. */}
              <div className="flex flex-1 flex-col justify-end">
                {positivo ? (
                  <span
                    title={`${mes.rotulo}: ${formatarValor(mes.valor)}`}
                    className="bg-serie-1 mx-auto w-full max-w-6 rounded-t"
                    style={{ height: `${Math.max(proporcao * 100, 2)}%` }}
                  />
                ) : null}
              </div>

              <span aria-hidden className="bg-input h-px w-full" />

              <div className="flex flex-1 flex-col justify-start">
                {!positivo ? (
                  <span
                    title={`${mes.rotulo}: ${formatarValor(mes.valor)}`}
                    className="bg-serie-neg mx-auto w-full max-w-6 rounded-b"
                    style={{ height: `${Math.max(proporcao * 100, 2)}%` }}
                  />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex gap-2">
        {meses.map((mes) => (
          <div key={mes.rotulo} className="min-w-0 flex-1 text-center">
            <p className="text-text-muted truncate text-[11px]">{mes.rotulo}</p>
            {/* O valor fica só no último mês: número em cima de cada coluna
                vira ruído, e a informação continua no title e no rótulo
                acessível. */}
            <p
              className={cn(
                "truncate text-[11px] tabular-nums",
                mes === meses[meses.length - 1]
                  ? "text-text-primary font-medium"
                  : "text-transparent",
              )}
            >
              {formatarValor(mes.valor)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
