import "server-only";

import type { criarClienteServidor } from "@/lib/supabase/server";

type ClienteSupabase = Awaited<ReturnType<typeof criarClienteServidor>>;

export async function gravarOsOutrosAprovadores(
  supabase: ClienteSupabase,
  roundId: string,
  aprovadorIds: string[],
): Promise<string | null> {
  if (aprovadorIds.length < 2) return null;

  const { error } = await supabase.rpc("definir_aprovadores_da_rodada", {
    p_round_id: roundId,
    p_aprovadores: aprovadorIds,
  });

  if (!error) return null;

  return `O material foi enviado, mas só a primeira pessoa ficou nomeada: ${error.message}`;
}

export async function gravarOsOutrosAprovadoresDoLote(
  supabase: ClienteSupabase,
  loteId: string,
  aprovadorIds: string[],
): Promise<string | null> {
  if (aprovadorIds.length < 2) return null;

  const { error } = await supabase.rpc("definir_aprovadores_do_lote", {
    p_lote_id: loteId,
    p_aprovadores: aprovadorIds,
  });

  if (!error) return null;

  return `O mês foi enviado, mas só a primeira pessoa ficou nomeada: ${error.message}`;
}
