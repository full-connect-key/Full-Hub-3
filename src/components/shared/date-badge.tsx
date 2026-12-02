import { differenceInCalendarDays, format, isValid, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarClock } from "lucide-react";

import { cn } from "@/lib/utils";

export type ToneDeData = "vencida" | "proxima" | "neutra";

function paraData(valor: string | Date): Date | null {
  const data = typeof valor === "string" ? parseISO(valor) : valor;
  return isValid(data) ? data : null;
}

/** Exportada para as telas ordenarem ou filtrarem pelo mesmo critério visual. */
export function toneDaData(valor: string | Date, referencia = new Date()): ToneDeData {
  const data = paraData(valor);
  if (!data) return "neutra";
  const dias = differenceInCalendarDays(data, referencia);
  if (dias < 0) return "vencida";
  if (dias <= 1) return "proxima";
  return "neutra";
}

const TONS: Record<ToneDeData, string> = {
  vencida: "bg-danger-soft text-danger border-transparent",
  proxima: "bg-warning-soft text-warning border-transparent",
  neutra: "bg-transparent text-muted-foreground border-border",
};

function textoRelativo(dias: number): string {
  if (dias === 0) return "hoje";
  if (dias === 1) return "amanhã";
  if (dias === -1) return "ontem";
  if (dias < 0) return `há ${Math.abs(dias)} dias`;
  return `em ${dias} dias`;
}

export function DateBadge({
  date,
  showIcon = false,
  className,
}: {
  date: string | Date;
  showIcon?: boolean;
  className?: string;
}) {
  const data = paraData(date);

  if (!data) {
    return <span className="text-muted-foreground text-sm">—</span>;
  }

  const dias = differenceInCalendarDays(data, new Date());
  const tone = toneDaData(data);
  const completa = format(data, "d 'de' MMMM 'de' yyyy", { locale: ptBR });

  return (
    <span
      title={`${completa} (${textoRelativo(dias)})`}
      className={cn(
        "inline-flex w-fit flex-wrap items-center gap-x-1.5 rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums",
        TONS[tone],
        className,
      )}
    >
      {showIcon ? <CalendarClock aria-hidden className="size-3 shrink-0" /> : null}
      <span className="whitespace-nowrap">
        {format(data, "dd/MM/yy", { locale: ptBR })}
      </span>
      {tone !== "neutra" ? (
        <span className="font-normal whitespace-nowrap">
          · {textoRelativo(dias)}
        </span>
      ) : null}
    </span>
  );
}
