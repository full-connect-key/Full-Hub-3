import type { FeedbackPeriodicidade } from "@/lib/supabase/database.types";

export function lerPeriodicidade(bruto: string | undefined): FeedbackPeriodicidade {
  return bruto === "trimestral" ? "trimestral" : "mensal";
}

export function lerPeriodo(
  bruto: string | undefined,
  padrao: { inicio: string; fim: string },
  periodicidade: FeedbackPeriodicidade,
): { inicio: string; fim: string } {
  if (!bruto || !/^\d{4}-\d{2}-01$/.test(bruto)) return padrao;

  const [ano, mes] = bruto.split("-").map(Number);
  const meses = periodicidade === "trimestral" ? 3 : 1;
  const fim = new Date(Date.UTC(ano, mes - 1 + meses, 0));
  const dois = (n: number) => String(n).padStart(2, "0");

  return {
    inicio: bruto,
    fim: `${fim.getUTCFullYear()}-${dois(fim.getUTCMonth() + 1)}-${dois(fim.getUTCDate())}`,
  };
}
