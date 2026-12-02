import { ROTULOS_DE_SUBTAREFA } from "@/lib/tasks/state-machine";
import type { SubtaskStatus } from "@/lib/supabase/database.types";

export const PERIODOS = ["30d", "90d", "mes", "trimestre", "ano", "livre"] as const;
export type Periodo = (typeof PERIODOS)[number];

export const ROTULOS_DE_PERIODO: Record<Periodo, string> = {
  "30d": "Últimos 30 dias",
  "90d": "Últimos 90 dias",
  mes: "Este mês",
  trimestre: "Este trimestre",
  ano: "Este ano",
  livre: "Escolher as datas",
};

export function ehPeriodo(valor: unknown): valor is Periodo {
  return typeof valor === "string" && (PERIODOS as readonly string[]).includes(valor);
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Meio-dia UTC: com meia-noite, um fuso a oeste volta ao dia anterior. */
function dia(ano: number, mes: number, diaDoMes: number): Date {
  return new Date(Date.UTC(ano, mes, diaDoMes, 12));
}

export function datasDoPeriodo(
  periodo: Periodo,
  hoje: Date,
  livre?: { de?: string; ate?: string },
): { de: string; ate: string } {
  const ate = iso(hoje);
  const ano = hoje.getUTCFullYear();
  const mes = hoje.getUTCMonth();

  if (periodo === "livre") {
    const de = ehData(livre?.de) ? livre!.de! : iso(somarDias(hoje, -30));
    const fim = ehData(livre?.ate) ? livre!.ate! : ate;
    // INVERTIDO VIRA TROCADO, e não recusado: os dois campos vêm da URL, e
    // uma tela em branco com "período inválido" manda a pessoa descobrir
    // sozinha qual dos dois está errado. Trocar entrega o recorte que ela
    // evidentemente quis.
    return de <= fim ? { de, ate: fim } : { de: fim, ate: de };
  }

  if (periodo === "mes") return { de: iso(dia(ano, mes, 1)), ate };
  if (periodo === "trimestre") return { de: iso(dia(ano, Math.floor(mes / 3) * 3, 1)), ate };
  if (periodo === "ano") return { de: iso(dia(ano, 0, 1)), ate };
  return { de: iso(somarDias(hoje, periodo === "90d" ? -90 : -30)), ate };
}

function somarDias(d: Date, quantos: number): Date {
  const copia = new Date(d);
  copia.setUTCDate(copia.getUTCDate() + quantos);
  return copia;
}

export function ehData(valor: unknown): boolean {
  return typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor);
}

export const ABAS_DE_METRICA = ["producao", "tempo", "equipe", "qualidade"] as const;
export type AbaDeMetrica = (typeof ABAS_DE_METRICA)[number];

export const ROTULOS_DE_ABA: Record<AbaDeMetrica, string> = {
  producao: "Produção",
  tempo: "Onde o tempo vai",
  equipe: "Estimativa × real",
  qualidade: "Qualidade da entrega",
};

export function ehAbaDeMetrica(valor: unknown): valor is AbaDeMetrica {
  return typeof valor === "string" && (ABAS_DE_METRICA as readonly string[]).includes(valor);
}

export function taxaNoPrazo(noPrazo: number, foraDoPrazo: number): number | null {
  const total = noPrazo + foraDoPrazo;
  if (total === 0) return null;
  return Math.round((noPrazo / total) * 100);
}

/** "2h 30min" a partir de minutos. Mesma forma de `lib/dominio/tempo.ts`. */
export function horasEMinutos(minutos: number): string {
  const inteiros = Math.max(0, Math.round(minutos));
  const h = Math.floor(inteiros / 60);
  const m = inteiros % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}min`;
}

export function rotuloDeStatusDoHistorico(valor: string): string {
  return ROTULOS_DE_SUBTAREFA[valor as SubtaskStatus] ?? valor;
}
