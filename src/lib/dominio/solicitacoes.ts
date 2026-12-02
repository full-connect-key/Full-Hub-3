import {
  ROTULO_DO_TIPO,
  SINGULAR_DO_TIPO,
  composicaoDoPedido,
} from "@/lib/dominio/campanhas";
import type {
  CampoDoRoteiro,
  ClientRequest,
  Json,
  SolicitacaoFrente,
  SolicitacaoStatus,
} from "@/lib/supabase/database.types";

export const BUCKET_DOS_PEDIDOS = "solicitacoes-arquivos";

export const STATUS_DA_SOLICITACAO: SolicitacaoStatus[] = [
  "nova",
  "em_analise",
  "em_andamento",
  "concluida",
  "recusada",
];

export const ROTULOS_PARA_A_EQUIPE: Record<SolicitacaoStatus, string> = {
  nova: "Novo",
  em_analise: "Em análise",
  em_andamento: "Virou demanda",
  concluida: "Concluído",
  recusada: "Recusado",
};

export const ROTULOS_PARA_O_CLIENTE: Record<SolicitacaoStatus, string> = {
  nova: "Enviado",
  em_analise: "Em análise",
  em_andamento: "Em produção",
  concluida: "Concluído",
  recusada: "Recusado",
};

export const EXPLICACAO_PARA_O_CLIENTE: Record<SolicitacaoStatus, string> = {
  nova: "Recebemos. A gente responde por aqui.",
  em_analise:
    "Estamos vendo o que você pediu — pode ser que a gente pergunte alguma coisa.",
  em_andamento: "Já está sendo feito.",
  concluida: "Entregue.",
  recusada: "Não vamos seguir com este pedido. O motivo está abaixo.",
};

export const TOM_DA_SOLICITACAO: Record<
  SolicitacaoStatus,
  "neutro" | "aviso" | "ok" | "erro"
> = {
  nova: "aviso",
  em_analise: "neutro",
  em_andamento: "neutro",
  concluida: "ok",
  recusada: "erro",
};

export const FRENTES_DA_SOLICITACAO = ["social", "campanha"] as const;

const _conferir = FRENTES_DA_SOLICITACAO satisfies readonly SolicitacaoFrente[];
void _conferir;

export const ROTULOS_DE_FRENTE: Record<SolicitacaoFrente, string> = {
  social: "Social",
  campanha: "Campanha",
};

export function ehFrenteDaSolicitacao(
  valor: string | undefined | null,
): valor is SolicitacaoFrente {
  return (
    Boolean(valor) &&
    (FRENTES_DA_SOLICITACAO as readonly string[]).includes(valor as string)
  );
}

export function rotuloDaFrente(frente: SolicitacaoFrente | null): string {
  return frente ? ROTULOS_DE_FRENTE[frente] : "Sem classificação";
}

export type ClassificacaoDoPedido = {
  /** O nome do tipo, ou a frente, ou "Sem classificação". */
  rotulo: string;
  /** Falso só sem tipo E sem frente — é aí que a tela pinta a exceção. */
  classificado: boolean;
};

export function classificacaoDoPedido(
  tipo: string | null,
  frente: SolicitacaoFrente | null,
): ClassificacaoDoPedido {
  if (tipo) return { rotulo: tipo, classificado: true };
  if (frente) return { rotulo: ROTULOS_DE_FRENTE[frente], classificado: true };
  return { rotulo: "Sem classificação", classificado: false };
}

export const DESFECHOS_DO_PEDIDO = [
  "esperando",
  "virou_demanda",
  "recusado",
] as const;

export type DesfechoDoPedido = (typeof DESFECHOS_DO_PEDIDO)[number];

export const DESFECHO_DO_STATUS: Record<SolicitacaoStatus, DesfechoDoPedido> = {
  nova: "esperando",
  em_analise: "esperando",
  em_andamento: "virou_demanda",
  concluida: "virou_demanda",
  recusada: "recusado",
};

export function desfechoDoPedido(status: SolicitacaoStatus): DesfechoDoPedido {
  return DESFECHO_DO_STATUS[status];
}

export const FASES_DO_PEDIDO = [
  "analise",
  "producao",
  "ajustes",
  "entregue",
  "recusado",
] as const;

export type FaseDoPedido = (typeof FASES_DO_PEDIDO)[number];

export const ROTULOS_DE_FASE: Record<FaseDoPedido, string> = {
  analise: "Em análise",
  producao: "Em produção",
  ajustes: "Em ajustes",
  entregue: "Entregue",
  recusado: "Recusado",
};

export function faseDoPedido(
  status: SolicitacaoStatus,
  demandaEmAjustes: boolean,
): FaseDoPedido {
  if (status === "recusada") return "recusado";
  if (status === "concluida") return "entregue";
  if (status === "em_andamento")
    return demandaEmAjustes ? "ajustes" : "producao";
  return "analise";
}

export function explicacaoDoPedido(
  status: SolicitacaoStatus,
  fase: FaseDoPedido,
): string {
  if (fase === "ajustes") return "Voltou para ajuste — a gente está refazendo.";
  return EXPLICACAO_PARA_O_CLIENTE[status];
}

