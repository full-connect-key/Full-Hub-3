
import { addDays, format, parseISO } from "date-fns";

/** De onde a linha de `holidays` veio. */
export type OrigemDoFeriado = "nacional" | "agencia";

export const ROTULOS_DE_ORIGEM: Record<OrigemDoFeriado, string> = {
  nacional: "Nacional",
  // "DA AGÊNCIA" e não "Manual" nem "Personalizado": quem lê a lista quer
  // saber de QUEM é a decisão, e não por que caminho a linha entrou. É a
  // mesma régua do selo "à mão" das demandas — a palavra diz a escolha, não o
  // mecanismo.
  agencia: "Da agência",
};

export function ehOrigemDeFeriado(valor: string): valor is OrigemDoFeriado {
  return valor === "nacional" || valor === "agencia";
}

export function rotuloDaOrigem(valor: string): string {
  return ehOrigemDeFeriado(valor) ? ROTULOS_DE_ORIGEM[valor] : valor;
}

/** Uma emenda que o produto sugere, derivada de um feriado que já existe. */
export type EmendaSugerida = {
  /** O dia da emenda, `yyyy-MM-dd`. */
  data: string;
  /** O nome sugerido, já pronto para o campo. */
  nome: string;
  /** O feriado que a motivou — é ele que explica a sugestão. */
  porCausaDe: { data: string; nome: string };
};

export function emendasSugeridas(
  feriados: { data: string; nome: string }[],
): EmendaSugerida[] {
  const existentes = new Set(feriados.map((f) => f.data));
  const sugestoes: EmendaSugerida[] = [];
  const vistos = new Set<string>();

  for (const feriado of feriados) {
    const dia = parseISO(feriado.data);
    if (Number.isNaN(dia.getTime())) continue;

    const semana = dia.getDay();
    // Terça → a segunda antes. Quinta → a sexta depois.
    const passo = semana === 2 ? -1 : semana === 4 ? 1 : 0;
    if (passo === 0) continue;

    const alvo = format(addDays(dia, passo), "yyyy-MM-dd");
    if (existentes.has(alvo) || vistos.has(alvo)) continue;
    vistos.add(alvo);

    sugestoes.push({
      data: alvo,
      // O NOME JÁ VEM PRONTO e cita o feriado, porque é ele que explica por
      // que a casa fecha naquele dia. Um "Emenda" sozinho na grade do Day Off,
      // seis meses depois, não diz de quê.
      nome: `Emenda de ${feriado.nome}`,
      porCausaDe: { data: feriado.data, nome: feriado.nome },
    });
  }

  return sugestoes.sort((a, b) => a.data.localeCompare(b.data));
}
