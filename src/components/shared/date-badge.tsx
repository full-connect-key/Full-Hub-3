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

/** "hoje", "amanhã", o dia da semana nos próximos seis dias, ou a data. */
function nomeDoDia(data: Date, referencia: Date): string {
  const dias = differenceInCalendarDays(data, referencia);
  if (dias === 0) return "hoje";
  if (dias === 1) return "amanhã";
  if (dias > 1 && dias <= 6)
    return format(data, "EEEE", { locale: ptBR }).replace("-feira", "");
  return format(data, "dd/MM", { locale: ptBR });
}

/**
 * O INTERVALO DA ETAPA EM PALAVRAS (pedido do usuário, 11/12/2026): a etapa
 * de dois dias é "hoje e amanhã"; a de mais dias, "de hoje até quarta". O
 * começo que já passou vale como hoje: é de hoje em diante que há trabalho.
 * `null` quando não há intervalo a dizer (sem início, um dia só, ou vencida).
 */
export function textoDoIntervalo(
  inicio: string | Date | null | undefined,
  prazo: string | Date,
  referencia = new Date(),
): string | null {
  const fim = paraData(prazo);
  const comeco = inicio ? paraData(inicio) : null;
  if (!fim || !comeco) return null;
  if (differenceInCalendarDays(fim, referencia) < 0) return null;
  const de =
    differenceInCalendarDays(comeco, referencia) < 0 ? referencia : comeco;
  const duracao = differenceInCalendarDays(fim, de);
  if (duracao <= 0) return null;
  const a = nomeDoDia(de, referencia);
  const b = nomeDoDia(fim, referencia);
  return duracao === 1 ? `${a} e ${b}` : `de ${a} até ${b}`;
}

export function DateBadge({
  date,
  inicio,
  showIcon = false,
  className,
}: {
  date: string | Date;
  /** O início da etapa: com ele, o selo diz o intervalo em palavras. */
  inicio?: string | Date | null;
  showIcon?: boolean;
  className?: string;
}) {
  const data = paraData(date);

  if (!data) {
    return <span className="text-muted-foreground text-sm">—</span>;
  }

  const dias = differenceInCalendarDays(data, new Date());
  const completa = format(data, "d 'de' MMMM 'de' yyyy", { locale: ptBR });

  const intervalo = textoDoIntervalo(inicio, data);
  if (intervalo) {
    const comeco = paraData(inicio!)!;
    // Já começou (ou começa amanhã): pede atenção, como o prazo próximo.
    const perto = differenceInCalendarDays(comeco, new Date()) <= 1;
    return (
      <span
        title={`${format(comeco, "d 'de' MMMM", { locale: ptBR })} a ${completa}`}
        className={cn(
          "inline-flex w-fit items-center gap-x-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
          TONS[perto ? "proxima" : "neutra"],
          className,
        )}
      >
        {showIcon ? <CalendarClock aria-hidden className="size-3 shrink-0" /> : null}
        {intervalo}
      </span>
    );
  }

  const tone = toneDaData(data);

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
