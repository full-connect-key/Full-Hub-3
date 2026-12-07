
export type Secao = "minhas" | "equipe";

export function lerSecao(valor: string | undefined): Secao {
  return valor === "equipe" ? "equipe" : "minhas";
}
