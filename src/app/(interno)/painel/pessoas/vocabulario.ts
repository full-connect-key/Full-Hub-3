
export type Aba = "clientes" | "equipe";

export const ABAS: Aba[] = ["clientes", "equipe"];

/** A aba pedida na URL, quando é uma das duas. */
export function ehAba(valor: unknown): valor is Aba {
  return typeof valor === "string" && (ABAS as string[]).includes(valor);
}
