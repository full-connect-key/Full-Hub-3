
export type Aba = "meus" | "geral";

export function ehAba(valor: string | undefined): valor is Aba {
  return valor === "meus" || valor === "geral";
}

export function lerAba(valor: string | undefined): Aba {
  return ehAba(valor) ? valor : "meus";
}

export type VisaoDaGestao = "equipamento" | "pessoa";

export function lerVisao(valor: string | undefined): VisaoDaGestao {
  return valor === "pessoa" ? "pessoa" : "equipamento";
}
