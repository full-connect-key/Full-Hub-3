import "server-only";

import { ouFalha } from "@/lib/dados/consulta";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Operacao } from "@/lib/dominio/auditoria";

export type LinhaDaAuditoria = {
  id: string;
  tabela: string;
  registroId: string | null;
  operacao: Operacao;
  quando: string;
  /** Nulo quando a escrita veio do seed, de uma rotina ou da chave de serviço. */
  quem: { id: string; nome: string } | null;
  encontrado: { campo: string; valor: string } | null;
};

export type FiltrosDaAuditoria = {
  tabela?: string | null;
  quem?: string | null;
  de?: string | null;
  ate?: string | null;
  busca?: string | null;
  /** Quantas linhas trazer. A tela pede uma a mais para saber se há próxima. */
  limite: number;
};

export type PaginaDaAuditoria = {
  linhas: LinhaDaAuditoria[];
  /** Há mais além do limite? Vira "mostrar mais" em vez de um total falso. */
  temMais: boolean;
};

export async function trilhaDeAuditoria(
  filtros: FiltrosDaAuditoria,
): Promise<PaginaDaAuditoria> {
  const supabase = await criarClienteServidor();

  const linhas = ouFalha(
    "a trilha de auditoria",
    await supabase.rpc("trilha_de_auditoria", {
      p_tabela: filtros.tabela ?? null,
      p_quem: filtros.quem ?? null,
      p_de: filtros.de ?? null,
      // `ate` chega como data; o dia inteiro conta, então o corte é no fim dele.
      p_ate: filtros.ate ? `${filtros.ate}T23:59:59.999Z` : null,
      p_busca: filtros.busca ?? null,
      // UMA A MAIS DO QUE CABE. É como se sabe que há próxima página sem pedir
      // um `count` exato — que numa tabela que só cresce é uma varredura
      // inteira para escrever um número que ninguém lê.
      p_limite: filtros.limite + 1,
    }),
  );

  const temMais = linhas.length > filtros.limite;
  const visiveis = temMais ? linhas.slice(0, filtros.limite) : linhas;

  return {
    temMais,
    linhas: visiveis.map((l) => ({
      id: l.id,
      tabela: l.tabela,
      registroId: l.registro_id,
      operacao: l.operacao as Operacao,
      quando: l.quando,
      // NOME QUE NÃO ESTÁ MAIS NO `profiles` NÃO VIRA LINHA EM BRANCO. Pessoa
      // desligada mantém o perfil (o produto nunca apaga quem tem histórico),
      // mas a coluna é `on delete set null` — se um dia a conta do Auth sair,
      // a auditoria continua dizendo que houve a mudança.
      quem: l.quem ? { id: l.quem, nome: l.quem_nome ?? "Conta removida" } : null,
      encontrado:
        l.campo_encontrado !== null
          ? { campo: l.campo_encontrado, valor: l.valor_encontrado ?? "" }
          : null,
    })),
  };
}

export async function quemApareceNaAuditoria(): Promise<{ id: string; nome: string }[]> {
  const supabase = await criarClienteServidor();

  const linhas = ouFalha(
    "quem aparece na auditoria",
    await supabase.from("audit_log").select("quem").not("quem", "is", null).limit(2000),
  );

  const ids = [...new Set(linhas.map((l) => l.quem))] as string[];
  if (ids.length === 0) return [];

  const pessoas = ouFalha(
    "os nomes do filtro da auditoria",
    await supabase.from("profiles").select("id, nome").in("id", ids),
  );

  return pessoas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
