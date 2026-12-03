import type {
  CampaignStatus,
  ContentStatus,
  DeliverableTipo,
  EstruturaDeTemplate,
  LinhaDaComposicao,
} from "@/lib/supabase/database.types";

export const ROTULO_DA_CAMPANHA: Record<CampaignStatus, string> = {
  planejamento: "Em planejamento",
  ativa: "Ativa",
  finalizada: "Finalizada",
  cancelada: "Cancelada",
};

/** Um entregável do jeito que o Portal lê. */
export type EntregavelDoPortal = {
  id: string;
  campanhaId: string;
  paiId: string | null;
  nome: string;
  descricao: string | null;
  ordem: number;
  /** O status GRAVADO. No grupo ele não vale — quem responde é `statusDoGrupo`. */
  status: ContentStatus;
  prazo: string | null;
  arteUrl: string | null;
  thumbnailUrl: string | null;
  arquivoNome: string | null;
  versaoAtual: number;
  enviadoEm: string | null;
  /** Falso esconde a peça do portal do cliente (0162). Ausente = visível. */
  visivelNoPortal?: boolean;
  /** O tipo escolhido no catálogo da agência (0170), quando há. */
  tipoNome?: string | null;
  /** A rodada de cliente aberta agora. Null quando não há decisão pendente. */
  rodadaPendenteId: string | null;
  /** Quem decidiu a última rodada fechada, e quando. */
  decididoPor: string | null;
  decididoEm: string | null;
  motivo: string | null;
  /** Quando a rodada aberta começou a esperar. */
  esperandoDesde: string | null;
  decisaoPedidaEm: string | null;
};

export type CampanhaDoPortal = {
  id: string;
  clienteId: string;
  cliente: string;
  /** O endereço do portal daquele cliente. Null enquanto o slug não existir. */
  slug: string | null;
  nome: string;
  descricao: string | null;
  dataInicio: string;
  dataFim: string;
  status: CampaignStatus;
  /** O caminho da capa no bucket. Null quando ninguém pôs uma — o cartão cai
   *  no desenho de texto, que continua valendo. */
  capaUrl: string | null;
  /** A demanda da campanha (0051). Null nas campanhas anteriores a ela. */
  taskId: string | null;
  /** A capa já assinada, quando a consulta a assinou. O bucket é privado. */
  capaAssinada: string | null;
};

/** Um item de topo com os sub-itens dele. */
export type NoDaArvore = {
  item: EntregavelDoPortal;
  filhos: EntregavelDoPortal[];
};

export function emArvore(entregaveis: EntregavelDoPortal[]): NoDaArvore[] {
  const porId = new Map(entregaveis.map((e) => [e.id, e]));
  const filhosDe = new Map<string, EntregavelDoPortal[]>();

  for (const e of entregaveis) {
    if (!e.paiId || !porId.has(e.paiId)) continue;
    const lista = filhosDe.get(e.paiId);
    if (lista) lista.push(e);
    else filhosDe.set(e.paiId, [e]);
  }

  const topo = entregaveis.filter((e) => !e.paiId || !porId.has(e.paiId));

  return ordenar(topo).map((item) => ({
    item,
    filhos: ordenar(filhosDe.get(item.id) ?? []),
  }));
}