export const TETO_DA_COLUNA_ENCERRADA = 8;

export type ColunaDoQuadro = {
  chave: string;
  titulo: string;
  vazio: string;
  encerrada?: true;
};

export const COLUNAS_DA_FILA_DE_PEDIDOS: ColunaDoQuadro[] = [
  {
    chave: "nova",
    titulo: ROTULOS_PARA_A_EQUIPE.nova,
    vazio: "Nada novo esperando.",
  },
  {
    chave: "em_analise",
    titulo: ROTULOS_PARA_A_EQUIPE.em_analise,
    vazio: "Nenhum pedido sendo olhado agora.",
  },
  {
    chave: "em_andamento",
    titulo: ROTULOS_PARA_A_EQUIPE.em_andamento,
    vazio: "Nenhum pedido virou demanda.",
  },
  {
    chave: "concluida",
    titulo: ROTULOS_PARA_A_EQUIPE.concluida,
    vazio: "Nada concluído por aqui.",
    encerrada: true,
  },
  {
    chave: "recusada",
    titulo: ROTULOS_PARA_A_EQUIPE.recusada,
    vazio: "Nenhum pedido recusado.",
    encerrada: true,
  },
];

export const COLUNAS_DO_QUADRO_DO_CLIENTE: ColunaDoQuadro[] = [
  {
    chave: "analise",
    titulo: ROTULOS_DE_FASE.analise,
    vazio: "Nenhum pedido esperando a gente olhar.",
  },
  {
    chave: "producao",
    titulo: ROTULOS_DE_FASE.producao,
    vazio: "Nada em produção neste momento.",
  },
  {
    chave: "ajustes",
    titulo: ROTULOS_DE_FASE.ajustes,
    vazio: "Nenhum pedido voltou para ajuste. É a resposta boa.",
  },
  {
    chave: "entregue",
    titulo: ROTULOS_DE_FASE.entregue,
    vazio: "Nada concluído ainda.",
    encerrada: true,
  },
  {
    chave: "recusado",
    titulo: ROTULOS_DE_FASE.recusado,
    vazio: "Nenhum pedido recusado.",
    encerrada: true,
  },
];

const STATUS_FORA_DO_QUADRO = STATUS_DA_SOLICITACAO.filter(
  (s) => !COLUNAS_DA_FILA_DE_PEDIDOS.some((c) => c.chave === s),
);
if (STATUS_FORA_DO_QUADRO.length > 0) {
  throw new Error(
    `Status de solicitação fora de toda coluna da fila: ${STATUS_FORA_DO_QUADRO.join(", ")}`,
  );
}

const FASE_FORA_DO_QUADRO = FASES_DO_PEDIDO.filter(
  (f) => !COLUNAS_DO_QUADRO_DO_CLIENTE.some((c) => c.chave === f),
);
if (FASE_FORA_DO_QUADRO.length > 0) {
  throw new Error(
    `Fase de pedido fora de toda coluna do quadro: ${FASE_FORA_DO_QUADRO.join(", ")}`,
  );
}

/** Os que ainda pedem alguma coisa de alguém. */
export const EM_ABERTO: SolicitacaoStatus[] = ["nova", "em_analise"];

export function ehAberta(status: SolicitacaoStatus): boolean {
  return EM_ABERTO.includes(status);
}

export function diasEsperando(criadoEm: string, hojeISO: string): number {
  const de = new Date(criadoEm);
  const ate = new Date(hojeISO);
  const dia = 24 * 60 * 60 * 1000;
  return Math.max(0, Math.floor((ate.getTime() - de.getTime()) / dia));
}

export const DIAS_ATE_DESTACAR = 2;

export function estaEsquecida(
  pedido: Pick<ClientRequest, "status" | "created_at">,
  hojeISO: string,
): boolean {
  return (
    ehAberta(pedido.status) &&
    diasEsperando(pedido.created_at, hojeISO) >= DIAS_ATE_DESTACAR
  );
}

export function camposDoRoteiro(bruto: unknown): CampoDoRoteiro[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.filter(
    (c): c is CampoDoRoteiro =>
      typeof c === "object" &&
      c !== null &&
      typeof (c as CampoDoRoteiro).chave === "string" &&
      typeof (c as CampoDoRoteiro).rotulo === "string",
  );
}

function emDiaMes(iso: string | null | undefined): string {
  if (!iso) return "";
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : iso;
}

type ParteDoBriefing = { tipo: "linha"; texto: string } | { tipo: "briefing" };

type PedidoParaOBriefing = {
  descricao: string | null;
  respostas: Record<string, string>;
  data_desejada: string | null;
  empresa: string | null;
  frente: SolicitacaoFrente | null;
  campanha_inicio?: string | null;
  campanha_fim?: string | null;
  composicao?: unknown;
};

