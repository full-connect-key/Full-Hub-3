import type { ContentStatus } from "@/lib/supabase/database.types";

export type FrenteDoCronograma = "social" | "campanha" | "demanda";

export const ROTULO_DA_FRENTE: Record<FrenteDoCronograma, string> = {
  social: "Social Media",
  campanha: "Campanhas",
  demanda: "Demandas",
};

/** O que a data daquela frente significa, em português de cliente. */
export const SENTIDO_DA_DATA: Record<FrenteDoCronograma, string> = {
  social: "entregue",
  campanha: "prazo",
  demanda: "prazo",
};

export type ItemDoCronograma = {
  id: string;
  frente: FrenteDoCronograma;
  titulo: string;
  /** O contexto: a campanha, a demanda, o mês de social. */
  contexto: string | null;
  /** `yyyy-mm-dd`. Sem data o item não entra — não há célula para ele. */
  dia: string;
  status: ContentStatus;
  /** Para onde o chip leva. Relativo à base do portal, como `ItemDoPortal`. */
  caminho: string | null;
};

export const FRENTES_DO_CRONOGRAMA: FrenteDoCronograma[] = [
  "social",
  "campanha",
  "demanda",
];

export function ehFrenteDoCronograma(
  valor: string | null | undefined,
): valor is FrenteDoCronograma {
  return (
    valor === "social" || valor === "campanha" || valor === "demanda"
  );
}

export function porDiaDoCronograma(
  itens: ItemDoCronograma[],
): Map<string, ItemDoCronograma[]> {
  const mapa = new Map<string, ItemDoCronograma[]>();
  for (const item of itens) {
    const lista = mapa.get(item.dia);
    if (lista) lista.push(item);
    else mapa.set(item.dia, [item]);
  }
  // DENTRO DO DIA, A ORDEM É A DA FRENTE e depois a do título: sem ela a
  // ordem é a das três consultas, que muda conforme qual respondeu primeiro —
  // e a mesma célula sairia em ordens diferentes a cada carregamento.
  for (const lista of mapa.values()) {
    lista.sort(
      (a, b) =>
        FRENTES_DO_CRONOGRAMA.indexOf(a.frente) -
          FRENTES_DO_CRONOGRAMA.indexOf(b.frente) ||
        a.titulo.localeCompare(b.titulo, "pt-BR"),
    );
  }
  return mapa;
}

/** Quantos de cada frente, para a contagem das abas. */
export function contarPorFrente(
  itens: ItemDoCronograma[],
): Record<FrenteDoCronograma, number> {
  const conta: Record<FrenteDoCronograma, number> = {
    social: 0,
    campanha: 0,
    demanda: 0,
  };
  for (const item of itens) conta[item.frente] += 1;
  return conta;
}
