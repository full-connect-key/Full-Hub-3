import "server-only";

import { ouFalha } from "@/lib/dados/consulta";
import {
  montarLinhas,
  type ConsumoDoEscopo,
  type ItemDoEscopo,
  type LinhaDoEscopo,
} from "@/lib/dominio/escopo";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function escopoDasContas(
  clienteIds: string[],
  competencia: string,
): Promise<Map<string, LinhaDoEscopo[]>> {
  const limpos = [...new Set(clienteIds.filter(Boolean))];
  if (limpos.length === 0) return new Map();

  const supabase = await criarClienteServidor();

  // A ORDEM É `ordem` COM A DESCRIÇÃO DESEMPATANDO, pela razão das vertentes:
  // duas linhas com a mesma posição saem numa sequência que o Postgres não
  // garante, e a lista trocaria de ordem sozinha entre duas visitas.
  const itens: ItemDoEscopo[] = ouFalha(
    "o escopo das contas",
    await supabase
      .from("client_scope_items")
      .select("*")
      .in("client_id", limpos)
      .order("ordem", { ascending: true })
      .order("descricao", { ascending: true }),
  );

  if (itens.length === 0) return new Map();

  const consumo: ConsumoDoEscopo[] = ouFalha(
    "o consumo do escopo",
    await supabase
      .from("client_scope_usage")
      .select("*")
      .in(
        "item_id",
        itens.map((i) => i.id),
      )
      .eq("competencia", competencia),
  );

  const porConta = new Map<string, ItemDoEscopo[]>();
  for (const item of itens) {
    const lista = porConta.get(item.client_id) ?? [];
    lista.push(item);
    porConta.set(item.client_id, lista);
  }

  const mapa = new Map<string, LinhaDoEscopo[]>();
  for (const [conta, lista] of porConta) {
    mapa.set(conta, montarLinhas(lista, consumo));
  }
  return mapa;
}

/** O escopo de UMA conta, que é o caso da ficha do cliente. */
export async function escopoDaConta(
  clienteId: string,
  competencia: string,
): Promise<LinhaDoEscopo[]> {
  const mapa = await escopoDasContas([clienteId], competencia);
  return mapa.get(clienteId) ?? [];
}
