import "server-only";

import { ouFalha } from "./consulta";

import { cache } from "react";

import { situacaoDoLancamento } from "@/lib/dominio/financeiro";
import { criarClienteServidor } from "@/lib/supabase/server";
import type {
  FinanceCategory,
  FinanceEntry,
  FinStatus,
} from "@/lib/supabase/database.types";

export type LancamentoComRelacoes = FinanceEntry & {
  cliente: { id: string; nome_empresa: string } | null;
  categoria: { id: string; nome: string } | null;
  /** A situação depois do atraso derivado. Nunca é igual a `status` por acaso. */
  situacao: FinStatus;
};

/** Junta as relações de uma leva de lançamentos, numa consulta por tabela. */
async function comRelacoes(
  entradas: FinanceEntry[],
  hojeISO: string,
): Promise<LancamentoComRelacoes[]> {
  if (entradas.length === 0) return [];
  const supabase = await criarClienteServidor();

  const idsDeClientes = [...new Set(entradas.map((e) => e.client_id).filter(Boolean))] as string[];
  const idsDeCategorias = [
    ...new Set(entradas.map((e) => e.category_id).filter(Boolean)),
  ] as string[];

  // O RAMO VAZIO FICA FORA DO `Promise.all` e não como um `Promise.resolve({
  // data: [] })` dentro dele: o tipo que `ouFalha` devolveria é a UNIÃO dos dois
  // ramos, e o TypeScript a resolve para `never` — com o erro saindo blocos
  // abaixo, num lugar que não tem nada a ver com a consulta.
  const [clientes, categorias] = await Promise.all([
    idsDeClientes.length
      ? supabase
          .from("clients")
          .select("id, nome_empresa")
          .in("id", idsDeClientes)
          .then((r) => ouFalha("as empresas dos lançamentos", r))
      : Promise.resolve([]),
    idsDeCategorias.length
      ? supabase
          .from("finance_categories")
          .select("id, nome")
          .in("id", idsDeCategorias)
          .then((r) => ouFalha("as categorias dos lançamentos", r))
      : Promise.resolve([]),
  ]);

  const porCliente = new Map(clientes.map((c) => [c.id, c]));
  const porCategoria = new Map(categorias.map((c) => [c.id, c]));

  return entradas.map((entrada) => ({
    ...entrada,
    cliente: entrada.client_id ? (porCliente.get(entrada.client_id) ?? null) : null,
    categoria: entrada.category_id ? (porCategoria.get(entrada.category_id) ?? null) : null,
    situacao: situacaoDoLancamento(entrada, hojeISO),
  }));
}

export const listarCategorias = cache(async (): Promise<FinanceCategory[]> => {
  const supabase = await criarClienteServidor();
  return ouFalha(
    "as categorias do Financeiro",
    await supabase.from("finance_categories").select("*").order("nome"),
  );
});

/** Os gastos de uma competência. */
export async function lancamentosDaCompetencia(
  competencia: string,
  hojeISO: string,
): Promise<LancamentoComRelacoes[]> {
  const supabase = await criarClienteServidor();
  const data = ouFalha(
    "os lançamentos da competência",
    await supabase
      .from("finance_entries")
      .select("*")
      .eq("competencia", competencia)
      .order("vencimento", { ascending: true, nullsFirst: false })
      .order("created_at"),
  );
  return comRelacoes(data, hojeISO);
}

export async function gastosVencidos(hojeISO: string): Promise<LancamentoComRelacoes[]> {
  const supabase = await criarClienteServidor();
  const data = ouFalha(
    "os gastos vencidos",
    await supabase
      .from("finance_entries")
      .select("*")
      .is("pagamento", null)
      .neq("status", "cancelado")
      .not("vencimento", "is", null)
      .lt("vencimento", hojeISO)
      .order("vencimento"),
  );
  return comRelacoes(data, hojeISO);
}

/** Está na lista de acesso do Financeiro (0221)? */
export async function podeFinanceiro(): Promise<boolean> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("pode_financeiro");
  if (error) {
    console.error("[financeiro] pode_financeiro falhou:", error);
    return false;
  }
  return data === true;
}

/** Está na lista E já entrou — sem senha, ou com a senha redigitada (0221). */
export async function financeiroLiberado(): Promise<boolean> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("financeiro_liberado");
  if (error) {
    console.error("[financeiro] financeiro_liberado falhou:", error);
    return false;
  }
  return data === true;
}
