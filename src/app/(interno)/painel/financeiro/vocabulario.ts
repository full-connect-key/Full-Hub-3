
export type Aba = "notas" | "softwares";

export const ABAS: Aba[] = ["notas", "softwares"];

export const ABA_PADRAO: Aba = "notas";

/** Lê o `?aba=` da URL, caindo no padrão para qualquer coisa desconhecida. */
export function lerAba(valor: string | string[] | undefined): Aba {
  const texto = typeof valor === "string" ? valor : ABA_PADRAO;
  return ABAS.includes(texto as Aba) ? (texto as Aba) : ABA_PADRAO;
}
