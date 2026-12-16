export type FamiliaDeArquivo =
  | "imagem"
  | "documento"
  | "criacao"
  | "video"
  | "outro";

export const FAMILIAS: readonly FamiliaDeArquivo[] = [
  "imagem",
  "documento",
  "criacao",
  "video",
  "outro",
] as const;

export const EXTENSOES_DA_FAMILIA: Record<
  FamiliaDeArquivo,
  readonly string[]
> = {
  imagem: ["jpg", "jpeg", "png"],
  documento: ["pdf"],
  criacao: ["psd", "ai"],
  video: ["mp4", "mov", "webm"],
  // VAZIO DE PROPÓSITO, e é o que faz `familiaDoArquivo` cair aqui por
  // exclusão: `outro` é o complemento dos quatro, não uma lista. Uma lista
  // aqui seria a enumeração que esta família existe para não precisar.
  outro: [],
};

export const TETO_DA_FAMILIA: Record<FamiliaDeArquivo, number> = {
  imagem: 50 * 1024 * 1024,
  documento: 50 * 1024 * 1024,
  criacao: 300 * 1024 * 1024,
  video: 500 * 1024 * 1024,
  // O MESMO TETO DA CRIAÇÃO, porque é dela que `outro` é vizinho: o `.zip` de
  // exemplos e o `.indd` da revista são arquivo de trabalho, e o teto deles é
  // o do PSD. Dar-lhe o teto do vídeo abriria 500 MB para um tipo sobre o
  // qual o produto não sabe nada.
  outro: 300 * 1024 * 1024,
};

/** O maior teto de todas as famílias — é ele que o bucket carrega (0120). */
export const TETO_DO_BUCKET = Math.max(...Object.values(TETO_DA_FAMILIA));

const ROTULO: Record<FamiliaDeArquivo, string> = {
  imagem: "imagem",
  documento: "documento",
  criacao: "arquivo de criação",
  video: "vídeo",
  outro: "arquivo",
};

export function rotuloDaFamilia(familia: FamiliaDeArquivo): string {
  return ROTULO[familia];
}

