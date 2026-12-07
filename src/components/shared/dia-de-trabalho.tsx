import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

import {
  rotuloDoMotivo,
  type DiaDeDisponibilidade,
} from "@/lib/dominio/disponibilidade";
import { formatarMinutosCurto } from "@/lib/dominio/tempo";

export function DiaDeTrabalho({ dia }: { dia: DiaDeDisponibilidade }) {
  const motivo = rotuloDoMotivo(dia.indisponivelMotivo);
  const dataLegivel = format(parseISO(dia.data), "EEEE, d 'de' MMMM", {
    locale: ptBR,
  });

  return (
    <div className="bg-accent space-y-1.5 rounded-lg px-3 py-2">
      <p className="text-accent-strong text-xs font-semibold first-letter:uppercase">
        {dataLegivel}
        {dia.capacidadeMinutos > 0
          ? ` · ${formatarMinutosCurto(dia.cargaMinutos)} de ${formatarMinutosCurto(dia.capacidadeMinutos)}`
          : ""}
        {motivo && dia.capacidadeMinutos === 0 ? ` · ${motivo}` : ""}
        {dia.ocupacaoPct !== null && dia.capacidadeMinutos > 0
          ? ` · ${dia.ocupacaoPct}%`
          : ""}
      </p>

      {dia.itens.length > 0 ? (
        <ul className="space-y-0.5">
          {dia.itens.map((item) => (
            <li key={item.id} className="flex items-baseline gap-2 text-[11px]">
              <span className="min-w-[38px] font-semibold tabular-nums">
                {formatarMinutosCurto(item.minutos)}
              </span>
              <span className="min-w-0 grow truncate">{item.titulo}</span>
              {item.cliente ? (
                <span className="text-muted-foreground shrink-0 text-[10px]">
                  {item.cliente}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : dia.capacidadeMinutos > 0 ? (
        <p className="text-muted-foreground text-[11px]">
          Nenhuma etapa neste dia.
        </p>
      ) : null}

      {/* A FUNÇÃO DEVOLVE ATÉ CINCO, e o resto é contagem. Sem esta linha, um
          dia com oito etapas pareceria ter cinco — e a decisão de prazo seria
          tomada sobre um número incompleto. */}
      {dia.etapas > dia.itens.length ? (
        <p className="text-muted-foreground text-[10px]">
          e mais {dia.etapas - dia.itens.length}{" "}
          {dia.etapas - dia.itens.length === 1 ? "etapa" : "etapas"}
        </p>
      ) : null}
    </div>
  );
}
