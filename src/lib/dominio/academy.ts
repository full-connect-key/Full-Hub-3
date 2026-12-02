import type {
  AcademyAulaTipo,
  AcademyTipo,
} from "@/lib/supabase/database.types";

export const TIPOS_DO_ACERVO: AcademyTipo[] = ["playbook", "ebook", "curso"];

export const ROTULOS_DE_TIPO: Record<AcademyTipo, string> = {
  playbook: "Playbook",
  ebook: "E-book",
  curso: "Curso",
};

export const EXPLICACAO_DO_TIPO: Record<AcademyTipo, string> = {
  playbook: "O jeito Full de fazer. Versionado, para consultar sempre.",
  ebook: "Material da agência, para ler de ponta a ponta.",
  curso: "Formação em módulos e aulas, com o seu andamento.",
};

export const BUCKET_DO_ACERVO = "academy-arquivos";

const SERVICOS_POR_HOST: { teste: RegExp; nome: string }[] = [
  { teste: /^docs\.google\.com\/document/, nome: "Google Docs" },
  { teste: /^docs\.google\.com\/spreadsheets/, nome: "Google Sheets" },
  { teste: /^docs\.google\.com\/presentation/, nome: "Google Slides" },
  { teste: /^docs\.google\.com\/forms/, nome: "Google Forms" },
  { teste: /^drive\.google\.com/, nome: "Google Drive" },
  { teste: /^(www\.)?figma\.com/, nome: "Figma" },
  { teste: /^(www\.)?canva\.com/, nome: "Canva" },
];

export function servicoDoLink(url: string): string | null {
  let endereco: URL;
  try {
    endereco = new URL(url);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(endereco.protocol)) return null;

  const alvo = `${endereco.hostname}${endereco.pathname}`;
  const conhecido = SERVICOS_POR_HOST.find((s) => s.teste.test(alvo));
  if (conhecido) return conhecido.nome;

  return endereco.hostname.replace(/^www\./, "") || null;
}

/** Dá para gravar isto em `academy_arquivos.url` como link? */
export function ehEnderecoDeFora(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

export const TIPOS_DE_AULA: AcademyAulaTipo[] = [
  "video",
  "texto",
  "pdf",
  "link",
  "exercicio",
];

export const ROTULOS_DE_AULA: Record<AcademyAulaTipo, string> = {
  video: "Vídeo",
  texto: "Texto",
  pdf: "PDF",
  link: "Link",
  exercicio: "Exercício",
};

export type ModoDeAbrir = "embutido" | "visualizador" | "aqui" | "fora";

export function modoDeAbrir(
  tipo: AcademyAulaTipo,
  url: string | null,
): ModoDeAbrir {
  if (tipo === "texto" || tipo === "exercicio") return "aqui";
  if (tipo === "pdf") return "visualizador";
  if (tipo === "video")
    return url && ehVideoEmbutivel(url) ? "embutido" : "fora";
  return "fora";
}

/** Só YouTube e Vimeo: são os dois que a agência usa, e os dois com endereço
 *  de incorporação estável. Qualquer outro abre fora, que sempre funciona. */
export function ehVideoEmbutivel(url: string): boolean {
  return /(?:youtube\.com|youtu\.be|vimeo\.com)/i.test(url);
}

export function enderecoDeIncorporacao(url: string): string | null {
  const youtube = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/,
  );
  if (youtube) return `https://www.youtube.com/embed/${youtube[1]}`;

  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;

  return null;
}

export const ESTADOS_DO_ITEM = [
  "nao_iniciado",
  "em_andamento",
  "releitura",
  "concluido",
] as const;

export type EstadoDoItem = (typeof ESTADOS_DO_ITEM)[number];

export const ROTULOS_DE_ESTADO: Record<EstadoDoItem, string> = {
  nao_iniciado: "Não iniciado",
  em_andamento: "Em andamento",
  releitura: "Mudou — releia",
  concluido: "Concluído",
};

export const TOM_DO_ESTADO: Record<
  EstadoDoItem,
  "neutro" | "acao" | "atencao" | "sucesso"
