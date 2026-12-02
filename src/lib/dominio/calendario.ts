import type { EventoTipo, TipoNoCalendario } from "@/lib/supabase/database.types";

export const VISOES = ["mes", "semana"] as const;
export type VisaoDoCalendario = (typeof VISOES)[number];

export const ROTULOS_DE_VISAO: Record<VisaoDoCalendario, string> = {
  mes: "Mês",
  semana: "Semana",
};

export function ehVisao(valor: unknown): valor is VisaoDoCalendario {
  return typeof valor === "string" && (VISOES as readonly string[]).includes(valor);
}

export const TIPOS_DE_EVENTO = [
  "evento_fullers",
  "convencao",
  "feira",
  "lancamento",
  "reuniao",
  "treinamento",
  "feriado_cliente",
  "outro",
] as const satisfies readonly EventoTipo[];

export const ROTULOS_DE_TIPO_DE_EVENTO: Record<EventoTipo, string> = {
  evento_fullers: "Eventos Fullers",
  convencao: "Convenção",
  feira: "Feira",
  lancamento: "Lançamento",
  reuniao: "Reunião",
  treinamento: "Treinamento",
  feriado_cliente: "Feriado do cliente",
  outro: "Outro",
};

export const COR_DO_TIPO_DE_EVENTO: Record<EventoTipo, string> = {
  evento_fullers: "bg-accent text-accent-foreground",
  convencao: "bg-roxo-soft text-roxo",
  feira: "bg-roxo-soft text-roxo",
  lancamento: "bg-success-soft text-success",
  reuniao: "bg-muted text-text-secondary",
  treinamento: "bg-muted text-text-secondary",
  feriado_cliente: "bg-warning-soft text-warning",
  outro: "bg-muted text-text-secondary",
};

export function tipoDoEvento(item: ItemDoCalendario): EventoTipo {
  return (TIPOS_DE_EVENTO as readonly string[]).includes(item.status ?? "")
    ? (item.status as EventoTipo)
    : "outro";
}

export const COR_DO_ANIVERSARIO = "bg-rosa-soft text-rosa";

/** O que a pessoa lê. O chip mostra o NOME; a palavra fica no `title`. */
export const ROTULO_DO_ANIVERSARIO = "Aniversário";

/** Veio da ficha da equipe, e não de `events`. */
export function ehAniversario(item: ItemDoCalendario): boolean {
  return item.tipo === "aniversario";
}

export const COR_DO_FERIADO = "bg-warning-soft text-warning";

/** O que a pessoa lê. O chip mostra o NOME do feriado; a palavra fica no `title`. */
export const ROTULO_DO_FERIADO = "Feriado";

/** Veio de `holidays`, e não de `events`. */
export function ehFeriado(item: ItemDoCalendario): boolean {
  return item.tipo === "feriado";
}

export function abreDetalhe(item: ItemDoCalendario): boolean {
  return item.tipo === "evento";
}

/** A cor do chip. Par nomeado, nunca opacidade. */
export function corDoEvento(item: ItemDoCalendario): string {
  if (ehAniversario(item)) return COR_DO_ANIVERSARIO;
  if (ehFeriado(item)) return COR_DO_FERIADO;
  return COR_DO_TIPO_DE_EVENTO[tipoDoEvento(item)];
}

/** O que a pessoa lê: "Feira", "Convenção". Nunca a chave do enum. */
export function rotuloDoEvento(item: ItemDoCalendario): string {
  if (ehAniversario(item)) return ROTULO_DO_ANIVERSARIO;
  if (ehFeriado(item)) return ROTULO_DO_FERIADO;
  return ROTULOS_DE_TIPO_DE_EVENTO[tipoDoEvento(item)];
}

// ---------------------------------------------------------------------------
// O ITEM
// ---------------------------------------------------------------------------

export type ItemDoCalendario = {
  id: string;
  /**
   * Um valor só desde a 0105, e ele fica: a view o escreve, o `.ics` o usa no
   * `UID`, e tirá-lo daqui seria churn no mapeamento do Row sem nada em troca.
   */
  tipo: TipoNoCalendario;
  titulo: string;
  dataInicio: string;
  dataFim: string;
  clientId: string | null;
  cliente: string | null;
  status: string | null;
  link: string;
};

export function ocupaODia(item: ItemDoCalendario, dia: string): boolean {
  return dia >= item.dataInicio && dia <= item.dataFim;
}

/** Mais de um dia: é faixa no topo da semana, e não item da lista do dia. */
export function ehFaixa(item: ItemDoCalendario): boolean {
  return item.dataFim > item.dataInicio;
}

export type PessoaDoCalendario = {
  id: string;
  nome: string;
  avatar_url: string | null;
};

export type EventoDetalhado = {
  id: string;
  nome: string;
  descricao: string | null;
  tipo: EventoTipo;
  clientId: string | null;
  cliente: string | null;
  dataInicio: string;
  dataFim: string;
  diaInteiro: boolean;
  horaInicio: string | null;
  horaFim: string | null;
  local: string | null;
  link: string | null;
  bloqueiaFerias: boolean;
  participantes: { id: string; nome: string; avatar_url: string | null }[];
};

export type NivelDeCarga = "vazio" | "folgado" | "cheio" | "estourado";

export function nivelDaCarga(
  carga: { minutos: number; etapas: number },
  capacidadeMinutos: number,
): NivelDeCarga {
  if (carga.etapas === 0) return "vazio";
  if (capacidadeMinutos <= 0) return "cheio";
  const fracao = carga.minutos / capacidadeMinutos;
  if (fracao > 1) return "estourado";
  if (fracao >= 0.8) return "cheio";
  return "folgado";
}

export const COR_DO_NIVEL: Record<NivelDeCarga, string> = {
  vazio: "bg-muted",
  folgado: "bg-success-soft",
  cheio: "bg-warning-soft",
  estourado: "bg-danger-soft",
};

export const ROTULOS_DE_NIVEL: Record<NivelDeCarga, string> = {
  vazio: "sem etapa no dia",
  folgado: "com folga",
  cheio: "quase cheio",
  estourado: "acima da capacidade",
};

function escapar(texto: string): string {
  return texto
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

const semTraco = (iso: string) => iso.replace(/-/g, "");

/** O dia seguinte, em ISO. `DTEND` do iCalendar é EXCLUSIVO em evento de dia inteiro. */
function diaSeguinte(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function montarIcs(itens: ItemDoCalendario[], agoraISO: string): string {
  const carimbo = `${semTraco(agoraISO.slice(0, 10))}T000000Z`;

  const linhas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Full Connect Key//Full Hub//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  for (const item of itens) {
    linhas.push(
      "BEGIN:VEVENT",
      `UID:${item.tipo}-${item.id}@fullhub`,
      `DTSTAMP:${carimbo}`,
      `DTSTART;VALUE=DATE:${semTraco(item.dataInicio)}`,
      `DTEND;VALUE=DATE:${semTraco(diaSeguinte(item.dataFim))}`,
      `SUMMARY:${escapar(item.titulo)}`,
      // O TIPO DO EVENTO, e não mais o nome da camada: com uma origem só,
      // `CATEGORIES:Eventos` em toda linha é uma categoria que não categoriza.
      // "Feira", "Convenção" e "Feriado do cliente" é o que o Google mostra.
      `CATEGORIES:${escapar(rotuloDoEvento(item))}`,
    );
    if (item.cliente) linhas.push(`DESCRIPTION:${escapar(item.cliente)}`);
    linhas.push("END:VEVENT");
  }

  linhas.push("END:VCALENDAR");
  return linhas.join("\r\n");
}
