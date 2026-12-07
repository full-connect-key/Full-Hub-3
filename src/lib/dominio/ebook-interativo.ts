import type { AcademyEbookFormato } from "@/lib/supabase/database.types";

export type MensagemDaPagina =
  | { tipo: "fullhub:pronto" }
  | { tipo: "fullhub:capitulo"; chave: string; lido: boolean }
  | { tipo: "fullhub:checklist"; chave: string; marcados: string[] }
  | { tipo: "fullhub:concluido" };

/** O que o host manda de volta, uma vez por carregamento. */
export type EstadoParaAPagina = {
  tipo: "fullhub:estado";
  lidos: string[];
  checks: Record<string, number>;
};

export function lerMensagemDaPagina(dado: unknown): MensagemDaPagina | null {
  if (!dado || typeof dado !== "object") return null;
  const m = dado as Record<string, unknown>;

  switch (m.tipo) {
    case "fullhub:pronto":
    case "fullhub:concluido":
      return { tipo: m.tipo } as MensagemDaPagina;

    case "fullhub:capitulo":
      if (typeof m.chave !== "string" || !m.chave) return null;
      if (typeof m.lido !== "boolean") return null;
      return { tipo: "fullhub:capitulo", chave: m.chave, lido: m.lido };

    case "fullhub:checklist": {
      if (typeof m.chave !== "string" || !m.chave) return null;
      if (!Array.isArray(m.marcados)) return null;
      // Toda entrada precisa ser string: um array com um objeto dentro viraria
      // `[object Object]` dentro de um `text[]` do Postgres, e a marcação
      // voltaria errada na sessão seguinte em vez de não voltar.
      if (!m.marcados.every((x) => typeof x === "string")) return null;
      return {
        tipo: "fullhub:checklist",
        chave: m.chave,
        marcados: m.marcados,
      };
    }

    default:
      return null;
  }
}

export function veioDoQuadro(fonte: unknown, quadro: Window | null): boolean {
  return Boolean(quadro) && fonte === quadro;
}

export function progressoDoEbook(
  lidos: string[],
  totalDeCapitulos: number,
): { lidos: number; total: number; percentual: number } {
  const quantos = Math.min(lidos.length, totalDeCapitulos);
  return {
    lidos: quantos,
    total: totalDeCapitulos,
    percentual:
      totalDeCapitulos > 0 ? Math.round((quantos / totalDeCapitulos) * 100) : 0,
  };
}

export function avisoDeConfirmacaoIncompleta(
  lidos: number,
  total: number,
): string | null {
  if (lidos >= total) return null;
  return `Você marcou ${lidos} de ${total} capítulos. Confirmar mesmo assim?`;
}

export function precisaReler(
  versaoConfirmada: number | null,
  versaoDeReleitura: number | null,
): boolean {
  if (versaoConfirmada === null || versaoDeReleitura === null) return false;
  return versaoConfirmada < versaoDeReleitura;
}

export const EXTENSOES_DO_FORMATO: Record<"pdf" | "html_interativo", string> = {
  pdf: "application/pdf,.pdf,.epub",
  html_interativo: "text/html,.html",
};

export const ROTULOS_DO_FORMATO: Record<AcademyEbookFormato, string> = {
  pdf: "PDF ou e-Pub",
  html_interativo: "Página interativa",
  link: "Link de fora",
};

export function formatoPeloNome(nome: string): "pdf" | "html_interativo" {
  return /\.html?$/i.test(nome) ? "html_interativo" : "pdf";
}
