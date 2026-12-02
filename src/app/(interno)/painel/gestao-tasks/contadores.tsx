"use client";

import { ListFilter } from "lucide-react";

import { cn } from "@/lib/utils";

import { useFiltros } from "./filtros";

export function ContadoresDeDemandas({
  abertas,
  atrasadas,
  concluidasNoMes,
}: {
  abertas: number;
  atrasadas: number;
  concluidasNoMes: number;
}) {
  const { filtros, definir } = useFiltros();

  return (
    <p className="text-text-secondary text-sm font-semibold">
      <span className="tabular-nums">{abertas}</span>{" "}
      {abertas === 1 ? "aberta" : "abertas"}
      {" · "}
      {atrasadas > 0 ? (
        <button
          type="button"
          aria-pressed={filtros.atrasadas}
          onClick={() => definir({ atrasadas: !filtros.atrasadas })}
          className={cn(
            "inline-flex items-center gap-1 rounded-sm hover:underline",
            "focus-visible:ring-ring/50 focus-visible:ring-2 focus-visible:outline-none",
            filtros.atrasadas ? "text-danger" : "text-accent-strong",
          )}
        >
          <ListFilter aria-hidden className="size-3.5 shrink-0" />
          <span className="tabular-nums">{atrasadas}</span>{" "}
          {atrasadas === 1 ? "atrasada" : "atrasadas"}
          {filtros.atrasadas ? " · filtrando" : " · ver quais"}
        </button>
      ) : (
        <span>0 atrasadas</span>
      )}
      {" · "}
      <span className="tabular-nums">{concluidasNoMes}</span>{" "}
      {concluidasNoMes === 1 ? "concluída no mês" : "concluídas no mês"}
    </p>
  );
}
