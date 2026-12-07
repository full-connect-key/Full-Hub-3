"use client";

import {
  abreDetalhe,
  corDoEvento,
  ehFaixa,
  ocupaODia,
  rotuloDoEvento,
  type ItemDoCalendario,
} from "@/lib/dominio/calendario";
import { cn } from "@/lib/utils";

import { MarcaDoAniversario } from "./marca-do-aniversario";
import { ehDoMes, ehFimDeSemana, semanasDoMes } from "./periodo";
import { hojeNaAgencia } from "@/lib/dominio/datas";

const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

/** Quantos itens cabem na célula antes do "+ N mais". */
const NO_DIA = 3;

function segundaLinha(item: ItemDoCalendario): string | null {
  return item.cliente;
}

export function VisaoDeMes({
  mes,
  itens,
  aoAbrir,
  aoSelecionar,
}: {
  mes: string;
  itens: ItemDoCalendario[];
  aoAbrir: (item: ItemDoCalendario) => void;
  /** Selecionar um intervalo abre o formulário de evento já com as datas. */
  aoSelecionar?: (periodo: { de: string; ate: string }) => void;
}) {
  const semanas = semanasDoMes(mes);
  const hoje = hojeNaAgencia();

  const faixas = itens.filter(ehFaixa);
  const pontuais = itens.filter((i) => !ehFaixa(i));

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[42rem]">
        <div className="text-text-muted grid grid-cols-7 gap-px pb-1 text-xs font-medium">
          {DIAS.map((d) => (
            <div key={d} className="px-2 capitalize">
              {d}
            </div>
          ))}
        </div>

        <div className="bg-border grid gap-px overflow-hidden rounded-lg border">
          {semanas.map((semana) => {
            const daSemana = faixas.filter((f) =>
              semana.some((dia) => ocupaODia(f, dia)),
            );

            return (
              <div key={semana[0]} className="bg-border grid gap-px">
                {/* AS FAIXAS DA SEMANA */}
                {daSemana.length > 0 ? (
                  <div className="bg-surface-card space-y-1 p-1">
                    {daSemana.map((faixa) => {
                      const de = faixa.dataInicio;
                      const ate = faixa.dataFim;
                      const inicio = semana.findIndex((d) => d >= de);
                      const fim = semana.findLastIndex((d) => d <= ate);
                      if (inicio === -1 || fim === -1 || fim < inicio) return null;

                      return (
                        <div key={faixa.id} className="grid grid-cols-7 gap-px">
                          <button
                            type="button"
                            onClick={() => aoAbrir(faixa)}
                            title={`${rotuloDoEvento(faixa)}: ${faixa.titulo}`}
                            style={{ gridColumnStart: inicio + 1, gridColumnEnd: fim + 2 }}
                            className={cn(
                              "truncate rounded px-2 py-1 text-left text-xs font-semibold",
                              corDoEvento(faixa),
                            )}
                          >
                            {faixa.titulo}
                            {segundaLinha(faixa) ? ` · ${segundaLinha(faixa)}` : ""}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                <div className="bg-border grid grid-cols-7 gap-px">
                  {semana.map((dia) => {
                    const doDia = pontuais.filter((i) => ocupaODia(i, dia));

                    return (
                      <div
                        key={dia}
                        className={cn(
                          "min-h-32 p-1 text-xs",
                          !ehDoMes(dia, mes)
                            ? "bg-muted border-border border-dashed"
                            : ehFimDeSemana(dia)
                              ? "bg-muted"
                              : "bg-surface-card",
                        )}
                        onDoubleClick={() => aoSelecionar?.({ de: dia, ate: dia })}
                      >
                        <div className="flex items-center px-1">
                          <span
                            className={cn(
                              "tabular-nums",
                              dia === hoje
                                ? "bg-brand-blue text-text-primary rounded-full px-1.5 font-semibold"
                                : ehDoMes(dia, mes)
                                  ? "text-text-secondary"
                                  : "text-neutral",
                            )}
                          >
                            {Number(dia.slice(8, 10))}
                          </span>

                        </div>

                        <ul className="mt-1 space-y-1">
                          {doDia.slice(0, NO_DIA).map((item) => {
                            const abaixo = segundaLinha(item);

                            const dentro = (
                              <>
                                <span className="flex min-w-0 items-center gap-1">
                                  <MarcaDoAniversario item={item} />
                                  <span className="min-w-0 truncate font-semibold">
                                    {item.titulo}
                                  </span>
                                </span>
                                {abaixo ? (
                                  <span className="block truncate text-[0.6875rem]">
                                    {abaixo}
                                  </span>
                                ) : null}
                              </>
                            );
                            const aparencia = cn(
                              "block w-full rounded px-1.5 py-1 text-left leading-tight",
                              corDoEvento(item),
                            );

                            return (
                              <li key={item.id}>
                                {abreDetalhe(item) ? (
                                  <button
                                    type="button"
                                    onClick={() => aoAbrir(item)}
                                    title={`${rotuloDoEvento(item)}: ${item.titulo}${item.cliente ? ` — ${item.cliente}` : ""}`}
                                    className={aparencia}
                                  >
                                    {dentro}
                                  </button>
                                ) : (
                                  <div
                                    title={`${rotuloDoEvento(item)}: ${item.titulo}`}
                                    className={aparencia}
                                  >
                                    {dentro}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                          {doDia.length > NO_DIA ? (
                            <li className="text-text-muted px-1.5">
                              + {doDia.length - NO_DIA} mais
                            </li>
                          ) : null}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="text-text-muted mt-2 text-xs">
        Clique duas vezes num dia para abrir um evento.
      </p>
    </div>
  );
}
