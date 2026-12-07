import type {
  Database,
  FeedbackPeriodicidade,
  FeedbackStatus,
} from "@/lib/supabase/database.types";

export type EntregaDoPeriodo = {
  concluidas: number;
  com_prazo: number;
  no_prazo: number;
  fora_do_prazo: number;
  sem_prazo: number;
  taxa_no_prazo: number | null;
  dias_de_atraso_media: number | null;
  minutos_reais: number;
};

export type PeriodoAnterior = {
  inicio: string;
  fim: string;
  concluidas: number;
  com_prazo: number;
  no_prazo: number;
  taxa_no_prazo: number | null;
  minutos_reais: number;
};

export type Calibracao = {
  etapas_medidas: number;
  minutos_estimados: number;
  minutos_reais: number;
  desvio_percentual: number | null;
  tendencia: "subestima" | "superestima" | "equilibrada" | null;
};

export type Qualidade = {
  conteudos_decididos: number;
  aprovados_de_prima: number;
  taxa_de_prima: number | null;
  rodadas_media: number | null;
};

export type PorNome = { nome: string; concluidas: number };
export type PalavraDoAjuste = { palavra: string; vezes: number };

export type MetricasDoFeedback = {
  periodo: { inicio: string; fim: string; dias: number };
  entrega: EntregaDoPeriodo;
  em_aberto_atrasadas: number;
  por_workflow: PorNome[];
  por_cliente: PorNome[];
  periodo_anterior: PeriodoAnterior;
  calibracao: Calibracao;
  calibracao_por_workflow: {
    nome: string;
    etapas: number;
    desvio_percentual: number | null;
  }[];
  qualidade: Qualidade;
  palavras_nos_pedidos_de_ajuste: PalavraDoAjuste[];
  desenvolvimento: {
    itens: { titulo: string; concluidos: number }[];
    /** As tags dos itens concluídos. Eram as skills, que saíram com o material. */
    etiquetas_estudadas: string[];
    workflows_novos: string[];
  };
};

export type ContextoDoFeedback = {
  ausencia: {
    dias_fora: number;
    dias_uteis_no_periodo: number;
    proporcao_fora: number | null;
    por_tipo: { tipo: string; dias: number }[];
  };
  carga: {
    minutos_comprometidos: number;
    capacidade_minutos_dia: number;
    dias_uteis: number;
    etapas_datadas: number;
    etapas_sem_estimativa: number;
    /** NULA quando não há estimativa suficiente para a conta valer. */
    proporcao_da_capacidade: number | null;
  };
  espera_por_aprovacao: {
    horas_interna: number;
    horas_cliente: number;
    rodadas_ainda_pendentes: number;
  };
  clientes_com_retrabalho: {
    nome: string;
    rodadas_media: number;
    media_das_contas: number;
  }[];
  /** Frases prontas, em português, para o prompt usar ao RELATIVIZAR. */
  ressalvas: string[];
};

export const PROMPT_VERSAO = "3h.1";

export const MODELO_PADRAO = "claude-opus-5-5";

export const ROTULOS_DE_STATUS: Record<FeedbackStatus, string> = {
  gerando: "Gerando",
  rascunho: "Rascunho",
  revisado: "Revisado",
  enviado: "Enviado",
  descartado: "Descartado",
  dados_insuficientes: "Sem dados suficientes",
};

export const ROTULOS_DE_PERIODICIDADE: Record<FeedbackPeriodicidade, string> = {
  mensal: "Mensal",
  trimestral: "Trimestral",
};

export const ROTULOS_DE_ALERTA_DE_CARGA: Record<string, string> = {
  sobrecarga: "Sobrecarga",
  ociosidade: "Carga baixa",
  gargalo_aprovacao: "Gargalo no aval interno",
  retrabalho_por_cliente: "Retrabalho por cliente",
};

export const EXPLICACAO_DO_ALERTA: Record<string, string> = {
  sobrecarga:
    "Recebeu mais trabalho do que a capacidade em dois períodos seguidos. Volume não entregue aqui não é falha de quem recebeu.",
  ociosidade:
    "Recebeu menos da metade da capacidade. Entrega baixa aqui é distribuição de trabalho.",
  gargalo_aprovacao:
    "As entregas ficaram muito tempo esperando o aval interno da agência. Esse tempo não é atraso de quem produziu.",
  retrabalho_por_cliente:
    "Esta conta pede bem mais rodadas que a média. Quem a atende não está entregando pior.",
};

