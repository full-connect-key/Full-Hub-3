import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";

export function ouFalha<T>(
  ondeFoi: string,
  resposta: { data: T | null; error: PostgrestError | null },
): T {
  if (resposta.error) {
    console.error(`[consulta:${ondeFoi}]`, resposta.error);
    throw new Error(
      `A consulta de ${ondeFoi} falhou: ${resposta.error.message}`,
    );
  }
  // `data` nulo sem erro é resposta legítima de `maybeSingle()` — quem chama
  // decide o que fazer com isso. O que esta função garante é que o nulo não
  // está escondendo uma recusa.
  return resposta.data as T;
}
