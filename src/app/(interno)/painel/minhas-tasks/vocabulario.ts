
export type Secao = "minhas" | "equipe" | "tarefas";

export function lerSecao(valor: string | undefined): Secao {
  return valor === "equipe" || valor === "tarefas" ? valor : "minhas";
}
