import { CalendarCheck2 } from "lucide-react";

export function SeloDeProgramado() {
  return (
    <span className="bg-success-soft text-success inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold">
      <CalendarCheck2 aria-hidden className="size-3" />
      Programado
    </span>
  );
}
