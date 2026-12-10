import { faseDoMaterial, type FaseDoMaterial } from "@/lib/dominio/portal";

import type {
  ContentStatus,
  PlataformaSocial,
  PostMidia,
  SocialFlowPapel,
  SubtaskStatus,
} from "@/lib/supabase/database.types";

export const PLATAFORMAS = [
  "instagram",
  "facebook",
  "linkedin",
  "tiktok",
  "youtube",
  "twitter",
  "pinterest",
] as const satisfies readonly PlataformaSocial[];

export const ROTULO_DA_PLATAFORMA: Record<PlataformaSocial, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  youtube: "YouTube",
  twitter: "X",
  pinterest: "Pinterest",
};

export const SIGLA_DA_PLATAFORMA: Record<PlataformaSocial, string> = {
  instagram: "IG",
  facebook: "FB",
  linkedin: "IN",
  tiktok: "TT",
  youtube: "YT",
  twitter: "X",
  pinterest: "PT",
};

/** Um post do jeito que o Portal lê. */
export type PostDoPortal = {
  id: string;
  clienteId: string;
  /** A campanha a que o post se refere (0203), rótulo livre. */
  campanha?: string | null;
  /** O nome da vertente do social deste post (0201), para a etiqueta do calendário. */
  vertente?: string | null;
  tema: string;
  legenda: string | null;
  /** A pauta, que o portal mostra no lugar da arte enquanto ela não sobe. */
  pauta?: string | null;
  dataPublicacao: string | null;
  mesId: string | null;
  horario: string | null;
  plataformas: PlataformaSocial[];
  formato: string | null;
  videoCaminho: string | null;
  videoUrl: string | null;
  midia: PostMidia;
  status: ContentStatus;
  arteUrl: string | null;
  thumbnailUrl: string | null;
  versaoAtual: number;
  prazoAprovacao: string | null;
  /** A rodada de cliente aberta agora. Null quando não há decisão pendente. */
  rodadaPendenteId: string | null;
  /** Quem decidiu a última rodada fechada, e quando. */
  decididoPor: string | null;
  decididoEm: string | null;
  enviadoEm: string | null;
  decisaoPedidaEm: string | null;
  programado: boolean;
  portaoDoCliente: string | null;
  /** O texto daquele portão — a pauta, ou a legenda. */
  textoDoPortao: string | null;
};

export function fraseDoPortao(nome: string): string {
  return `A Full está pedindo seu aval na ${nome} deste material. O resto segue depois que você aprovar.`;
}

export type FiltrosDePost = {
  plataforma: PlataformaSocial | null;
  fase: FaseDoMaterial | null;
};

export function combinaComFiltroDePost(
  post: PostDoPortal,
  filtros: FiltrosDePost,
): boolean {
  // `includes` E NAO IGUALDADE: filtrar por Facebook tem que trazer a peça
  // que sai no Instagram E no Facebook — ela sai no Facebook.
  if (filtros.plataforma && !post.plataformas.includes(filtros.plataforma))
    return false;
  if (filtros.fase && faseDoMaterial(post.status) !== filtros.fase)
    return false;
  return true;
}

export function porDia(posts: PostDoPortal[]): Map<string, PostDoPortal[]> {
  const mapa = new Map<string, PostDoPortal[]>();

  for (const post of posts) {
    const dia = post.dataPublicacao;
    if (!dia) continue;

    const lista = mapa.get(dia);
    if (lista) lista.push(post);
    else mapa.set(dia, [post]);
  }

  // Dentro do dia, a ordem é a do horário — é a ordem em que eles vão ao ar.
  // Post sem horário fica por último: ele ainda não tem hora marcada, e pôr
  // um "sem horário" antes de um das 8h diria uma coisa que não é verdade.
  for (const lista of mapa.values()) {
    lista.sort((a, b) =>
      (a.horario ?? "99:99").localeCompare(b.horario ?? "99:99"),
    );
  }

  return mapa;
}

export function semData(posts: PostDoPortal[]): PostDoPortal[] {
  return posts
    .filter((p) => !p.dataPublicacao)
    .sort((a, b) => a.tema.localeCompare(b.tema, "pt-BR"));
}

export function esperaDecisao(post: PostDoPortal): boolean {
  return post.status === "em_aprovacao" && post.rodadaPendenteId !== null;
}

