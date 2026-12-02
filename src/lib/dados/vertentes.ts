import "server-only";

import { ouFalha } from "@/lib/dados/consulta";
import type { Vertente } from "@/lib/dominio/vertentes";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function vertentesDoCliente(clienteId: string | null): Promise<Vertente[]> {
  if (!clienteId) return [];

  const supabase = await criarClienteServidor();
  return ouFalha(
    "vertentes do cliente",
    await supabase
      .from("client_vertentes")
      .select("*")
      .eq("client_id", clienteId)
      .order("ordem", { ascending: true })
      .order("nome", { ascending: true }),
  );
}

export async function vertentesDasContas(
  clienteIds: string[],
): Promise<Map<string, Vertente[]>> {
  const limpos = [...new Set(clienteIds.filter(Boolean))];
  if (limpos.length === 0) return new Map();

  const supabase = await criarClienteServidor();
  const data = ouFalha(
    "vertentes das contas",
    await supabase
      .from("client_vertentes")
      .select("*")
      .in("client_id", limpos)
      .order("ordem", { ascending: true })
      .order("nome", { ascending: true }),
  );

  const mapa = new Map<string, Vertente[]>();
  for (const v of data) {
    const lista = mapa.get(v.client_id) ?? [];
    lista.push(v);
    mapa.set(v.client_id, lista);
  }
  return mapa;
}

export async function vertenteDosMateriais(ids: {
  subtasks: string[];
  posts: string[];
  entregaveis: string[];
}): Promise<Map<string, string>> {
  const vazio =
    ids.subtasks.length === 0 &&
    ids.posts.length === 0 &&
    ids.entregaveis.length === 0;
  if (vazio) return new Map();

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("vertente_dos_materiais", {
    p_subtasks: ids.subtasks,
    p_posts: ids.posts,
    p_entregaveis: ids.entregaveis,
  });

  if (error) {
    console.error("[vertente dos materiais]", error);
    return new Map();
  }

  return new Map((data ?? []).map((l) => [`${l.tipo}-${l.conteudo_id}`, l.vertente_id]));
}

/** O cookie da barra "Vertente" do portal (0201). */
export const COOKIE_DA_VERTENTE = "fullhub_vertente";

export async function vertenteEscolhidaNoPortal(
  clienteId: string | null,
): Promise<{ vertentes: Vertente[]; escolhida: string | null }> {
  if (!clienteId) return { vertentes: [], escolhida: null };
  const { cookies } = await import("next/headers");
  const valor = (await cookies()).get(COOKIE_DA_VERTENTE)?.value ?? null;
  const vertentes = (await vertentesDoCliente(clienteId)).filter((v) => v.ativa);
  return {
    vertentes,
    escolhida: valor && vertentes.some((v) => v.id === valor) ? valor : null,
  };
}

/**
 * SÓ O ID da vertente escolhida na barra do portal (0201), conferido contra a
 * conta quando ela é conhecida, e contra o que a RLS deixa ver quando não.
 */
export async function vertenteDoPortal(clienteId?: string | null): Promise<string | null> {
  const { cookies } = await import("next/headers");
  const valor = (await cookies()).get(COOKIE_DA_VERTENTE)?.value ?? null;
  if (!valor || !/^[0-9a-f-]{36}$/i.test(valor)) return null;
  const supabase = await criarClienteServidor();
  let consulta = supabase
    .from("client_vertentes")
    .select("id")
    .eq("id", valor)
    .eq("ativa", true);
  if (clienteId) consulta = consulta.eq("client_id", clienteId);
  const linhas = ouFalha("a vertente do portal", await consulta.limit(1));
  return linhas[0]?.id ?? null;
}
