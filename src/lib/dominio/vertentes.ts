
import type { Database } from "@/lib/supabase/database.types";

export type Vertente = Database["public"]["Tables"]["client_vertentes"]["Row"];

export const PASSO_DA_ORDEM = 10;

export function vertentesParaEscolher(
  todas: Vertente[],
  jaEscolhida: string | null,
): Vertente[] {
  return todas.filter((v) => v.ativa || v.id === jaEscolhida);
}

export function aContaExigeVertente(todas: Vertente[]): boolean {
  return todas.some((v) => v.ativa);
}