export function periodoFechadoAnterior(
  hoje: string,
  periodicidade: FeedbackPeriodicidade,
): { inicio: string; fim: string } {
  const [ano, mes] = hoje.split("-").map(Number);

  if (periodicidade === "mensal") {
    const anoAnterior = mes === 1 ? ano - 1 : ano;
    const mesAnterior = mes === 1 ? 12 : mes - 1;
    return {
      inicio: `${anoAnterior}-${dois(mesAnterior)}-01`,
      fim: ultimoDia(anoAnterior, mesAnterior),
    };
  }

  // O trimestre civil em que o dia de hoje NÃO está: 1-3, 4-6, 7-9, 10-12.
  const trimestreAtual = Math.floor((mes - 1) / 3);
  const anoDoAnterior = trimestreAtual === 0 ? ano - 1 : ano;
  const trimestreAnterior = trimestreAtual === 0 ? 3 : trimestreAtual - 1;
  const primeiroMes = trimestreAnterior * 3 + 1;
  const ultimoMes = primeiroMes + 2;
  return {
    inicio: `${anoDoAnterior}-${dois(primeiroMes)}-01`,
    fim: ultimoDia(anoDoAnterior, ultimoMes),
  };
}

function dois(n: number) {
  return String(n).padStart(2, "0");
}

function ultimoDia(ano: number, mes: number) {
  // Dia 0 do mês seguinte é o último do mês pedido, e `Date.UTC` evita o fuso
  // do processo mexer na virada.
  const d = new Date(Date.UTC(ano, mes, 0));
  return `${d.getUTCFullYear()}-${dois(d.getUTCMonth() + 1)}-${dois(d.getUTCDate())}`;
}

const COMPARACAO_COM_TERCEIROS = [
  "da equipe",
  "do time",
  "que a equipe",
  "que o time",
  "colega",
  "colegas",
  "média da equipe",
  "media da equipe",
  "acima da média",
  "acima da media",
  "abaixo da média",
  "abaixo da media",
  "melhor que",
  "melhor do que",
  "pior que",
  "pior do que",
  "mais que os outros",
  "em relação aos outros",
  "em relacao aos outros",
  "comparado aos",
  "comparada aos",
  "entre os que",
  "ranking",
  "primeiro lugar",
  "destaque do mês",
  "destaque do mes",
];

const JULGAMENTO_DE_CARATER = [
  "dedicada",
  "dedicado",
  "dedicação",
  "dedicacao",
  "comprometida",
  "comprometido",
  "comprometimento",
  "desmotivada",
  "desmotivado",
  "desmotivação",
  "desmotivacao",
  "preguiçosa",
  "preguicosa",
  "preguiçoso",
  "preguicoso",
  "proativa",
  "proativo",
  "proatividade",
  "esforçada",
  "esforcada",
  "esforçado",
  "esforcado",
  "engajada",
  "engajado",
  "engajamento",
  "atitude",
  "postura",
  "força de vontade",
  "forca de vontade",
  "descuido",
  "desleixo",
  "relapsa",
  "relapso",
];

const ELOGIO_VAZIO = [
  "excelente trabalho",
  "ótimo trabalho",
  "otimo trabalho",
  "continue assim",
  "você é essencial",
  "voce e essencial",
  "você é fundamental",
  "voce e fundamental",
  "parabéns",
  "parabens",
  "impecável",
  "impecavel",
  "sensacional",
  "incrível",
  "incrivel",
  "sem palavras",
  "orgulho da equipe",
];

const NOTA_OU_CONCEITO = [
  "nota ",
  "sua nota",
  "conceito ",
  "estrela",
  "classificação",
  "classificacao",
  "avaliação de desempenho",
  "avaliacao de desempenho",
  "de 10",
  "★",
];

export type AlertaDoTexto = {
  /** `comparacao` | `carater` | `elogio` | `nota` | `numero` | `tamanho` */
  tipo: string;
  /** A frase que quem revisa lê, em português, nomeando o que foi achado. */
  frase: string;
};

export function verificarOTexto(
  texto: string,
  metricas: unknown,
  contexto: unknown,
): AlertaDoTexto[] {
  const achados: AlertaDoTexto[] = [];
  const baixo = semAcentoEBaixo(texto);

  const familias: [string, string[], (t: string) => string][] = [
    [
      "comparacao",
      COMPARACAO_COM_TERCEIROS,
      (t) =>
        `O texto compara esta pessoa com outras ("${t}"). A única comparação permitida é com o período anterior dela.`,
    ],
    [
      "carater",
      JULGAMENTO_DE_CARATER,
      (t) =>
        `O texto julga atitude ou motivação ("${t}"). Os dados mostram o que aconteceu, não por quê.`,
    ],
    [
      "elogio",
      ELOGIO_VAZIO,
      (t) => `O texto traz elogio genérico ou frase motivacional ("${t}").`,
    ],
    [
      "nota",
      NOTA_OU_CONCEITO,
      (t) =>
        `O texto parece dar nota, conceito ou classificação ("${t}"). Isto não existe no módulo.`,
    ],
  ];

  for (const [tipo, termos, frase] of familias) {
    for (const termo of termos) {
      if (baixo.includes(semAcentoEBaixo(termo))) {
        achados.push({ tipo, frase: frase(termo.trim()) });
      }
    }
  }

  // TODO NÚMERO CITADO PRECISA EXISTIR NOS DADOS. É a checagem que separa um
  // texto escrito a partir das métricas de um texto que soa como se fosse.
  const permitidos = numerosPermitidos(metricas, contexto);
  for (const n of numerosDoTexto(texto)) {
    if (!permitidos.has(chaveDoNumero(n))) {
      achados.push({
        tipo: "numero",
        frase: `O texto cita o número ${n}, que não está nas métricas. Confira se ele foi inventado ou calculado pela IA.`,
      });
    }
  }

  // O tamanho é regra do prompt, e vale conferir porque as duas pontas doem:
  // um texto de 60 palavras não olhou os dados, e um de 500 não vai ser lido.
  const palavras = texto.trim().split(/\s+/).filter(Boolean).length;
  if (palavras > 0 && (palavras < 120 || palavras > 320)) {
    achados.push({
      tipo: "tamanho",
      frase: `O texto tem ${palavras} palavras, fora da faixa de 150 a 250 que o prompt pede.`,
    });
  }

  return achados;
}

