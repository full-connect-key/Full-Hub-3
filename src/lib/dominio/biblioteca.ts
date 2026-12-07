import { formatoDoArquivo } from "@/lib/dominio/arquivos";
import {
  ehFrenteDoCronograma,
  FRENTES_DO_CRONOGRAMA,
  type FrenteDoCronograma,
} from "@/lib/dominio/cronograma";

export type ArquivoDaBiblioteca = {
  /** `tipo-conteudoId` — a MESMA chave que `vertenteDosMateriais()` devolve. */
  id: string;
  frente: FrenteDoCronograma;
  clienteId: string;
  vertenteId: string | null;
  titulo: string;
  /** A campanha, a demanda, as redes. */
  contexto: string | null;
  pasta: string;
  /** Quando a agência enviou. Não é a data da aprovação — ela não viaja. */
  enviadoEm: string | null;
  /** Já assinada, quando existe. */
  miniatura: string | null;
  /** Onde o material abre, quando ele tem tela própria. */
  caminho: string | null;
  arquivo: { href: string; nome: string } | null;
};

/** O que a busca compara: título e contexto, sem acento e sem caixa. */
export function combinaComBusca(
  arquivo: ArquivoDaBiblioteca,
  termo: string,
): boolean {
  const limpo = semAcento(termo.trim());
  if (!limpo) return true;
  return semAcento(`${arquivo.titulo} ${arquivo.contexto ?? ""}`).includes(
    limpo,
  );
}

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** O chip de quem não tem vertente. Não é id de nada — ver `SEM_VERTENTE`. */
export const SEM_VERTENTE = "sem-vertente";

export type FiltrosDaBiblioteca = {
  busca: string;
  /** O id da vertente, `SEM_VERTENTE`, ou `null` para todos os materiais. */
  vertente: string | null;
  frente: FrenteDoCronograma | null;
  /** `YYYY-MM`, ou `null` para qualquer data. */
  mes: string | null;
  formato: string | null;
  /** A pasta aberta (`ArquivoDaBiblioteca.pasta`), ou `null` para a lista de pastas. */
  pasta: string | null;
};

export function combinaComFiltros(
  arquivo: ArquivoDaBiblioteca,
  filtros: FiltrosDaBiblioteca,
): boolean {
  if (!combinaComBusca(arquivo, filtros.busca)) return false;

  if (filtros.pasta && arquivo.pasta !== filtros.pasta) return false;

  if (filtros.vertente === SEM_VERTENTE) {
    if (arquivo.vertenteId !== null) return false;
  } else if (filtros.vertente && arquivo.vertenteId !== filtros.vertente) {
    return false;
  }

  if (filtros.frente && arquivo.frente !== filtros.frente) return false;

  if (filtros.mes && mesDoArquivo(arquivo) !== filtros.mes) return false;

  // SEM ARQUIVO SAI DE QUALQUER FORMATO ESCOLHIDO, pela mesma razão do mês: o
  // post não tem download por decisão escrita, e um material sem arquivo não
  // tem formato que se possa afirmar. Deixá-lo passar em todos seria o recorte
  // que deixa passar o que não sabe classificar.
  if (filtros.formato && formatoDoMaterial(arquivo) !== filtros.formato) {
    return false;
  }

  return true;
}

export function formatoDoMaterial(
  arquivo: ArquivoDaBiblioteca,
): string | null {
  return arquivo.arquivo
    ? formatoDoArquivo(arquivo.arquivo.nome) ??
        formatoDoArquivo(arquivo.arquivo.href)
    : null;
}

/** `YYYY-MM` do envio, ou `null` quando ele não tem data. */
export function mesDoArquivo(arquivo: ArquivoDaBiblioteca): string | null {
  return arquivo.enviadoEm ? arquivo.enviadoEm.slice(0, 7) : null;
}