> = {
  nao_iniciado: "neutro",
  em_andamento: "acao",
  releitura: "atencao",
  concluido: "sucesso",
};

/** Valor vindo do banco como `text`, estreitado para o tipo da tela. Um valor
 *  que a tela não conhece cai em `nao_iniciado` em vez de quebrar a página: é
 *  um cartão sem selo, não um 500. */
export function ehEstadoDoItem(valor: string | null | undefined): EstadoDoItem {
  return (ESTADOS_DO_ITEM as readonly string[]).includes(valor ?? "")
    ? (valor as EstadoDoItem)
    : "nao_iniciado";
}

export function estadoDoPlaybook(
  versaoConfirmada: number | null,
  versaoDeReleitura: number | null,
): EstadoDoItem {
  if (versaoConfirmada === null) return "nao_iniciado";
  if (versaoDeReleitura !== null && versaoConfirmada < versaoDeReleitura) {
    return "releitura";
  }
  return "concluido";
}

/** O estado de um CURSO: zero aulas não nasce concluído. Zero de zero é "todas
 *  vistas" em qualquer conta ingênua, e um curso recém-aberto apareceria como
 *  feito — é o `count(*) = 0` da campanha que se finaliza sozinha (0051). */
export function estadoDoCurso(vistas: number, total: number): EstadoDoItem {
  if (total <= 0) return "nao_iniciado";
  if (vistas >= total) return "concluido";
  if (vistas > 0) return "em_andamento";
  return "nao_iniciado";
}

/** Item sem aula dá 0%, e não 100%. Dividir por zero daria `NaN`, que a barra
 *  renderizaria como largura inválida — e "100% de nada" também não é
 *  verdade. */
export function percentual(vistas: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((vistas / total) * 100);
}

export function duracaoSomada(minutos: (number | null)[]): number | null {
  const informados = minutos.filter(
    (m): m is number => typeof m === "number" && m > 0,
  );
  if (informados.length === 0) return null;
  return informados.reduce((total, m) => total + m, 0);
}

