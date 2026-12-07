import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Eye } from "lucide-react";

import type { VisitaAoPortal } from "@/lib/dados/acessos";

export function VisitasAoPortal({ visitas }: { visitas: VisitaAoPortal[] }) {
  if (visitas.length === 0) return null;

  return (
    <section className="bg-surface-card space-y-3 rounded-xl border p-5">
      <div className="flex items-center gap-2">
        <Eye aria-hidden className="text-text-secondary size-4" />
        <h2 className="text-base font-semibold">Quem da agência abriu o portal</h2>
      </div>

      <ul className="divide-y text-sm">
        {visitas.map((visita) => (
          <li
            key={visita.id}
            className="flex flex-wrap items-baseline justify-between gap-x-3 py-2"
          >
            <span>{visita.quem}</span>
            {/* `date-fns` e NÃO `DateBadge`: esta data registra quando algo
                aconteceu, e não um prazo a vencer. O selo pintaria de vermelho
                toda visita da semana passada, como se fosse atraso. */}
            <span className="text-text-muted text-xs tabular-nums">
              {format(parseISO(visita.quando), "dd/MM/yyyy 'às' HH:mm", {
                locale: ptBR,
              })}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