export function opcoesDaBiblioteca(
  arquivos: ArquivoDaBiblioteca[],
  filtros: FiltrosDaBiblioteca,
): {
  porVertente: Record<string, number>;
  frentes: FrenteDoCronograma[];
  meses: string[];
  formatos: string[];
} {
  const semA = (dimensao: keyof FiltrosDaBiblioteca) =>
    arquivos.filter((a) =>
      combinaComFiltros(a, { ...filtros, [dimensao]: null }),
    );

  const paraVertente = semA("vertente");
  const porVertente: Record<string, number> = {};
  for (const a of paraVertente) {
    const chave = a.vertenteId ?? SEM_VERTENTE;
    porVertente[chave] = (porVertente[chave] ?? 0) + 1;
  }

  const comFrente = new Set(semA("frente").map((a) => a.frente));
  if (filtros.frente) comFrente.add(filtros.frente);

  const comMes = new Set<string>();
  for (const a of semA("mes")) {
    const mes = mesDoArquivo(a);
    if (mes) comMes.add(mes);
  }
  if (filtros.mes) comMes.add(filtros.mes);

  const comFormato = new Set<string>();
  for (const a of semA("formato")) {
    const formato = formatoDoMaterial(a);
    if (formato) comFormato.add(formato);
  }
  if (filtros.formato) comFormato.add(filtros.formato);

  return {
    porVertente,
    frentes: FRENTES_DO_CRONOGRAMA.filter((f) => comFrente.has(f)),
    // Do mais novo para o mais antigo, e só os que TÊM material: um seletor
    // com onze meses vazios é a aba que nunca tem nada dentro.
    meses: [...comMes].sort().reverse(),
    // ALFABÉTICO, e só os que o recorte tem: num acervo sem arquivo nenhum a
    // lista sai vazia e o seletor não é desenhado — que é o que faz este
    // filtro poder existir sem a ressalva que o deixou de fora da 0119.
    formatos: [...comFormato].sort(),
  };
}

export function empresaUnicaDoAcervo(
  arquivos: ArquivoDaBiblioteca[],
): string | null {
  const empresas = new Set(arquivos.map((a) => a.clienteId));
  return empresas.size === 1 ? [...empresas][0] : null;
}

export function lerFiltrosDaBiblioteca(params: {
  [chave: string]: string | string[] | undefined;
}): FiltrosDaBiblioteca {
  const texto = (chave: string): string | null => {
    const valor = params[chave];
    return typeof valor === "string" && valor.trim() ? valor : null;
  };

  const frente = texto("frente");
  const mes = texto("mes");

  const formato = texto("formato");

  return {
    busca: texto("busca") ?? "",
    pasta: texto("pasta"),
    vertente: texto("vertente"),
    // CAIXA ALTA, porque é a forma que `formatoDoArquivo()` devolve: um
    // `?formato=pdf` de um link escrito à mão casaria com nada, e a grade
    // sairia vazia sem a pessoa ter como explicar.
    formato: formato ? formato.toUpperCase() : null,
    frente: ehFrenteDoCronograma(frente) ? frente : null,
    // `YYYY-MM` e nada mais: sem a forma conferida, um `?mes=outubro` sai da
    // comparação como um mês que nenhum material tem — uma grade vazia que a
    // pessoa não tem como explicar.
    mes: mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : null,
  };
}

/** Uma pasta da biblioteca: o nome, a frente, quantos materiais e a capa. */
export type PastaDaBiblioteca = {
  nome: string;
  frente: FrenteDoCronograma;
  quantidade: number;
  capa: string | null;
  /** O envio mais recente, para ordenar (as mais novas primeiro). */
  recente: string;
};

export function pastasDaBiblioteca(
  arquivos: ArquivoDaBiblioteca[],
): PastaDaBiblioteca[] {
  const mapa = new Map<string, PastaDaBiblioteca>();
  for (const a of arquivos) {
    const atual = mapa.get(a.pasta);
    const quando = a.enviadoEm ?? "";
    if (!atual) {
      mapa.set(a.pasta, {
        nome: a.pasta,
        frente: a.frente,
        quantidade: 1,
        capa: a.miniatura,
        recente: quando,
      });
    } else {
      atual.quantidade += 1;
      if (!atual.capa && a.miniatura) atual.capa = a.miniatura;
      if (quando > atual.recente) atual.recente = quando;
    }
  }
  return [...mapa.values()].sort((x, y) =>
    y.recente.localeCompare(x.recente) || x.nome.localeCompare(y.nome, "pt-BR"),
  );
}

/** Algum filtro escolhido? Sem nenhum, a tela mostra as pastas. */
export function temFiltroNaBiblioteca(filtros: FiltrosDaBiblioteca): boolean {
  return Boolean(
    filtros.busca.trim() ||
      filtros.pasta ||
      filtros.vertente ||
      filtros.frente ||
      filtros.mes ||
      filtros.formato,
  );
}
