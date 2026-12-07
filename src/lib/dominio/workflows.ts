import type { EtapaAplicada } from "@/lib/dados/workflows";

export const TETO_DE_PECAS = 200;

export const DIAS_DA_SEMANA = [
  { valor: 0, curto: "Dom", longo: "Domingo" },
  { valor: 1, curto: "Seg", longo: "Segunda" },
  { valor: 2, curto: "Ter", longo: "Terça" },
  { valor: 3, curto: "Qua", longo: "Quarta" },
  { valor: 4, curto: "Qui", longo: "Quinta" },
  { valor: 5, curto: "Sex", longo: "Sexta" },
  { valor: 6, curto: "Sáb", longo: "Sábado" },
] as const;

/** Os dias marcados, em ordem de semana e sem repetição. */
export function diasOrdenados(dias: readonly number[]): number[] {
  return [...new Set(dias)].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
}

/** "Seg, Ter, Qui e Sex" — a lista por extenso, curta, para um rótulo. */
export function rotuloDosDias(dias: readonly number[]): string {
  const nomes = diasOrdenados(dias).map((d) => DIAS_DA_SEMANA[d].curto);
  if (nomes.length === 0) return "";
  if (nomes.length === 1) return nomes[0];
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

export function diasDeDisparo(
  inicio: string,
  dias: readonly number[],
  quantos: number,
): string[] {
  const marcados = diasOrdenados(dias);
  if (marcados.length === 0 || quantos < 1) return [];

  const datas: string[] = [];
  const teto = 7 * quantos + 7;
  const d = new Date(`${inicio}T12:00:00Z`);

  for (let passo = 0; passo < teto && datas.length < quantos; passo += 1) {
    if (marcados.includes(d.getUTCDay())) datas.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }

  return datas;
}

export function nomeDoDisparo(data: string): string {
  const dia = new Date(`${data}T12:00:00Z`).getUTCDay();
  return `${DIAS_DA_SEMANA[dia].longo}, ${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

export type EtapaComQuantidade = EtapaAplicada & {
  quantidade: number;
  dias: number[];
};

export type PecasPorEtapa = Record<number, number>;

export type EtapaQueMultiplica = {
  ordem: number;
  nome: string;
  quantidade: number;
  dias: number[];
};

export function pecasDaEtapa(
  ordem: number,
  doModelo: number,
  escolhidas?: PecasPorEtapa | null,
): number {
  const escolhida = escolhidas?.[ordem];
  if (escolhida === undefined || !Number.isFinite(escolhida)) return doModelo;
  return Math.min(TETO_DE_PECAS, Math.max(1, Math.trunc(escolhida)));
}

export function expandirQuantidades(
  etapas: EtapaComQuantidade[],
  dataInicio: string,
): EtapaAplicada[] {
  const pecas = etapas.map((etapa) => (etapa.quantidade > 1 ? etapa.quantidade : 0));

  // A POSIÇÃO NOVA DE CADA ETAPA, antes de emitir qualquer linha: o ponteiro
  // de uma etapa pode apontar para outra que vem depois dela na lista — o pai
  // nunca, mas a dependência nem sempre —, então o mapa inteiro precisa estar
  // pronto antes do primeiro remapeamento.
  const novaPosicao = new Map<number, number>();
  let proxima = 1;
  etapas.forEach((_, indice) => {
    novaPosicao.set(indice + 1, proxima);
    proxima += 1 + pecas[indice];
  });

  const remapear = (posicao: number | null): number | null =>
    posicao === null ? null : (novaPosicao.get(posicao) ?? null);

  return etapas.flatMap((etapa, indice) => {
    const quantas = pecas[indice];
    const mae: EtapaAplicada = {
      ...etapa,
      parent_de: remapear(etapa.parent_de),
      depende_de: remapear(etapa.depende_de),
    };

    if (quantas === 0) return [mae];

    const minhaPosicao = novaPosicao.get(indice + 1) as number;
    const datas =
      etapa.dias.length > 0
        ? diasDeDisparo(etapa.prazo ?? dataInicio, etapa.dias, quantas)
        : [];

    return [
      {
        ...mae,
        // A APROVAÇÃO SAI DA MÃE porque ela viaja para as peças, e porque o
        // banco recusaria a filha de uma etapa que pede aval.
        requer_aprovacao: false,
        tipo_aprovacao: null,
      },
      ...Array.from({ length: quantas }, (_, i): EtapaAplicada => {
        // A DATA DESTA PEÇA, quando a etapa tem dias marcados. `datas` tem
        // exatamente `quantas` entradas quando há dia marcado, então o `??` só
        // alcança a etapa sem calendário — e ali o nome numerado é o certo.
        const data = datas[i] ?? null;
        return {
          ...etapa,
          titulo: data !== null ? nomeDoDisparo(data) : `${etapa.titulo} ${i + 1}`,
          prazo: data ?? etapa.prazo,
          parent_de: minhaPosicao,
          // A PEÇA NÃO HERDA A DEPENDÊNCIA, e não tem como herdar: a mãe não
          // entra em dependência nenhuma (0140 recusa no modelo), então aqui
          // ela já é nula. A linha fica escrita para quem vier depois não a
          // reintroduzir por simetria.
          depende_de: null,
        };
      }),
    ];
  });
}

export function etapasQueMultiplicam<T extends { quantidade: number }>(
  etapas: T[],
): T[] {
  return etapas.filter((etapa) => etapa.quantidade > 1);
}

