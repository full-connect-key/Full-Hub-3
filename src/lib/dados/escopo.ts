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

  // AS DEMANDAS DO MÊS E OS NOMES DAS VERTENTES (0234). A contagem vem de uma
  // função porque o cliente não lê `tasks`; ela devolve só o número.
  const [contagem, vertentes] = await Promise.all([
    supabase
      .rpc("pedidos_do_escopo", {
        p_client_ids: limpos,
        p_competencia: competencia,
      })
      .then((r) => ouFalha("as demandas que contam no escopo", r)),
    supabase
      .from("client_vertentes")
      .select("id, nome")
      .in("client_id", limpos)
      .then((r) => ouFalha("as vertentes das contas", r)),
  ]);
  const pedidos = new Map(contagem.map((c) => [c.item_id, c.pedidos]));
  const nomes = new Map(vertentes.map((v) => [v.id, v.nome]));

  const porConta = new Map<string, ItemDoEscopo[]>();
  for (const item of itens) {
    const lista = porConta.get(item.client_id) ?? [];
    lista.push(item);
    porConta.set(item.client_id, lista);
  }

  const mapa = new Map<string, LinhaDoEscopo[]>();
  for (const [conta, lista] of porConta) {
    mapa.set(conta, montarLinhas(lista, consumo, pedidos, nomes));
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

/** Os itens do contrato de uma conta, para a demanda dizer em qual conta. */
export async function itensDoEscopoDaConta(
  clienteId: string | null,
): Promise<ItemDoEscopo[]> {
  if (!clienteId) return [];
  const supabase = await criarClienteServidor();
  return ouFalha(
    "os itens do contrato da conta",
    await supabase
      .from("client_scope_items")
      .select("*")
      .eq("client_id", clienteId)
      .order("ordem", { ascending: true }),
  );
}