function ordenar(lista: EntregavelDoPortal[]): EntregavelDoPortal[] {
  return [...lista].sort(
    (a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR"),
  );
}

export function ehGrupo(no: NoDaArvore): boolean {
  return no.filhos.length > 0;
}

export function statusDoGrupo(filhos: EntregavelDoPortal[]): ContentStatus {
  const tem = (...quais: ContentStatus[]) =>
    filhos.some((f) => quais.includes(f.status));

  if (tem("ajustes", "rejeitado")) return "ajustes";
  if (tem("em_aprovacao")) return "em_aprovacao";
  if (filhos.every((f) => f.status === "aprovado")) return "aprovado";
  if (tem("aguardando_informacoes")) return "aguardando_informacoes";
  if (tem("em_producao")) return "em_producao";
  return "stand_by";
}

/** O status a desenhar num nó, seja ele grupo ou folha. */
export function statusDoNo(no: NoDaArvore): ContentStatus {
  return ehGrupo(no) ? statusDoGrupo(no.filhos) : no.item.status;
}

export function folhas(arvore: NoDaArvore[]): EntregavelDoPortal[] {
  return arvore.flatMap((no) => (ehGrupo(no) ? no.filhos : [no.item]));
}

export type Progresso = {
  aprovados: number;
  total: number;
  /** 0 a 100, inteiro. Campanha sem folha nenhuma devolve 0. */
  percentual: number;
};

export function progresso(itens: EntregavelDoPortal[]): Progresso {
  const total = itens.length;
  const aprovados = itens.filter((i) => i.status === "aprovado").length;
  return {
    aprovados,
    total,
    percentual: total === 0 ? 0 : Math.round((aprovados / total) * 100),
  };
}

/** "3 de 15 aprovados", a linha do grupo. */
export function contagemDoGrupo(filhos: EntregavelDoPortal[]): string {
  const { aprovados, total } = progresso(filhos);
  return `${aprovados} de ${total} ${total === 1 ? "aprovado" : "aprovados"}`;
}

export function esperaDecisao(item: EntregavelDoPortal): boolean {
  return item.status === "em_aprovacao" && item.rodadaPendenteId !== null;
}

/** Quantos dias faltam para uma data, contados em texto ISO. */
export function diasAte(data: string, hoje: string): number {
  const um = Date.UTC(
    Number(data.slice(0, 4)),
    Number(data.slice(5, 7)) - 1,
    Number(data.slice(8, 10)),
  );
  const outro = Date.UTC(
    Number(hoje.slice(0, 4)),
    Number(hoje.slice(5, 7)) - 1,
    Number(hoje.slice(8, 10)),
  );
  return Math.round((um - outro) / 86_400_000);
}

export function alertaDePrazo(
  campanha: { dataFim: string; status: CampaignStatus },
  pendentes: number,
  hoje: string,
): string | null {
  if (pendentes === 0) return null;
  if (campanha.status === "finalizada" || campanha.status === "cancelada") {
    return null;
  }

  const dias = diasAte(campanha.dataFim, hoje);
  if (dias > 7) return null;

  const material =
    pendentes === 1
      ? "1 material ainda não aprovado"
      : `${pendentes} materiais ainda não aprovados`;

  if (dias < 0) return `Esta campanha terminou e há ${material}.`;
  if (dias === 0) return `Esta campanha termina hoje e há ${material}.`;
  return `Faltam ${dias} ${dias === 1 ? "dia" : "dias"} para o fim da campanha e há ${material}.`;
}

export type NoDeModelo = {
  nome: string;
  /** Quem o modelo sugere. Só o workflow responde — e resolvido pela conta. */
  responsavelId: string | null;
  /** Dias contados do INÍCIO da campanha. Só o workflow responde. */
  offsetDias: number | null;
  tipo: DeliverableTipo | null;
  filhos: NoDeModelo[];
};

export function entregaveisDoTemplate(
  estrutura: EstruturaDeTemplate,
): NoDeModelo[] {
  const no = (nome: string): NoDeModelo => ({
    nome,
    responsavelId: null,
    offsetDias: null,
    // O MODELO DE CAMPANHA NÃO SABE O TIPO, e a ausência é honesta: ele
    // guarda nomes. Quem escolhe é a composição, ou a pessoa na linha.
    tipo: null,
    filhos: [],
  });

  return estrutura.map((raiz) => {
    if (raiz.itens && raiz.itens.length > 0) {
      return { ...no(raiz.nome), filhos: raiz.itens.map((i) => no(i.nome)) };
    }

    if (raiz.quantidade && raiz.quantidade > 0) {
      const base = singularDoGrupo(raiz.nome);
      return {
        ...no(raiz.nome),
        filhos: Array.from({ length: raiz.quantidade }, (_, i) =>
          no(`${base} ${i + 1}`),
        ),
      };
    }

    return no(raiz.nome);
  });
}

export function entregaveisDoWorkflow(
  etapas: {
    titulo: string;
    responsavel_id: string | null;
    prazo: string | null;
    parent_de: number | null;
  }[],
  dataInicio: string,
): NoDeModelo[] {
  const no = (etapa: (typeof etapas)[number]): NoDeModelo => ({
    nome: etapa.titulo,
    responsavelId: etapa.responsavel_id,
    // O PRAZO CHEGA COMO DATA e volta a ser offset, porque o formulário da
    // campanha tem data de início própria e a pessoa pode trocá-la depois de
    // escolher o modelo. `fluxoDoWorkflow()` já somou o offset a uma data de
    // início; aqui ela é desfeita contra a MESMA data, então a volta é exata.
    offsetDias: etapa.prazo ? diasEntre(dataInicio, etapa.prazo) : null,
    // O WORKFLOW TAMBÉM NÃO SABE O TIPO: ele guarda função, prazo relativo e
    // responsável, e nenhum deles diz se a etapa produz um estático ou um
    // vídeo. Fica em branco, e a pessoa escolhe na linha.
    tipo: null,
    filhos: [],
  });

  const arvore: NoDeModelo[] = [];
  const porPosicao = new Map<number, NoDeModelo>();

  etapas.forEach((etapa, indice) => {
    const atual = no(etapa);
    porPosicao.set(indice + 1, atual);

    // SEM PAI ENCONTRADO A ETAPA SOBE PARA O TOPO, e não desaparece: ela é
    // trabalho que o modelo descreve, e a árvore da campanha aceita item de
    // topo. É a decisão do sub-item órfão do portal, que sobe em vez de sumir.
    const pai =
      etapa.parent_de !== null ? porPosicao.get(etapa.parent_de) : null;
    if (pai) pai.filhos.push(atual);
    else arvore.push(atual);
  });

  return arvore;
}

/** Quantos dias de `de` até `ate`, nas duas datas em `AAAA-MM-DD`. */
function diasEntre(de: string, ate: string): number {
  const [a1, m1, d1] = de.split("-").map(Number);
  const [a2, m2, d2] = ate.split("-").map(Number);
  const umDia = 86_400_000;
  return Math.round(
    (Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / umDia,
  );
}

/** "Feed/Storys" → "Feed/Story"; "Vídeos TV" → "Vídeo TV". */
function singularDoGrupo(nome: string): string {
  return nome.replace(/(\p{L}+?)s\b/gu, "$1");
}

export function linhaDoEntregavel(
  item: EntregavelDoPortal,
  hoje: string,
): string | null {
  switch (item.status) {
    case "aprovado":
      if (!item.decididoEm) return null;
      return item.decididoPor
        ? `Aprovado por ${item.decididoPor} em ${porExtenso(item.decididoEm)}`
        : `Aprovado em ${porExtenso(item.decididoEm)}`;

    case "em_aprovacao": {
      if (!item.esperandoDesde) return "Aguardando sua decisão";
      const dias = -diasAte(item.esperandoDesde.slice(0, 10), hoje);
      if (dias <= 0) return "Aguardando sua decisão desde hoje";
      return `Aguardando sua decisão há ${dias} ${dias === 1 ? "dia" : "dias"}`;
    }

    case "ajustes":
    case "rejeitado":
      return item.motivo;

    case "em_producao":
      return item.prazo ? `Previsto para ${porExtenso(item.prazo)}` : null;

    default:
      return null;
  }
}

/** "2026-10-07" → "07/10/2026". Sem date-fns: é texto, e texto não tem fuso. */
function porExtenso(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}

/** Os três recortes da listagem. "Ativas" é o padrão. */
export type FiltroDeCampanha = "ativas" | "finalizadas" | "planejamento";

export const ROTULOS_DO_FILTRO: Record<FiltroDeCampanha, string> = {
  ativas: "Ativas",
  finalizadas: "Finalizadas",
  planejamento: "Em planejamento",
};

export const FILTROS_DE_CAMPANHA: FiltroDeCampanha[] = [
  "ativas",
  "finalizadas",
  "planejamento",
];

export function combinaComFiltro(
  campanha: CampanhaDoPortal,
  filtro: FiltroDeCampanha,
): boolean {
  if (campanha.status === "cancelada") return false;
  if (filtro === "ativas") {
    return campanha.status === "ativa" || campanha.status === "planejamento";
  }
  if (filtro === "finalizadas") return campanha.status === "finalizada";
  return campanha.status === "planejamento";
}

export function lerFiltroDeCampanha(valor: unknown): FiltroDeCampanha {
  return FILTROS_DE_CAMPANHA.includes(valor as FiltroDeCampanha)
    ? (valor as FiltroDeCampanha)
    : "ativas";
}

/** Quantos itens ainda dependem de uma decisão do cliente ou da agência. */
export function pendentes(itens: EntregavelDoPortal[]): number {
  return itens.filter(
    (i) =>
      i.status === "em_aprovacao" ||
      i.status === "ajustes" ||
      i.status === "rejeitado",
  ).length;
}

export type ContagemPorFase = {
  producao: number;
  esperando: number;
  aprovados: number;
};

export function contagemPorFase(itens: EntregavelDoPortal[]): ContagemPorFase {
  const aprovados = itens.filter((i) => i.status === "aprovado").length;
  const esperando = esperandoOCliente(itens);
  return {
    producao: itens.length - aprovados - esperando,
    esperando,
    aprovados,
  };
}

/** Quantos esperam a decisão DELE agora — é o que merece destaque na lista. */
export function esperandoOCliente(itens: EntregavelDoPortal[]): number {
  return itens.filter(esperaDecisao).length;
}

/** "01/10 a 11/10", como o cartão mostra. */
export function periodoCurto(inicio: string, fim: string): string {
  const curto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  return `${curto(inicio)} a ${curto(fim)}`;
}

/** A duração do período, contada em dias de calendário e incluindo os dois. */
export function duracaoEmDias(inicio: string, fim: string): number {
  return diasAte(fim, inicio) + 1;
}

export type AnaliseDaPeca = {
  /** Há uma rodada interna pendente agora. */
  pendente: boolean;
  /** O aval interno vale para a versão que está no ar. */
  aprovado: boolean;
  ajuste: {
    recusada: boolean;
    comentario: string | null;
    quando: string;
  } | null;
};

export function podeEnviarPecaAoCliente(
  item: Pick<EntregavelDoPortal, "arteUrl" | "arquivoNome">,
  analise: AnaliseDaPeca,
): { pode: boolean; porque: string | null } {
  // PDF, AI, LINK TAMBÉM CONTAM (pedido do usuário): `arteUrl` só existe
  // quando há imagem; `arquivoNome` existe para qualquer arquivo da versão.
  if (!item.arteUrl && !item.arquivoNome) {
    return {
      pode: false,
      porque: "Suba pelo menos um arquivo antes de enviar.",
    };
  }
  if (analise.pendente) {
    return { pode: false, porque: "O aval interno está em andamento." };
  }
  if (!analise.aprovado) {
    return {
      pode: false,
      porque: "Falta o aval interno — peça o aval interno primeiro.",
    };
  }
  return { pode: true, porque: null };
}

export function podePedirAnalise(
  item: Pick<EntregavelDoPortal, "arteUrl" | "arquivoNome">,
  analise: AnaliseDaPeca,
): { pode: boolean; porque: string | null } {
  if (!item.arteUrl && !item.arquivoNome) {
    return {
      pode: false,
      porque: "Suba pelo menos um arquivo antes de pedir o aval interno.",
    };
  }
  if (analise.pendente) {
    return { pode: false, porque: "Já está na fila de aval interno." };
  }
  if (analise.ajuste) {
    return {
      pode: false,
      porque: "Suba a versão corrigida para mandar de novo.",
    };
  }
  return { pode: true, porque: null };
}

export const TIPOS_DE_MATERIAL = [
  "estatico",
  "carrossel",
  "video",
  "story",
  "banner",
  "landing",
  "outro",
] as const satisfies readonly DeliverableTipo[];

/** O plural, que nomeia o GRUPO na árvore e a linha do relatório. */
export const ROTULO_DO_TIPO: Record<DeliverableTipo, string> = {
  estatico: "Estáticos",
  carrossel: "Carrosséis",
  video: "Vídeos",
  story: "Stories",
  banner: "Banners",
  landing: "Landing pages",
  outro: "Outros",
};

export const SINGULAR_DO_TIPO: Record<DeliverableTipo, string> = {
  estatico: "Estático",
  carrossel: "Carrossel",
  video: "Vídeo",
  story: "Story",
  banner: "Banner",
  landing: "Landing page",
  outro: "Material",
};

export function ehTipoDeMaterial(valor: unknown): valor is DeliverableTipo {
  return (
    typeof valor === "string" &&
    (TIPOS_DE_MATERIAL as readonly string[]).includes(valor)
  );
}

export type { LinhaDaComposicao };

export function composicaoDoPedido(bruto: unknown): LinhaDaComposicao[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.flatMap((l) => {
    if (typeof l !== "object" || l === null) return [];
    const linha = l as Record<string, unknown>;
    if (!ehTipoDeMaterial(linha.tipo)) return [];
    const quantidade = Number(linha.quantidade);
    if (!Number.isFinite(quantidade) || quantidade <= 0) return [];
    return [
      {
        tipo: linha.tipo,
        quantidade: Math.min(200, Math.floor(quantidade)),
        formato: typeof linha.formato === "string" ? linha.formato : "",
        dimensoes: typeof linha.dimensoes === "string" ? linha.dimensoes : "",
      },
    ];
  });
}

export function arvoreDaComposicao(linhas: LinhaDaComposicao[]): NoDeModelo[] {
  const no = (nome: string, tipo: DeliverableTipo): NoDeModelo => ({
    nome,
    tipo,
    responsavelId: null,
    offsetDias: null,
    filhos: [],
  });

  return linhas
    .filter((linha) => linha.quantidade > 0)
    .map((linha) => {
      if (linha.quantidade === 1) {
        return no(SINGULAR_DO_TIPO[linha.tipo], linha.tipo);
      }

      return {
        ...no(ROTULO_DO_TIPO[linha.tipo], linha.tipo),
        filhos: Array.from({ length: linha.quantidade }, (_, i) =>
          no(`${SINGULAR_DO_TIPO[linha.tipo]} ${i + 1}`, linha.tipo),
        ),
      };
    });
}

export type ComposicaoDaCampanha = {
  tipo: DeliverableTipo;
  planejada: number;
  /** O formato e a medida combinados (0125). Nulos na campanha anterior a ela. */
  formato: string | null;
  dimensoes: string | null;
  criadas: number;
  produzidas: number;
  entregues: number;
  aprovadas: number;
  emAjustes: number;
};

export function faltaMontar(composicao: ComposicaoDaCampanha[]): number {
  return composicao.reduce(
    (total, linha) => total + Math.max(0, linha.planejada - linha.criadas),
    0,
  );
}

export const FORMATOS_SUGERIDOS = [
  "Feed",
  "Story",
  "Reels",
  "Shorts",
  "Capa",
  "A4 impresso",
  "A5 impresso",
  "Banner web",
] as const;

export function ehKV(nome: string): boolean {
  return /(^|[^\p{L}\p{N}])(kv|key\s*visual)([^\p{L}\p{N}]|$)/iu.test(nome);
}

export function visiveisNoPortal<T extends { visivelNoPortal?: boolean }>(
  itens: T[],
): T[] {
  return itens
    .filter((i) => i.visivelNoPortal !== false)
    .map(semArteAntesDoEnvio);
}

/**
 * A ARTE SÓ APARECE PARA O CLIENTE DEPOIS DE LIBERADA (pedido do usuário): a
 * peça visível no portal mas ainda não enviada aparece sem a imagem.
 */
export function semArteAntesDoEnvio<T extends { visivelNoPortal?: boolean }>(
  item: T,
): T {
  const e = item as T & {
    enviadoEm?: string | null;
    arteUrl?: string | null;
    thumbnailUrl?: string | null;
  };
  if (!("enviadoEm" in e) || e.enviadoEm) return item;
  return { ...item, arteUrl: null, thumbnailUrl: null };
}