export function slugDoTitulo(titulo: string): string {
  return titulo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export const MINIMO_PARA_BUSCAR = 2;

/** Sem acento e sem caixa, do mesmo jeito dos dois lados. É `sem_acento()` do
 *  Postgres escrito em JavaScript — e aqui ele dobra pelo Unicode, que é o que
 *  o `grep -i` do `check:cores` não fazia e custou um CI vermelho. */
export function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function trechoDoCasamento(
  texto: string | null,
  termo: string,
  tamanho = 160,
): string | null {
  if (!texto || termo.length < MINIMO_PARA_BUSCAR) return null;
  const onde = semAcento(texto).indexOf(semAcento(termo));
  if (onde < 0) return null;

  const margem = Math.floor((tamanho - termo.length) / 2);
  const comeco = Math.max(0, onde - margem);
  const fim = Math.min(texto.length, onde + termo.length + margem);

  return (
    (comeco > 0 ? "…" : "") +
    texto.slice(comeco, fim).trim() +
    (fim < texto.length ? "…" : "")
  );
}

export const RECORTES_DO_ACERVO = [
  "tudo",
  "para_voce",
  "em_andamento",
  "concluidos",
] as const;

export type RecorteDoAcervo = (typeof RECORTES_DO_ACERVO)[number];

export const ROTULOS_DE_RECORTE: Record<RecorteDoAcervo, string> = {
  tudo: "Tudo",
  para_voce: "Para você",
  em_andamento: "Em andamento",
  concluidos: "Concluídos",
};

export const PLURAL_DO_TIPO: Record<AcademyTipo, string> = {
  playbook: "Playbooks",
  ebook: "E-books",
  curso: "Cursos",
};

export type FiltrosDoAcervo = {
  recorte: RecorteDoAcervo;
  /** Vazio quer dizer TODOS, e não "nenhum": é o estado de repouso da linha. */
  formatos: AcademyTipo[];
  categoria: string | null;
  busca: string;
};

export function lerFiltrosDoAcervo(params: {
  filtro?: string | string[];
  formato?: string | string[];
  categoria?: string | string[];
  q?: string | string[];
}): FiltrosDoAcervo {
  const filtro = umaString(params.filtro);
  const formato = umaString(params.formato);

  // A COMPATIBILIDADE É SÓ QUANDO `?formato=` NÃO VEIO: com os dois na URL,
  // quem manda é o parâmetro novo — senão um link antigo acrescentaria um
  // formato que a pessoa acabou de desmarcar na tela.
  const doLinkAntigo =
    formato === null && filtro !== null && ehTipoDoAcervo(filtro)
      ? [filtro]
      : [];

  return {
    recorte:
      filtro !== null && (RECORTES_DO_ACERVO as readonly string[]).includes(filtro)
        ? (filtro as RecorteDoAcervo)
        : "tudo",
    formatos: doLinkAntigo.length > 0 ? doLinkAntigo : lerFormatos(formato),
    categoria: umaString(params.categoria),
    busca: umaString(params.q) ?? "",
  };
}

function umaString(valor: string | string[] | undefined): string | null {
  const texto = Array.isArray(valor) ? valor[0] : valor;
  return typeof texto === "string" && texto !== "" ? texto : null;
}

function ehTipoDoAcervo(valor: string): valor is AcademyTipo {
  return (TIPOS_DO_ACERVO as readonly string[]).includes(valor);
}

export function lerFormatos(valor: string | null): AcademyTipo[] {
  if (valor === null) return [];
  const pedidos = new Set(valor.split(",").map((parte) => parte.trim()));
  return TIPOS_DO_ACERVO.filter((tipo) => pedidos.has(tipo));
}

/** O inverso, para a tela escrever de volta na URL. Vazio vira `null`, que é o
 *  que faz o parâmetro SAIR do endereço em vez de ficar como `?formato=`. */
export function escreverFormatos(formatos: AcademyTipo[]): string | null {
  const emOrdem = TIPOS_DO_ACERVO.filter((tipo) => formatos.includes(tipo));
  return emOrdem.length > 0 ? emOrdem.join(",") : null;
}

export function combinaComRecorte(
  recorte: RecorteDoAcervo,
  estado: EstadoDoItem,
  obrigatorio: boolean,
): boolean {
  if (recorte === "tudo") return true;
  if (recorte === "para_voce") return obrigatorio || estado === "releitura";
  if (recorte === "em_andamento")
    return estado === "em_andamento" || estado === "releitura";
  return estado === "concluido";
}

export function combinaComFiltrosDoAcervo(
  item: {
    tipo: AcademyTipo;
    estado: EstadoDoItem;
    obrigatorio: boolean;
    categoria: string | null;
    titulo: string;
    resumo: string | null;
    tags: string[];
  },
  filtros: FiltrosDoAcervo,
): boolean {
  if (!combinaComRecorte(filtros.recorte, item.estado, item.obrigatorio))
    return false;

  // VAZIO QUER DIZER TODOS, e é o que faz o estado de repouso da linha de
  // chips não esconder nada.
  if (filtros.formatos.length > 0 && !filtros.formatos.includes(item.tipo))
    return false;

  if (filtros.categoria !== null && item.categoria !== filtros.categoria)
    return false;

  if (filtros.busca.length < MINIMO_PARA_BUSCAR) return true;

  const alvo = semAcento(filtros.busca);
  return (
    semAcento(item.titulo).includes(alvo) ||
    semAcento(item.resumo ?? "").includes(alvo) ||
    item.tags.some((etiqueta) => semAcento(etiqueta).includes(alvo))
  );
}

/** Algum refinamento ativo? É ele que decide se a linha da contagem e o
 *  "Limpar" existem — pinta-se a exceção, e o repouso é não ter nenhum. */
export function algumFiltroAtivo(filtros: FiltrosDoAcervo): boolean {
  return (
    filtros.recorte !== "tudo" ||
    filtros.formatos.length > 0 ||
    filtros.categoria !== null ||
    filtros.busca !== ""
  );
}

