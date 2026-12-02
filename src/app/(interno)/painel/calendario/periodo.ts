import type { VisaoDoCalendario } from "@/lib/dominio/calendario";
import { segundaDaSemana, somarDias } from "@/lib/dominio/datas";

export function mesDeHoje(hoje = new Date()): string {
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
}

export function lerMes(valor: unknown, hoje = new Date()): string {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}$/.test(valor)) return mesDeHoje(hoje);
  const mes = Number(valor.slice(5, 7));
  if (mes < 1 || mes > 12) return mesDeHoje(hoje);
  return valor;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Meio-dia UTC, e não meia-noite: com meia-noite, um fuso a oeste volta ao dia anterior. */
function dia(ano: number, mes: number, diaDoMes: number): Date {
  return new Date(Date.UTC(ano, mes, diaDoMes, 12));
}

export function primeiroDiaDoMes(mes: string): string {
  const [ano, m] = mes.split("-").map(Number);
  return iso(dia(ano, m - 1, 1));
}

export function ultimoDiaDoMes(mes: string): string {
  const [ano, m] = mes.split("-").map(Number);
  return iso(dia(ano, m, 0));
}

export function somarMeses(mes: string, quantos: number): string {
  const [ano, m] = mes.split("-").map(Number);
  const d = dia(ano, m - 1 + quantos, 1);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export { segundaDaSemana, somarDias } from "@/lib/dominio/datas";

export type Janela = { de: string; ate: string; inicio: string; fim: string };

export function janelaDoPeriodo(mes: string, visao: VisaoDoCalendario): Janela {
  if (visao === "semana") {
    const inicio = segundaDaSemana(primeiroDiaDoMes(mes));
    const fim = somarDias(inicio, 6);
    return { inicio, fim, de: somarDias(inicio, -7), ate: somarDias(fim, 7) };
  }

  const inicio = primeiroDiaDoMes(mes);
  const fim = ultimoDiaDoMes(mes);
  return { inicio, fim, de: somarDias(inicio, -7), ate: somarDias(fim, 7) };
}

/** Os dias do período, um a um. */
export function diasDoPeriodo(de: string, ate: string): string[] {
  const dias: string[] = [];
  let atual = de;
  while (atual <= ate) {
    dias.push(atual);
    atual = somarDias(atual, 1);
  }
  return dias;
}

export function semanasDoMes(mes: string): string[][] {
  const comeco = segundaDaSemana(primeiroDiaDoMes(mes));
  return Array.from({ length: 6 }, (_, semana) =>
    Array.from({ length: 7 }, (_, d) => somarDias(comeco, semana * 7 + d)),
  );
}

export function ehFimDeSemana(data: string): boolean {
  const d = new Date(`${data}T12:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
}

export function ehDoMes(data: string, mes: string): boolean {
  return data.slice(0, 7) === mes;
}
