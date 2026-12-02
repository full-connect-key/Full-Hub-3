export type PastaDaMarca = {
  id: string;
  pastaPaiId: string | null;
  nome: string;
  ordem: number;
  arquivos: ArquivoDaMarca[];
};

export type ArquivoDaMarca = {
  id: string;
  nome: string;
  descricao: string | null;
  /** Nulo no link: um documento do Drive não tem tamanho a afirmar. */
  tamanho: number | null;
  /**
   * O que está GRAVADO — caminho no bucket ou endereço `https://`. É por ele
   * que `ehLinkDeFora()` decide se o botão diz "Baixar" ou "Abrir".
   */
  url: string;
  href: string | null;
  criadoEm: string;
};

/** Uma pasta de topo com as filhas dela dentro. */
export type PastaComFilhas = PastaDaMarca & { filhas: PastaDaMarca[] };

export function ehLinkDeFora(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

export function emArvore(pastas: PastaDaMarca[]): PastaComFilhas[] {
  const porOrdem = (a: PastaDaMarca, b: PastaDaMarca) =>
    a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR");

  const filhasDe = new Map<string, PastaDaMarca[]>();
  for (const pasta of pastas) {
    if (!pasta.pastaPaiId) continue;
    const lista = filhasDe.get(pasta.pastaPaiId) ?? [];
    lista.push(pasta);
    filhasDe.set(pasta.pastaPaiId, lista);
  }

  return pastas
    .filter((p) => !p.pastaPaiId)
    .sort(porOrdem)
    .map((p) => ({
      ...p,
      filhas: (filhasDe.get(p.id) ?? []).sort(porOrdem),
    }));
}

export function arquivosQueSaemCom(pasta: PastaComFilhas): number {
  return (
    pasta.arquivos.length +
    pasta.filhas.reduce((soma, f) => soma + f.arquivos.length, 0)
  );
}

/** Quantos arquivos o acervo inteiro tem — a contagem do cabeçalho da seção. */
export function totalDoAcervo(pastas: PastaDaMarca[]): number {
  return pastas.reduce((soma, p) => soma + p.arquivos.length, 0);
}

export const SECOES_DA_BIBLIOTECA = ["materiais", "marca"] as const;
export type SecaoDaBiblioteca = (typeof SECOES_DA_BIBLIOTECA)[number];

export const ROTULO_DA_SECAO: Record<SecaoDaBiblioteca, string> = {
  materiais: "Materiais aprovados",
  marca: "Arquivos da marca",
};

export function lerSecaoDaBiblioteca(valor: unknown): SecaoDaBiblioteca {
  return typeof valor === "string" &&
    (SECOES_DA_BIBLIOTECA as readonly string[]).includes(valor)
    ? (valor as SecaoDaBiblioteca)
    : "materiais";
}

export function subtituloDaBiblioteca(
  secao: SecaoDaBiblioteca,
  comoEquipe: boolean,
): string {
  if (secao === "marca") {
    return comoEquipe
      ? "O logo, os banners e o que mais a conta precisar ter à mão."
      : "O logo, os banners e o que mais você precisar ter à mão.";
  }
  return comoEquipe
    ? "Tudo o que o cliente já aprovou, guardado para baixar depois."
    : "Tudo o que você já aprovou, guardado para baixar depois.";
}
