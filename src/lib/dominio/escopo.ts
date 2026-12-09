
import type { Database } from "@/lib/supabase/database.types";

import { hojeNaAgencia, mesPorExtenso } from "./datas";

export type ItemDoEscopo =
  Database["public"]["Tables"]["client_scope_items"]["Row"];
export type ConsumoDoEscopo =
  Database["public"]["Tables"]["client_scope_usage"]["Row"];

/**
 * O passo entre duas posições, como nas vertentes (0118) e na corrente do
 * social (0045): dez, para inserir um item ENTRE dois sem renumerar o resto.
 */
export const PASSO_DA_ORDEM = 10;

/** Um item do contrato com o que ele consumiu num mês. */
export type LinhaDoEscopo = {
  item: ItemDoEscopo;
  /** O nome da vertente do item, quando ele é de uma (0234). */
  vertente?: string | null;
  /**
   * Quantas demandas publicadas no mês contam neste item (0234). Já está
   * SOMADO em `usado`, junto do que foi lançado à mão.
   */
  pedidos?: number;
  /** O consumo do mês: o lançado à mão MAIS as demandas que contam no item. */
  usado: number;
  /** A frase daquele mês, quando existe — "3 extras aprovados por e-mail". */
  observacao: string | null;
  /** Já houve escrita para este item neste mês? */
  lancado: boolean;
};

export function competenciaDe(data: string): string {
  return `${data.slice(0, 7)}-01`;
}

/** A competência do mês corrente. */
export function competenciaDeAgora(agora: Date = new Date()): string {
  return competenciaDe(hojeNaAgencia(agora));
}

export const rotuloDaCompetencia = mesPorExtenso;

export function competenciasParaLancar(agora: Date = new Date()): string[] {
  const corrente = competenciaDeAgora(agora);
  const [ano, mes] = corrente.split("-").map(Number);
  const lista: string[] = [];
  for (let i = 0; i < 12; i++) {
    const total = ano * 12 + (mes - 1) - i;
    const a = Math.floor(total / 12);
    const m = (total % 12) + 1;
    lista.push(`${a}-${String(m).padStart(2, "0")}-01`);
  }
  return lista;
}

export function percentualUsado(linha: LinhaDoEscopo): number {
  if (linha.item.quantidade <= 0) return 0;
  return Math.round((linha.usado / linha.item.quantidade) * 100);
}

/** Quanto sobra. Nunca negativo: "sobram −3" não é uma frase. */
export function quantoSobra(linha: LinhaDoEscopo): number {
  return Math.max(0, linha.item.quantidade - linha.usado);
}

export type NivelDoEscopo = "disponivel" | "quase" | "estourado";

export function nivelDoEscopo(linha: LinhaDoEscopo): NivelDoEscopo {
  const pct = percentualUsado(linha);
  if (pct > 100) return "estourado";
  if (pct >= 80) return "quase";
  return "disponivel";
}

/** O chão da barra de cada degrau. Par nomeado, nunca opacidade. */
export const COR_DO_NIVEL_DO_ESCOPO: Record<NivelDoEscopo, string> = {
  disponivel: "bg-success",
  quase: "bg-warning",
  estourado: "bg-danger",
};

export function fraseDoItem(linha: LinhaDoEscopo): string {
  // A UNIDADE VEM DEPOIS DO CONTRATADO, nunca depois do usado: "0 horas de 4"
  // lê como se o contrato fosse de quatro de outra coisa. "0 de 4 horas" é a
  // frase que a agência diz em voz alta.
  const { descricao, quantidade, unidade } = linha.item;
  const medida = unidade?.trim() ? ` ${unidade.trim()}` : "";
  if (linha.usado > quantidade) {
    return `${descricao}: ${linha.usado} de ${quantidade}${medida} contratados — ${
      linha.usado - quantidade
    } além do contrato.`;
  }
  return `${descricao}: ${linha.usado} de ${quantidade}${medida}, ${quantoSobra(linha)} em aberto.`;
}

export function montarLinhas(
  itens: ItemDoEscopo[],
  consumo: ConsumoDoEscopo[],
  /** Quantas demandas do mês contam em cada item (0234). */
  pedidos: Map<string, number> = new Map(),
  /** O nome de cada vertente da conta. */
  vertentes: Map<string, string> = new Map(),
): LinhaDoEscopo[] {
  const porItem = new Map(consumo.map((c) => [c.item_id, c]));
  return itens.map((item) => {
    const c = porItem.get(item.id);
    const dasDemandas = pedidos.get(item.id) ?? 0;
    return {
      item,
      vertente: item.vertente_id ? (vertentes.get(item.vertente_id) ?? null) : null,
      pedidos: dasDemandas,
      // O QUE FOI LANÇADO À MÃO MAIS AS DEMANDAS DO MÊS: os dois são consumo
      // do mesmo item, e o cliente vê um número só.
      usado: (c?.usado ?? 0) + dasDemandas,
      observacao: c?.observacao ?? null,
      lancado: Boolean(c),
    };
  });
}

/**
 * Os itens que uma demanda pode contar: os ativos da conta toda e os da
 * vertente dela. O já escolhido continua na lista mesmo se foi desativado.
 */
export function itensParaADemanda<
  T extends { id: string; vertente_id: string | null; ativo: boolean },
>(itens: T[], vertenteId: string | null, escolhido: string | null): T[] {
  return itens.filter(
    (i) =>
      i.id === escolhido ||
      (i.ativo && (i.vertente_id === null || i.vertente_id === vertenteId)),
  );
}

export function escopoParaOCliente(linhas: LinhaDoEscopo[]): LinhaDoEscopo[] {
  return linhas.filter((l) => l.item.ativo);
}
