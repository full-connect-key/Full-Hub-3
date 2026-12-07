import type { FinStatus } from "@/lib/supabase/database.types";

export function formatarDinheiro(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return "—";
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Sem centavos, para eixo de gráfico e cartão grande: "R$ 12,4 mil". */
export function formatarDinheiroCurto(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return "—";
  const sinal = valor < 0 ? "-" : "";
  const absoluto = Math.abs(valor);
  if (absoluto >= 1_000_000) {
    return `${sinal}R$ ${(absoluto / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  }
  if (absoluto >= 1000) {
    return `${sinal}R$ ${(absoluto / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  }
  return `${sinal}R$ ${absoluto.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
}

export function lerDinheiro(texto: string): number | null | undefined {
  const limpo = texto.replace(/[R$\s ]/g, "").trim();
  if (limpo === "") return null;
  if (!/^-?[\d.,]+$/.test(limpo)) return undefined;

  const ultimaVirgula = limpo.lastIndexOf(",");
  const ultimoPonto = limpo.lastIndexOf(".");
  const separador = Math.max(ultimaVirgula, ultimoPonto);

  let normalizado: string;
  if (separador < 0) {
    normalizado = limpo;
  } else {
    const decimais = limpo.length - separador - 1;
    // Dois dígitos depois do último separador: ele é a vírgula decimal.
    // Três (ou qualquer outro número) e ele é separador de milhar — "1.234"
    // são mil duzentos e trinta e quatro, não um e pouco.
    if (decimais === 1 || decimais === 2) {
      normalizado =
        limpo.slice(0, separador).replace(/[.,]/g, "") + "." + limpo.slice(separador + 1);
    } else {
      normalizado = limpo.replace(/[.,]/g, "");
    }
  }

  const numero = Number(normalizado);
  if (Number.isNaN(numero)) return undefined;
  // Centavos e nada mais: `numeric(12,2)` arredondaria em silêncio, e o total
  // da tela deixaria de bater com o do banco por alguns centavos.
  return Math.round(numero * 100) / 100;
}

export function situacaoDoLancamento(
  lancamento: { status: FinStatus; vencimento: string | null; pagamento: string | null },
  hojeISO: string,
): FinStatus {
  if (lancamento.status === "pago" || lancamento.status === "cancelado") {
    return lancamento.status;
  }
  if (lancamento.pagamento) return "pago";
  if (lancamento.vencimento && lancamento.vencimento < hojeISO) return "atrasado";
  return lancamento.status;
}

/** Já contou como dinheiro que entrou ou saiu de verdade? */
export function foiRealizado(lancamento: { pagamento: string | null; status: FinStatus }): boolean {
  return lancamento.status !== "cancelado" && lancamento.pagamento !== null;
}

/** Entra nas contas? Cancelado não entra em nenhuma. */
export function contaNoTotal(lancamento: { status: FinStatus }): boolean {
  return lancamento.status !== "cancelado";
}

// ---------------------------------------------------------------------------
// Rótulos
// ---------------------------------------------------------------------------

export const ROTULOS_DE_STATUS: Record<FinStatus, string> = {
  previsto: "Previsto",
  faturado: "Faturado",
  pago: "Pago",
  atrasado: "Atrasado",
  cancelado: "Cancelado",
};

export const CORES_DE_STATUS: Record<FinStatus, string> = {
  previsto: "bg-neutral-soft text-neutral",
  // Faturado usa o azul da marca e não uma cor própria: são cinco estados, e
  // a quinta cor começaria a competir com "pago" no canto do olho. O azul já
  // quer dizer "em andamento" no resto do produto.
  faturado: "bg-blue-soft text-accent-strong",
  pago: "bg-success-soft text-success",
  atrasado: "bg-danger-soft text-danger",
  // Mesmo fundo de "previsto", texto apagado: cancelado não é um estado que
  // pede atenção, é um que pede para ser ignorado.
  cancelado: "bg-neutral-soft text-text-muted",
};

/** Os status que alguém escolhe à mão. `atrasado` não está aqui: é derivado. */
export const STATUS_ESCOLHIVEIS: FinStatus[] = [
  "previsto",
  "faturado",
  "pago",
  "cancelado",
];

export function competenciaDe(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

/** A competência de hoje, a partir do "hoje" que veio do servidor. */
export function competenciaDaChave(chave: string | undefined, hojeISO: string): string {
  if (chave && /^\d{4}-\d{2}(-\d{2})?$/.test(chave)) return competenciaDe(`${chave}-01`);
  return competenciaDe(hojeISO);
}

/** Anda `n` meses a partir de uma competência, sem depender de fuso. */
export function deslocarCompetencia(competencia: string, n: number): string {
  const [ano, mes] = competencia.split("-").map(Number);
  const total = ano * 12 + (mes - 1) + n;
  const novoAno = Math.floor(total / 12);
  const novoMes = (total % 12) + 1;
  return `${novoAno}-${String(novoMes).padStart(2, "0")}-01`;
}

/** As últimas `n` competências terminando na informada, da mais antiga à atual. */
export function ultimasCompetencias(competencia: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => deslocarCompetencia(competencia, i - (n - 1)));
}

export function mesesEntre(de: string, ate: string): number {
  const [anoA, mesA] = de.split("-").map(Number);
  const [anoB, mesB] = ate.split("-").map(Number);
  return (anoB - anoA) * 12 + (mesB - mesA);
}