function partesDoBriefingDoPedido(
  pedido: PedidoParaOBriefing,
  campos: ReturnType<typeof camposDoRoteiro>,
): ParteDoBriefing[] {
  const partes: ParteDoBriefing[] = [];
  const escrever = (texto: string) => partes.push({ tipo: "linha", texto });

  escrever("Pedido aberto pelo cliente no Portal.");
  escrever("");

  if (pedido.frente) {
    escrever(`O cliente classificou como: ${ROTULOS_DE_FRENTE[pedido.frente]}.`);
    escrever("");
  }

  // O BRIEFING ENTRA COMO MARCADOR, e é aqui que as duas metades se encontram.
  if (pedido.descricao?.trim()) {
    partes.push({ tipo: "briefing" });
    escrever("");
  }

  for (const r of respostasParaLer(campos, pedido.respostas)) {
    escrever(`${r.rotulo}: ${r.valor}`);
  }

  if (pedido.campanha_inicio || pedido.campanha_fim) {
    escrever("");
    escrever(
      `O cliente pediu a campanha de ${emDiaMes(pedido.campanha_inicio) || "(sem início)"} a ${emDiaMes(pedido.campanha_fim) || "(sem encerramento)"}.`,
    );
  }

  const materiais = composicaoDoPedido(pedido.composicao);
  if (materiais.length > 0) {
    escrever("");
    escrever("Os materiais que ele pediu:");
    for (const m of materiais) {
      const medida = [m.formato, m.dimensoes].filter(Boolean).join(" · ");
      // O SINGULAR QUANDO É UMA PEÇA SÓ: `SINGULAR_DO_TIPO` existe desde a
      // 0122 justamente porque o plural tirado por regra erra "Carrosséis" e
      // "Stories", e "1 Outros" no briefing que o Atendimento lê é o mesmo
      // erro de português que aquele mapa foi escrito para não cometer.
      const rotulo =
        m.quantidade === 1 ? SINGULAR_DO_TIPO[m.tipo] : ROTULO_DO_TIPO[m.tipo];
      escrever(`- ${m.quantidade} ${rotulo}${medida ? ` (${medida})` : ""}`);
    }
  }

  if (pedido.data_desejada) {
    escrever("");
    escrever(
      `O cliente gostaria para ${emDiaMes(pedido.data_desejada)}. É o desejo dele, não o prazo combinado — o prazo é o que a agência assumir aqui.`,
    );
  }

  return partes;
}

/** O briefing da demanda em texto puro — o que vai para `briefing_texto`. */
export function briefingDoPedido(
  pedido: PedidoParaOBriefing,
  campos: ReturnType<typeof camposDoRoteiro>,
): string {
  const briefing = pedido.descricao?.trim() ?? "";
  return partesDoBriefingDoPedido(pedido, campos)
    .map((p) => (p.tipo === "briefing" ? briefing : p.texto))
    .join("\n")
    .trim();
}

export function briefingRicoDoPedido(
  pedido: PedidoParaOBriefing & { briefing_rico?: unknown },
  campos: ReturnType<typeof camposDoRoteiro>,
): Json | null {
  const doc = pedido.briefing_rico as { content?: unknown } | null | undefined;
  const dentro = Array.isArray(doc?.content) ? doc.content : null;
  if (!dentro || dentro.length === 0) return null;

  const nos: unknown[] = [];
  for (const parte of partesDoBriefingDoPedido(pedido, campos)) {
    if (parte.tipo === "briefing") {
      nos.push(...dentro);
      continue;
    }
    // A LINHA VAZIA NÃO VIRA PARÁGRAFO: no texto ela é o que separa os blocos,
    // e num documento o parágrafo já tem o respiro dele — um vazio a cada duas
    // linhas dobraria o espaçamento do briefing inteiro.
    if (!parte.texto) continue;
    nos.push({
      type: "paragraph",
      content: [{ type: "text", text: parte.texto }],
    });
  }

  return { type: "doc", content: nos } as Json;
}

/** As respostas que faltam, pelo rótulo — para a frase dizer QUAIS. */
export function respostasQueFaltam(
  campos: CampoDoRoteiro[],
  respostas: Record<string, string>,
): string[] {
  return campos
    .filter((c) => c.obrigatorio && !String(respostas[c.chave] ?? "").trim())
    .map((c) => c.rotulo);
}

export function respostasParaLer(
  campos: CampoDoRoteiro[],
  respostas: Record<string, string>,
): { rotulo: string; valor: string; orfa: boolean }[] {
  const conhecidas = new Set(campos.map((c) => c.chave));

  const doRoteiro = campos
    .map((c) => ({
      rotulo: c.rotulo,
      valor: String(respostas[c.chave] ?? "").trim(),
      orfa: false,
    }))
    .filter((r) => r.valor.length > 0);

  const orfas = Object.entries(respostas)
    .filter(
      ([chave, valor]) =>
        !conhecidas.has(chave) && String(valor ?? "").trim().length > 0,
    )
    .map(([chave, valor]) => ({
      rotulo: chave,
      valor: String(valor).trim(),
      orfa: true,
    }));

  return [...doRoteiro, ...orfas];
}
