import type { NfStatus } from "@/lib/supabase/database.types";

import {
  competenciaDoMes,
  mesDaCompetencia,
  mesPorExtenso,
} from "./datas";

export const ROTULOS_DE_NF: Record<NfStatus, string> = {
  enviada: "Enviada",
  aprovada: "Aprovada",
  paga: "Paga",
  recusada: "Recusada",
};

export const CORES_DE_NF: Record<NfStatus, string> = {
  enviada: "bg-neutral-soft text-text-secondary",
  aprovada: "bg-blue-soft text-accent-strong",
  paga: "bg-success-soft text-success",
  recusada: "bg-danger-soft text-danger",
};

/** O que cada estado quer dizer, para o `title` e o rótulo acessível. */
export const EXPLICACAO_DE_NF: Record<NfStatus, string> = {
  enviada: "Esperando a conferência do sócio.",
  aprovada: "Conferida. O pagamento ainda não saiu.",
  paga: "O pagamento saiu, e virou despesa no Financeiro da agência.",
  recusada: "Precisa ser reenviada. O motivo está escrito na nota.",
};

export { mesPorExtenso, competenciaDoMes, mesDaCompetencia };

export const PRIMEIRO_MES_DA_NF = "2026-12";

/** "2026-12" → 24323, para comparar mês com mês sem passar por `Date`. */
function emMeses(mes: string): number {
  const [ano, m] = mes.split("-").map(Number);
  return ano * 12 + (m - 1);
}

export function mesesParaEmitir(hoje: string): { valor: string; rotulo: string }[] {
  const atual = emMeses(hoje.slice(0, 7));
  const piso = emMeses(PRIMEIRO_MES_DA_NF);
  const lista: { valor: string; rotulo: string }[] = [];

  for (let i = 0; i < 12; i++) {
    const total = atual - i;
    if (total < piso) break;
    const a = Math.floor(total / 12);
    const m = (total % 12) + 1;
    const valor = `${a}-${String(m).padStart(2, "0")}`;
    lista.push({ valor, rotulo: mesPorExtenso(`${valor}-01`) });
  }

  return lista;
}

/** "R$ 4.250,00". O CSV e a tela leem o mesmo número do mesmo jeito. */
export function emReais(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function interpretarValor(texto: string): number | null {
  const limpo = texto.replace(/[R$\s\u00a0]/gi, "").trim();
  if (!limpo) return null;

  const ultimaVirgula = limpo.lastIndexOf(",");
  const ultimoPonto = limpo.lastIndexOf(".");
  const corte = Math.max(ultimaVirgula, ultimoPonto);

  let normalizado: string;
  if (corte === -1) {
    normalizado = limpo;
  } else {
    const decimais = limpo.slice(corte + 1);
    // TRÊS DÍGITOS DEPOIS DA PONTUAÇÃO SÃO MILHAR, e não centavos: `4.250` é
    // quatro mil duzentos e cinquenta em português, e ler como 4,250 tiraria
    // três zeros do valor de uma nota sem ninguém notar.
    if (/^\d{3}$/.test(decimais)) {
      normalizado = limpo.replace(/[.,]/g, "");
    } else {
      normalizado = limpo.slice(0, corte).replace(/[.,]/g, "") + "." + decimais;
    }
  }

  if (!/^\d+(\.\d+)?$/.test(normalizado)) return null;
  const numero = Number(normalizado);
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

export type PedidoDeNota = {
  pedidoId: string;
  /** O mês de serviço, no primeiro dia — como a competência é gravada. */
  competencia: string;
  /** O dia em que o pedido saiu, que É o prazo. */
  pedidoEm: string;
  dispensado: boolean;
};

export function prazoVencido(pedido: PedidoDeNota, hojeISO: string): boolean {
  return pedido.pedidoEm < hojeISO;
}

export function fraseDoPrazo(pedido: PedidoDeNota, hojeISO: string): string {
  const dia = diaEMes(pedido.pedidoEm);
  if (pedido.pedidoEm === hojeISO) return "O prazo é hoje.";
  if (pedido.pedidoEm > hojeISO) return `O prazo é ${dia}.`;
  return `O prazo era ${dia}, o mesmo dia do pedido.`;
}

/** "2026-10-05" → "05/10". Montado do texto, nunca por `new Date(iso)`. */
export function diaEMes(iso: string): string {
  const [, mes, dia] = iso.split("-");
  return `${dia}/${mes}`;
}

export function recusadasPendentes<T extends { competencia: string }>(
  recusadas: T[],
  mesesComNotaViva: Iterable<string>,
): T[] {
  const vivos = new Set(mesesComNotaViva);
  return recusadas.filter((nota) => !vivos.has(mesDaCompetencia(nota.competencia)));
}

const ACEITAS: NfStatus[] = ["aprovada", "paga"];

function chave(nota: { user_id: string; competencia: string }): string {
  return `${nota.user_id}|${mesDaCompetencia(nota.competencia)}`;
}

type NotaParaResolver = { user_id: string; status: NfStatus; competencia: string };

/** Os pares pessoa/mês que já têm nota aceita — conferida pelo sócio, paga ou não. */
export function mesesAceitos<T extends NotaParaResolver>(notas: T[]): Set<string> {
  return new Set(notas.filter((nota) => ACEITAS.includes(nota.status)).map(chave));
}

/** A lista sem as recusadas de um mês que aquela pessoa já teve aceito. */
export function semRecusadasResolvidas<T extends NotaParaResolver>(notas: T[]): T[] {
  const aceitos = mesesAceitos(notas);
  return notas.filter((nota) => nota.status !== "recusada" || !aceitos.has(chave(nota)));
}

export const COLUNAS_DA_FILA = [
  {
    status: "enviada",
    titulo: "A conferir",
    vazio: "Nenhuma nota esperando.",
  },
  {
    status: "aprovada",
    titulo: "Aguardando pagamento",
    vazio: "Nada a transferir.",
  },
  {
    status: "recusada",
    titulo: "Recusadas",
    vazio: "Nenhuma recusada.",
  },
  {
    status: "paga",
    titulo: "Pagas",
    vazio: "Nada pago neste recorte.",
  },
] as const satisfies readonly { status: NfStatus; titulo: string; vazio: string }[];

const FALTA_NA_FILA = (Object.keys(ROTULOS_DE_NF) as NfStatus[]).filter(
  (status) => !COLUNAS_DA_FILA.some((coluna) => (coluna.status as string) === status),
);
if (FALTA_NA_FILA.length > 0) {
  throw new Error(
    `Estado de nota fiscal fora de toda coluna da fila: ${FALTA_NA_FILA.join(", ")}`,
  );
}

/** As notas de cada estado, para a fila desenhar e para a aba contar. */
export function porColunaDaFila<T extends { status: NfStatus }>(
  notas: T[],
): Record<NfStatus, T[]> {
  const mapa = { enviada: [], aprovada: [], recusada: [], paga: [] } as Record<NfStatus, T[]>;
  for (const nota of notas) mapa[nota.status].push(nota);
  return mapa;
}
