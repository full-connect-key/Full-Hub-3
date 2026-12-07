export const TIPOS_DA_BUSCA = [
  "demanda",
  "etapa",
  "cliente",
  "pessoa",
  "campanha",
  "post",
  "equipamento",
  "pedido",
  "academy",
] as const;

export type TipoDaBusca = (typeof TIPOS_DA_BUSCA)[number];

export type ResultadoDaBusca = {
  tipo: TipoDaBusca;
  id: string;
  titulo: string;
  /** A linhagem: o cliente da demanda, `Cliente · Demanda` da etapa, o cargo. */
  contexto: string | null;
  caminho: string;
  /** "Rascunho", "Desligada", "Desativado" — só a exceção carrega um. */
  selo: string | null;
  /** Onde o termo casou no nome. 1 é começo, e é o que ordena o grupo. */
  posicao: number;
  /** Quantos casaram no tipo, ANTES do corte. É o que diz o que sobrou. */
  total: number;
};

export type GrupoDaBusca = {
  tipo: TipoDaBusca;
  rotulo: string;
  itens: ResultadoDaBusca[];
  /** Quantos ficaram fora do corte. Zero quando o grupo está inteiro. */
  sobraram: number;
};

export const ROTULOS_DA_BUSCA: Record<TipoDaBusca, string> = {
  demanda: "Demandas",
  etapa: "Etapas",
  cliente: "Clientes",
  pessoa: "Equipe",
  campanha: "Campanhas",
  post: "Social Media",
  equipamento: "Equipamentos",
  pedido: "Pedidos do cliente",
  academy: "Acervo",
};

export const ORDEM_DOS_GRUPOS: readonly TipoDaBusca[] = [
  "demanda",
  "etapa",
  "cliente",
  "pessoa",
  "campanha",
  "post",
  "equipamento",
  "pedido",
  "academy",
] as const;

export const MINIMO_PARA_BUSCAR = 2;

/** Quantos por grupo. O `total` da consulta é o que diz quantos sobraram. */
export const POR_GRUPO = 6;

export function agruparBusca(linhas: ResultadoDaBusca[]): GrupoDaBusca[] {
  const porTipo = new Map<TipoDaBusca, ResultadoDaBusca[]>();
  for (const linha of linhas) {
    const atual = porTipo.get(linha.tipo) ?? [];
    atual.push(linha);
    porTipo.set(linha.tipo, atual);
  }

  const grupos: GrupoDaBusca[] = [];
  for (const tipo of ORDEM_DOS_GRUPOS) {
    const itens = porTipo.get(tipo);
    if (!itens || itens.length === 0) continue;
    grupos.push({
      tipo,
      rotulo: ROTULOS_DA_BUSCA[tipo],
      itens,
      sobraram: Math.max(0, (itens[0]?.total ?? 0) - itens.length),
    });
  }
  return grupos;
}

/** Quantas linhas a paleta vai desenhar, para o anúncio acessível. */
export function totalNaPaleta(grupos: GrupoDaBusca[]): number {
  return grupos.reduce((soma, grupo) => soma + grupo.itens.length, 0);
}

for (const tipo of TIPOS_DA_BUSCA) {
  if (!ORDEM_DOS_GRUPOS.includes(tipo)) {
    throw new Error(
      `O tipo de busca "${tipo}" ficou fora de ORDEM_DOS_GRUPOS — ele não apareceria na paleta.`,
    );
  }
  if (!ROTULOS_DA_BUSCA[tipo]) {
    throw new Error(`O tipo de busca "${tipo}" ficou sem rótulo.`);
  }
}