/** A extensão, em minúscula e sem o ponto. Sem extensão, string vazia. */
export function extensaoDe(nome: string): string {
  const limpo = nome.split(/[?#]/)[0];
  const pedacos = limpo.split(".");
  if (pedacos.length < 2) return "";
  return (pedacos.pop() ?? "").toLowerCase();
}

export function familiaDoArquivo(
  nome: string | null | undefined,
): FamiliaDeArquivo | null {
  if (!nome) return null;
  const extensao = extensaoDe(nome);
  if (!extensao) return null;
  for (const familia of FAMILIAS) {
    if (EXTENSOES_DA_FAMILIA[familia].includes(extensao)) return familia;
  }
  // POR EXCLUSÃO, e é o que faz `outro` não precisar de lista. `null` aqui
  // ficou sendo só "sem extensão" — o único arquivo sobre o qual o produto
  // não tem o que dizer.
  return "outro";
}

export function formatoDoArquivo(
  nome: string | null | undefined,
): string | null {
  const extensao = extensaoDe(nome ?? "");
  if (!extensao) return null;
  return (extensao === "jpeg" ? "jpg" : extensao).toUpperCase();
}

export function atributoAccept(
  familias: readonly FamiliaDeArquivo[],
): string {
  // `outro` ZERA O ATRIBUTO, e é a razão de ele existir: com a lista dos nove
  // ali, o seletor do sistema ESCONDE o `.zip` que a tela aceita — e quem o
  // procura conclui que não pode subi-lo. Atributo vazio abre em "Todos os
  // arquivos", que é o comportamento de hoje nas duas telas que o aceitam.
  if (familias.includes("outro")) return "";
  return familias
    .flatMap((familia) => EXTENSOES_DA_FAMILIA[familia].map((e) => `.${e}`))
    .join(",");
}

export function pesoLegivel(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb.toFixed(gb < 10 ? 1 : 0).replace(".", ",")} GB`;
  }
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb < 10 ? mb.toFixed(1).replace(".", ",") : Math.round(mb)} MB`;
  }
  // Abaixo de um megabyte o decimal não informa nada — "47,3 KB" e "47 KB"
  // respondem a mesma pergunta, e o arredondado cabe na linha estreita.
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export type RecusaDeArquivo = { ok: false; motivo: string } | { ok: true };

export function conferirArquivo(
  arquivo: { name: string; size: number },
  familias: readonly FamiliaDeArquivo[],
): RecusaDeArquivo {
  const familia = familiaDoArquivo(arquivo.name);

  // SEM EXTENSÃO É O ÚNICO CASO SEM FAMÍLIA, depois de `outro` existir — e ele
  // é recusado em toda tela: é pela extensão que o produto sabe o que o
  // arquivo é, e um arquivo sem ela não tem teto, nem prévia, nem formato para
  // a Biblioteca filtrar.
  if (familia === null) {
    return {
      ok: false,
      motivo: `“${arquivo.name}” está sem extensão, e é por ela que o Full Hub sabe o que o arquivo é.`,
    };
  }

  if (!familias.includes(familia)) {
    const extensao = extensaoDe(arquivo.name);
    return {
      ok: false,
      motivo:
        familia === "outro"
          ? `Esta tela não aceita arquivo .${extensao}. Aqui entram ${listar(familias)}.`
          : `${rotuloDaFamilia(familia).replace(/^./, (c) => c.toUpperCase())} não entra aqui. Esta tela aceita ${listar(familias)}.`,
    };
  }

  if (arquivo.size > TETO_DA_FAMILIA[familia]) {
    return {
      ok: false,
      motivo: `“${arquivo.name}” tem ${pesoLegivel(arquivo.size)}, e o limite de ${rotuloDaFamilia(familia)} é ${pesoLegivel(TETO_DA_FAMILIA[familia])}.`,
    };
  }

  if (arquivo.size === 0) {
    return {
      ok: false,
      motivo: `“${arquivo.name}” está vazio — o arquivo não chegou inteiro do lugar de onde veio.`,
    };
  }

  return { ok: true };
}

/** "imagem, PDF ou vídeo" — a lista de famílias por extenso, para a frase. */
function listar(familias: readonly FamiliaDeArquivo[]): string {
  const nomes = familias.map((f) =>
    f === "documento"
      ? "PDF"
      : f === "criacao"
        ? "PSD e AI"
        : f === "imagem"
          ? "JPG e PNG"
          : f === "video"
            ? "MP4, MOV e WEBM"
            : "os arquivos de trabalho da entrega",
  );
  if (nomes.length <= 1) return nomes[0] ?? "nada";
  return `${nomes.slice(0, -1).join(", ")} ou ${nomes.at(-1)}`;
}

for (const familia of FAMILIAS) {
  // `outro` NÃO ENTRA NA PRIMEIRA PERGUNTA, e a exceção é a definição dela:
  // ela é o complemento dos quatro, então uma lista ali seria o contrário do
  // que ela faz.
  if (familia !== "outro" && !EXTENSOES_DA_FAMILIA[familia]?.length) {
    throw new Error(`[arquivos] a família ${familia} está sem extensão nenhuma`);
  }
  if (!TETO_DA_FAMILIA[familia]) {
    throw new Error(`[arquivos] a família ${familia} está sem teto`);
  }
}

/**
 * O ENDEREÇO É DE UM VÍDEO? Pela extensão do caminho, ignorando o que vem
 * depois de `?` (a assinatura). É o que faz o slide de vídeo de um carrossel
 * ser desenhado com `<video>` e não como imagem quebrada.
 */
export function enderecoEDeVideo(endereco: string | null | undefined): boolean {
  if (!endereco) return false;
  const caminho = endereco.split(/[?#]/)[0] ?? "";
  return /\.(mp4|mov|webm|m4v)$/i.test(caminho);
}
