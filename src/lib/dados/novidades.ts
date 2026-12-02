import "server-only";

import { criarClienteServidor } from "@/lib/supabase/server";

export type NovidadeDeArea = {
  area: "social" | "campanhas";
  /** Os avisos por ler daquela área — os ids existem para marcá-los vistos. */
  ids: string[];
};

function areaDoLink(link: string | null): NovidadeDeArea["area"] | null {
  if (!link) return null;
  if (link === "/painel/social-media" || link.startsWith("/painel/social-media?")
      || link.startsWith("/painel/social-media/")) {
    return "social";
  }
  if (link === "/painel/aprovacoes" || link.startsWith("/painel/aprovacoes?")
      || link.startsWith("/painel/aprovacoes/")) {
    return "campanhas";
  }
  return null;
}

export async function minhasNovidades(): Promise<NovidadeDeArea[]> {
  const supabase = await criarClienteServidor();

  // SEM `eq("user_id")`: a RLS de `notifications` fecha em `auth.uid()` desde
  // a 0011, e repetir o filtro aqui seria o segundo lugar onde a regra pode
  // divergir — a mesma decisão de `lib/dados/portal.ts`.
  const { data, error } = await supabase
    .from("notifications")
    .select("id, link")
    .is("lida_em", null)
    .order("created_at", { ascending: false });

  // A FAIXA NÃO DERRUBA A TELA, ao contrário de `ouFalha()` nas consultas que
  // SÃO a tela: Minhas Tasks funciona inteira sem ela, e trocar uma falha
  // parcial por uma total seria perder a lista de hoje por causa de um aviso.
  // É a decisão de `assinarNotas` e da faixa do pedido de nota fiscal.
  if (error) {
    console.error("[consulta:minhas novidades]", error);
    return [];
  }

  const porArea = new Map<NovidadeDeArea["area"], string[]>();
  for (const linha of data ?? []) {
    const area = areaDoLink(linha.link);
    if (!area) continue;
    const lista = porArea.get(area);
    if (lista) lista.push(linha.id);
    else porArea.set(area, [linha.id]);
  }

  // A ordem é fixa e não a da consulta: duas faixas que trocam de lugar
  // conforme quem avisou por último obrigam a reler a tela toda vez.
  return (["social", "campanhas"] as const)
    .filter((area) => porArea.has(area))
    .map((area) => ({ area, ids: porArea.get(area) ?? [] }));
}
