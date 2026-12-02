export const ABAS = ["demandas", "workflows", "recorrencias", "aprovacoes-internas"] as const;

export type Aba = (typeof ABAS)[number];

export function ehAba(valor: string | undefined): valor is Aba {
  return (ABAS as readonly string[]).includes(valor ?? "");
}

/** O padrão é `demandas`: quem abre este módulo abre para ver o trabalho. */
export function lerAba(valor: string | string[] | undefined): Aba {
  const texto = typeof valor === "string" ? valor : undefined;
  return ehAba(texto) ? texto : "demandas";
}