export function numerosDoTexto(texto: string): number[] {
  const achados: number[] = [];
  // Sem o `(?<![\w])`, "A4" e "h2" viram números; sem o `(?![\w])`, "3x" vira.
  const re = /(?<![\w.,])\d+(?:[.,]\d+)*(?![\w])/g;
  for (const m of texto.matchAll(re)) {
    const n = normalizarNumero(m[0]);
    if (n !== null) achados.push(n);
  }
  return achados;
}

function normalizarNumero(bruto: string): number | null {
  // `1.234` e `1,234` são mil duzentos e trinta e quatro; `12,5` é doze e meio.
  const partes = bruto.split(/[.,]/);
  let texto: string;
  if (partes.length === 1) {
    texto = partes[0];
  } else {
    const ultima = partes[partes.length - 1];
    texto =
      ultima.length === 3
        ? partes.join("")
        : `${partes.slice(0, -1).join("")}.${ultima}`;
  }
  const n = Number(texto);
  return Number.isFinite(n) ? n : null;
}

function numerosPermitidos(metricas: unknown, contexto: unknown): Set<string> {
  const permitidos = new Set<string>();

  const guardar = (n: number) => {
    permitidos.add(chaveDoNumero(n));
    permitidos.add(chaveDoNumero(Math.round(n)));
    permitidos.add(chaveDoNumero(Math.round(n * 10) / 10));
  };

  const andar = (v: unknown): void => {
    if (typeof v === "number") {
      guardar(v);
      // Minutos viram horas: o texto fala "2h 30min" ou "2,5 horas", e os
      // dados vêm em minutos desde o Sprint 3B.
      if (Number.isInteger(v) && v >= 60) {
        guardar(v / 60);
        guardar(Math.floor(v / 60));
        guardar(v % 60);
      }
      return;
    }
    if (typeof v === "string") {
      // As datas do período: `2027-04-01` autoriza 2027, 4, 1, 04 e 01.
      for (const m of v.matchAll(/\d+/g)) guardar(Number(m[0]));
      return;
    }
    if (Array.isArray(v)) {
      for (const item of v) andar(item);
      return;
    }
    if (v && typeof v === "object") {
      for (const item of Object.values(v)) andar(item);
    }
  };

  andar(metricas);
  andar(contexto);
  return permitidos;
}

function chaveDoNumero(n: number) {
  // Uma casa decimal é a precisão que as métricas usam, e comparar por string
  // evita a surpresa de `0.1 + 0.2` no meio de um `Set` de números.
  return (Math.round(n * 10) / 10).toFixed(1);
}

function semAcentoEBaixo(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export function lerMetricas(bruto: unknown): MetricasDoFeedback | null {
  if (!bruto || typeof bruto !== "object") return null;
  return bruto as MetricasDoFeedback;
}

export function lerContexto(bruto: unknown): ContextoDoFeedback | null {
  if (!bruto || typeof bruto !== "object") return null;
  return bruto as ContextoDoFeedback;
}

export function lerAlertas(bruto: unknown): AlertaDoTexto[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.filter(
    (a): a is AlertaDoTexto =>
      !!a && typeof a === "object" && typeof (a as AlertaDoTexto).frase === "string",
  );
}

export function variacao(agora: number | null, antes: number | null) {
  if (agora === null || antes === null) return null;
  return Math.round((agora - antes) * 10) / 10;
}

export type Pessoa = { id: string; nome: string; avatar_url: string | null };

export type RelatorioDeFeedback =
  Database["public"]["Tables"]["feedback_reports"]["Row"] & {
    pessoa: Pessoa | null;
    revisor: Pessoa | null;
  };

export type RespostaDoFeedback =
  Database["public"]["Tables"]["feedback_replies"]["Row"] & {
    autor: Pessoa | null;
  };

export type AlertaDeCarga =
  Database["public"]["Tables"]["workload_alerts"]["Row"] & {
    pessoa: Pessoa | null;
  };

export type ConfigDoFeedback =
  Database["public"]["Tables"]["feedback_config"]["Row"] & {
    revisor: Pessoa | null;
  };

export type LinhaDaFila = {
  userId: string;
  nome: string;
  concluidas: number;
  jaTem: boolean;
  statusAtual: FeedbackStatus | null;
  relatorioId: string | null;
};
