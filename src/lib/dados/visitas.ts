import "server-only";

import { criarClienteServidor } from "@/lib/supabase/server";

export async function minhasRotasMaisUsadas(): Promise<string[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("route_visits")
    .select("href")
    .order("peso", { ascending: false })
    .limit(12);

  if (error) {
    console.error("[consulta:rotas mais usadas]", error);
    return [];
  }

  // A ORDEM É DO POSTGRES e não de um `sort` aqui, e isso não é preguiça: o
  // `peso` é `numeric`, e o PostgREST o entrega como STRING para não perder
  // precisão — um `sort` em JavaScript sobre o que veio ordenaria "9" acima de
  // "32". Ordenando no banco, o número nunca chega à tela.
  return (data ?? []).map((linha) => linha.href);
}