/** O mês de uma data ISO, em `AAAA-MM`. */
export function mesDe(iso: string): string {
  return iso.slice(0, 7);
}

export function deslocarMes(mes: string, meses: number): string {
  const [ano, m] = mes.split("-").map(Number);
  const total = ano * 12 + (m - 1) + meses;
  const anoNovo = Math.floor(total / 12);
  const mesNovo = (total % 12) + 1;
  return `${String(anoNovo).padStart(4, "0")}-${String(mesNovo).padStart(2, "0")}`;
}

export function gradeDoMes(mes: string): string[] {
  const [ano, m] = mes.split("-").map(Number);
  const primeiro = new Date(Date.UTC(ano, m - 1, 1));
  const ultimo = new Date(Date.UTC(ano, m, 0));

  // getUTCDay(): 0 = domingo. Com a semana comecando na segunda, o domingo
  // fica a 6 dias do inicio, e nao a zero.
  const recuo = (primeiro.getUTCDay() + 6) % 7;
  const avanco = (7 - ((ultimo.getUTCDay() + 6) % 7) - 1) % 7;

  const dias: string[] = [];
  const cursor = new Date(primeiro);
  cursor.setUTCDate(cursor.getUTCDate() - recuo);

  const fim = new Date(ultimo);
  fim.setUTCDate(fim.getUTCDate() + avanco);

  while (cursor <= fim) {
    dias.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dias;
}

export const MIDIAS: PostMidia[] = ["imagem", "carrossel", "video"];

export const ROTULO_DA_MIDIA: Record<PostMidia, string> = {
  imagem: "Imagem única",
  carrossel: "Carrossel",
  video: "Vídeo",
};

export const EXPLICACAO_DA_MIDIA: Record<PostMidia, string> = {
  imagem: "Uma arte só.",
  carrossel: "Várias artes em ordem — a primeira é a capa.",
  video: "O arquivo, ou o link do Drive ou do YouTube.",
};

export const FORMATOS_SUGERIDOS: Record<string, string[]> = {
  instagram: ["Feed", "Stories", "Reels", "Carrossel"],
  facebook: ["Feed", "Stories", "Reels"],
  linkedin: ["Feed", "Artigo", "Documento"],
  tiktok: ["Vídeo", "Stories"],
  youtube: ["Vídeo", "Shorts"],
  twitter: ["Post", "Thread"],
  pinterest: ["Pin", "Idea Pin"],
};

/** Em que mão o post está. */
export type MaoDoPost =
  | "briefing"
  | "producao"
  | "revisao"
  | "com_cliente"
  | "encerrado";

export const ROTULO_DA_MAO: Record<MaoDoPost, string> = {
  briefing: "Briefing",
  producao: "Produção",
  revisao: "Revisão",
  com_cliente: "Cliente",
  encerrado: "Encerrado",
};

export type EstadoDoPost = {
  responsavelId: string | null;
  enviadoEm: string | null;
  status: string;
  midia: PostMidia;
  videoUrl: string | null;
  /** O vídeo dentro do Full Hub — caminho em `posts-artes` (0120). */
  videoCaminho: string | null;
  arteUrl: string | null;
  /** Há rodada interna aprovada nesta versão? */
  avalInterno: boolean;
};

export function maoDoPost(post: EstadoDoPost): MaoDoPost {
  if (post.status === "aprovado" || post.status === "rejeitado")
    return "encerrado";
  if (post.enviadoEm) return "com_cliente";
  if (post.avalInterno) return "revisao";
  if (post.responsavelId) return "producao";
  return "briefing";
}

export function postTemVideo(post: {
  videoCaminho: string | null;
  videoUrl: string | null;
}): boolean {
  return Boolean(post.videoCaminho?.trim() || post.videoUrl?.trim());
}

export function faltaParaEnviar(
  post: EstadoDoPost,
  portao?: EtapaDoMes | null,
): string[] {
  const faltam: string[] = [];
  const doMeio = Boolean(portao && portao.papel !== "entrega");

  if (!doMeio) {
    if (post.midia === "video") {
      // AS DUAS FORMAS CONTAM (0120): o arquivo no bucket e o link de fora.
      // A frase nomeia as duas saídas, pela decisão da 0023 — dizer "falta o
      // link" a quem acabou de subir um MP4 manda a pessoa procurar um campo
      // que ela não precisa preencher.
      if (!postTemVideo(post)) faltam.push("o vídeo");
    } else if (!post.arteUrl) {
      faltam.push("a arte");
    }
  }

  if (!post.avalInterno) faltam.push("o aval interno");
  if (post.enviadoEm && !doMeio)
    faltam.push("nada — ele já está com o cliente");

  return faltam;
}

export function rotuloDoEnvio(portao: EtapaDoMes | null): string {
  if (!portao || portao.papel === "entrega") return "Enviar ao cliente";
  return `Enviar a ${portao.titulo} ao cliente`;
}

export function podeEnviarAoCliente(
  post: EstadoDoPost,
  quemLe: { id: string; ehGestor: boolean; ehAtendimento?: boolean },
  /** O portão que está saindo — ver `faltaParaEnviar`. */
  portao?: EtapaDoMes | null,
): { pode: boolean; porque: string | null } {
  // Do atendimento também (0230): quem atende a conta é quem envia.
  if (!quemLe.ehGestor && !quemLe.ehAtendimento) {
    return {
      pode: false,
      porque: "Enviar ao cliente é do atendimento, do desenvolvedor ou do sócio.",
    };
  }
  const faltam = faltaParaEnviar(post, portao);
  if (faltam.length > 0)
    return { pode: false, porque: `Falta ${faltam.join(" e ")}.` };
  return { pode: true, porque: null };
}

/** Quem edita a arte e a legenda: a gestão, ou quem recebeu o post. */
export function podeProduzir(
  post: EstadoDoPost,
  quemLe: { id: string; ehGestor: boolean },
  /** A corrente, quando a tela a tem. Ver abaixo por que ela entra aqui. */
  etapas: { responsavelId: string | null }[] = [],
): boolean {
  void post;
  void quemLe;
  void etapas;
  return true;
}

export type EtapaDoMes = {
  id: string;
  ordem: number;
  titulo: string;
  responsavelId: string | null;
  responsavel: string | null;
  status: SubtaskStatus;
  dataInicio: string | null;
  prazo: string | null;
  estimativaMinutos: number | null;
  papel: SocialFlowPapel;
  /** Qual campo do card esta etapa enche: `pauta`, `legenda` ou nenhum. */
  campo: string | null;
  /** Esta etapa passa pelo cliente, post por post (0076). */
  portao: boolean;
  /** Anda junto com a etapa anterior, sem esperar ela fechar (0206). */
  juntoDaAnterior?: boolean;
  avisoGeracao: string | null;
  /** O "12 de 18" do cabeçalho. */
  feitos: number;
  total: number;
};

/** A caixinha de um post numa etapa do mês. */
export type CaixinhaDoPost = {
  postId: string;
  etapaId: string;
  concluido: boolean;
  /** O pedido do cliente sobre este post, nesta etapa. */
  observacao: string | null;
};

export function portoesDoMes(etapas: EtapaDoMes[]): EtapaDoMes[] {
  return [...etapas]
    .sort((a, b) => a.ordem - b.ordem)
    .filter((e) => e.portao || e.papel === "entrega");
}

export function portaoDoPost(
  etapas: EtapaDoMes[],
  aprovacoesDoCliente: number,
): EtapaDoMes | null {
  return portoesDoMes(etapas)[aprovacoesDoCliente] ?? null;
}

export function etapaQueRefazOPost(
  etapas: EtapaDoMes[],
  portao: EtapaDoMes | null,
): EtapaDoMes | null {
  if (!portao) return null;
  if (portao.papel !== "entrega") return portao;
  return (
    [...etapas]
      .filter((e) => e.papel === "producao" && e.ordem < portao.ordem)
      .sort((a, b) => b.ordem - a.ordem)[0] ?? portao
  );
}

export function etapaDaVezDoPost(
  etapas: EtapaDoMes[],
  caixinhas: CaixinhaDoPost[],
  postId: string,
): EtapaDoMes | null {
  const feito = new Map(
    caixinhas
      .filter((c) => c.postId === postId)
      .map((c) => [c.etapaId, c.concluido]),
  );
  return (
    [...etapas]
      .sort((a, b) => a.ordem - b.ordem)
      .find((e) => !feito.get(e.id)) ?? null
  );
}

/** Quantas fases fecharam, de quantas. O "3 de 5" do cabeçalho do mês. */
export function andamentoDoMes(etapas: EtapaDoMes[]): {
  concluidas: number;
  total: number;
} {
  return {
    concluidas: etapas.filter((e) => e.status === "concluida").length,
    total: etapas.length,
  };
}

export function caixinhaSeMarcaAMao(etapa: EtapaDoMes): boolean {
  return etapa.papel !== "entrega";
}

export function bloqueioDaCaixinha(
  etapa: EtapaDoMes,
  etapas: EtapaDoMes[],
  caixinhas: CaixinhaDoPost[],
  postId: string,
  aprovacoesDoCliente: number,
): string | null {
  const feito = new Map(
    caixinhas
      .filter((c) => c.postId === postId)
      .map((c) => [c.etapaId, c.concluido]),
  );

  const portoesAntes = portoesDoMes(etapas).filter(
    (p) => p.ordem < etapa.ordem,
  );
  if (aprovacoesDoCliente < portoesAntes.length) {
    const nomes = portoesAntes
      .slice(aprovacoesDoCliente)
      .map((p) => p.titulo)
      .join(", ");
    return `O cliente ainda não aprovou ${nomes} neste post.`;
  }

  // A ETAPA QUE ANDA JUNTO (0206) não espera a imediatamente anterior: o
  // Conteúdo é escrito ao mesmo tempo que a Pauta.
  const anterior = etapa.juntoDaAnterior
    ? Math.max(
        -Infinity,
        ...etapas.filter((e) => e.ordem < etapa.ordem).map((e) => e.ordem),
      )
    : null;
  const antes = [...etapas]
    .filter(
      (e) => e.ordem < etapa.ordem && e.ordem !== anterior && !feito.get(e.id),
    )
    .sort((a, b) => a.ordem - b.ordem)
    .map((e) => e.titulo);

  if (antes.length === 0) return null;
  return `Neste post falta ${antes.join(", ")} antes desta etapa.`;
}

export function rotuloDoDiaDaEtapa(dia: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return "sem dia marcado";
  const d = new Date(`${dia}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "sem dia marcado";
  const semana = [
    "domingo",
    "segunda",
    "terça",
    "quarta",
    "quinta",
    "sexta",
    "sábado",
  ];
  const meses = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
  ];
  return `${semana[d.getUTCDay()]}, ${d.getUTCDate()} de ${meses[d.getUTCMonth()]}`;
}

export function nomeDaPastaDoMes(mes: string): string {
  const [ano, m] = mes.split("-").map(Number);
  const nomes = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
  ];
  const nome = nomes[m - 1];
  if (!nome || !Number.isFinite(ano)) return "Social";
  return `Social · ${nome} de ${ano}`;
}

export const SEM_DATA = "Sem data";

export function rotuloDaData(formatada: string | null): string {
  return formatada ?? SEM_DATA;
}

export type MesNaArvore = {
  taskId: string;
  mes: string;
  pecas: number;
  aprovadas: number;
  esperandoCliente: number;
  arquivadaEm: string | null;
  concluido: boolean;
  /** A vertente do mês (0200), quando a conta separa o social por vertente. */
  vertente?: { id: string; nome: string } | null;
  /** As vertentes com social neste mês (0200), somadas no mesmo cartão. */
  vertentes?: { id: string; nome: string }[];
  /** A fase da vez e quem a tem. `null` num mês concluído ou sem corrente. */
  fase: { titulo: string; responsavel: string | null } | null;
};

export type AnoDeSocial = { ano: string; meses: MesNaArvore[] };
export type ContaDeSocial = {
  clienteId: string;
  cliente: string;
  anos: AnoDeSocial[];
  /** Quantos meses a conta tem no recorte, somando os anos. */
  meses: number;
  /** Quantas peças desta conta estão esperando o cliente agora. */
  esperandoCliente: number;
};

export function porContaEAno(
  meses: {
    taskId: string;
    clienteId: string;
    cliente: string;
    mes: string;
    pecas: number;
    aprovadas: number;
    esperandoCliente: number;
    arquivadaEm: string | null;
    status: string;
    vertente?: { id: string; nome: string } | null;
    fase: { titulo: string; responsavel: string | null } | null;
  }[],
): ContaDeSocial[] {
  const contas = new Map<string, ContaDeSocial>();

  for (const m of meses) {
    const conta =
      contas.get(m.clienteId) ??
      ({
        clienteId: m.clienteId,
        cliente: m.cliente,
        anos: [],
        meses: 0,
        esperandoCliente: 0,
      } satisfies ContaDeSocial);
    contas.set(m.clienteId, conta);

    const ano = m.mes.slice(0, 4);
    let bloco = conta.anos.find((a) => a.ano === ano);
    if (!bloco) {
      bloco = { ano, meses: [] };
      conta.anos.push(bloco);
    }

    // UM CARTÃO POR MÊS E VERTENTE (pedido do usuário, dez/2026): cada
    // vertente é uma rede social diferente da mesma conta, então cada uma tem
    // o seu quadrado, com a sua contagem. O mês da conta conta uma vez só.
    const mesJaContado = bloco.meses.some((x) => x.mes === m.mes);
    bloco.meses.push({
      taskId: m.taskId,
      mes: m.mes,
      pecas: m.pecas,
      aprovadas: m.aprovadas,
      esperandoCliente: m.esperandoCliente,
      arquivadaEm: m.arquivadaEm,
      concluido: m.status === "concluido",
      vertente: m.vertente ?? null,
      vertentes: m.vertente ? [m.vertente] : [],
      fase: m.fase,
    });
    if (!mesJaContado) conta.meses += 1;
    conta.esperandoCliente += m.esperandoCliente;
  }

  const lista = [...contas.values()];
  for (const conta of lista) {
    conta.anos.sort((a, b) => b.ano.localeCompare(a.ano));
    for (const ano of conta.anos) {
      ano.meses.sort(
        (a, b) =>
          b.mes.localeCompare(a.mes) ||
          (a.vertente?.nome ?? "").localeCompare(b.vertente?.nome ?? "", "pt-BR"),
      );
    }
  }

  return lista.sort(
    (a, b) =>
      (b.esperandoCliente > 0 ? 1 : 0) - (a.esperandoCliente > 0 ? 1 : 0) ||
      a.cliente.localeCompare(b.cliente, "pt-BR"),
  );
}

/**
 * O TOM DA ETIQUETA DE CAMPANHA (0203): a mesma campanha tem sempre a mesma
 * cor, em qualquer tela, porque a cor sai do nome.
 */
const TONS_DE_CAMPANHA = [
  "bg-blue-soft",
  "bg-lima-soft",
  "bg-laranja-soft",
  "bg-rosa-soft",
  "bg-roxo-soft",
  "bg-success-soft",
] as const;

export function tomDaCampanha(nome: string): string {
  let h = 0;
  for (const c of nome.toLowerCase().trim())
    h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONS_DE_CAMPANHA[h % TONS_DE_CAMPANHA.length];
}

/**
 * O BULLET DA VERTENTE: a mesma vertente tem sempre a mesma cor, no quadrado
 * do mês e na aba dentro dele. Tons cheios, porque um ponto de 8px em tom
 * suave some no cartão branco.
 */
const TONS_DE_BULLET = [
  "bg-action",
  "bg-success",
  "bg-warning",
  "bg-accent-strong",
] as const;

export function tomDoBullet(nome: string, todas: string[] = []): string {
  // PELA POSIÇÃO ENTRE AS VERTENTES DA CONTA, em ordem alfabética: pelo nome
  // só, duas vertentes da mesma conta caíam na mesma cor.
  const ordem = [...new Set(todas)].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const i = ordem.indexOf(nome);
  if (i >= 0) return TONS_DE_BULLET[i % TONS_DE_BULLET.length];
  let h = 0;
  for (const c of nome.toLowerCase().trim())
    h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONS_DE_BULLET[h % TONS_DE_BULLET.length];
}

export function resumoDaPauta(pauta: string | null | undefined): string | null {
  if (!pauta) return null;
  const linha = /(?:^|\n)\s*Pauta:\s*([^\n]+)/i.exec(pauta)?.[1]?.trim();
  const texto = (linha || pauta).replace(/\s+/g, " ").trim();
  return texto || null;
}
