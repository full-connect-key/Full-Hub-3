import type { HrRequest, HrStatus, HrTipo, PresencaStatus } from "@/lib/supabase/database.types";

export const DIAS_DE_DESCANSO_PADRAO = 15;

export const PRIMEIRO_MES_DO_CALENDARIO = "2025-01";
export const ULTIMO_MES_DO_CALENDARIO = "2030-12";

export const ROTULOS_DE_TIPO: Record<HrTipo, string> = {
  ferias: "Day off",
  licenca: "Afastamento",
  ausencia: "Ausência pontual",
};

export const ROTULOS_DE_STATUS: Record<HrStatus, string> = {
  pendente: "Aguardando retorno",
  aprovada: "De acordo",
  reprovada: "Remarcar",
  cancelada: "Cancelada",
};

export const ROTULOS_DE_PRESENCA: Record<PresencaStatus, string> = {
  presente: "Disponível",
  remoto: "Remoto",
  ferias: "Day off",
  licenca: "Afastado",
  ausente: "Ausente",
  // "Folga" pressupõe jornada, e jornada pressupõe vínculo. O que este estado
  // diz de verdade é que ninguém contou com a pessoa naquele dia.
  folga: "Sem alocação",
  feriado: "Feriado",
};

export const CORES_DE_PRESENCA: Record<PresencaStatus, string> = {
  presente: "bg-success",
  remoto: "bg-accent-strong",
  ferias: "bg-ferias",
  licenca: "bg-warning",
  ausente: "bg-danger",
  folga: "bg-neutral",
  feriado: "listrado",
};

export const PRESENCAS_DE_AUSENCIA: PresencaStatus[] = [
  "ferias",
  "licenca",
  "ausente",
];

export function estaFora(status: PresencaStatus): boolean {
  return PRESENCAS_DE_AUSENCIA.includes(status);
}

export function coberturaDaArea(
  dias: string[],
  statusPorDia: (dia: string) => PresencaStatus[],
): Map<string, number> {
  const contagem = new Map<string, number>();
  for (const dia of dias) {
    contagem.set(dia, statusPorDia(dia).filter(estaFora).length);
  }
  return contagem;
}

export const PRESENCAS_EDITAVEIS: PresencaStatus[] = [
  "presente",
  "remoto",
  "folga",
  "ausente",
];

/** O tipo de pedido vira o status do dia na matriz. */
export function presencaDoTipo(tipo: HrTipo): PresencaStatus {
  if (tipo === "ferias") return "ferias";
  if (tipo === "licenca") return "licenca";
  return "ausente";
}

export function contarDiasUteis(
  inicioISO: string,
  fimISO: string,
  feriados: Set<string>,
): number {
  const inicio = lerData(inicioISO);
  const fim = lerData(fimISO);
  if (!inicio || !fim || fim < inicio) return 0;

  let total = 0;
  const cursor = new Date(inicio);
  while (cursor <= fim) {
    if (ehDiaUtil(cursor, feriados)) total += 1;
    cursor.setDate(cursor.getDate() + 1);
  }
  return total;
}

export function contarDiasDoPedido(
  tipo: HrTipo,
  inicioISO: string,
  fimISO: string,
  feriados: Set<string>,
): number {
  if (tipo !== "ferias") return contarDiasUteis(inicioISO, fimISO, feriados);

  const inicio = lerData(inicioISO);
  const fim = lerData(fimISO);
  if (!inicio || !fim || fim < inicio) return 0;

  return diasEntre(inicioISO, fimISO).length;
}

export function rotuloDosDias(tipo: HrTipo, dias: number): string {
  const plural = dias === 1 ? "dia" : "dias";
  if (tipo === "ferias") return `${dias} ${plural} corrido${dias === 1 ? "" : "s"}`;
  return `${dias} ${plural} ${dias === 1 ? "útil" : "úteis"}`;
}

export function ehDiaUtil(data: Date, feriados: Set<string>): boolean {
  const semana = data.getDay();
  if (semana === 0 || semana === 6) return false;
  return !feriados.has(paraISO(data));
}

/** Todos os dias entre duas datas, inclusive. */
export function diasEntre(inicioISO: string, fimISO: string): string[] {
  const inicio = lerData(inicioISO);
  const fim = lerData(fimISO);
  if (!inicio || !fim || fim < inicio) return [];

  const dias: string[] = [];
  const cursor = new Date(inicio);
  while (cursor <= fim) {
    dias.push(paraISO(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dias;
}

export function lerData(iso: string): Date | null {
  const partes = iso.split("-").map(Number);
  if (partes.length !== 3 || partes.some(Number.isNaN)) return null;
  const [ano, mes, dia] = partes;
  const data = new Date(ano, mes - 1, dia);
  return Number.isNaN(data.getTime()) ? null : data;
}

export function paraISO(data: Date): string {
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${data.getFullYear()}-${mes}-${dia}`;
}

/** Ordena duas datas, para a seleção funcionar de trás para a frente também. */
export function ordenar(a: string, b: string): [string, string] {
  return a <= b ? [a, b] : [b, a];
}

export type BloqueioDeArea = { dia: string; nomes: string[] };

/** Os dias do intervalo em que alguém da área já está fora, na ordem. */
export function bloqueiosNoIntervalo(
  inicio: string,
  fim: string,
  bloqueados: Record<string, string[]>,
): BloqueioDeArea[] {
  const [de, ate] = ordenar(inicio, fim);
  const encontrados: BloqueioDeArea[] = [];
  for (const dia of diasEntre(de, ate)) {
    const nomes = bloqueados[dia];
    if (nomes && nomes.length > 0) encontrados.push({ dia, nomes });
  }
  return encontrados;
}

export function motivoDoBloqueio(bloqueios: BloqueioDeArea[], area: string): string {
  if (bloqueios.length === 0) return "";

  const nomes = [...new Set(bloqueios.flatMap((b) => b.nomes))];
  const quem =
    nomes.length === 1
      ? `${nomes[0]} já está fora`
      : `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)} já estão fora`;

  const dias = bloqueios.map((b) => formatarDiaMes(b.dia));
  const quando =
    dias.length === 1
      ? `em ${dias[0]}`
      : dias.length <= 3
        ? `em ${dias.slice(0, -1).join(", ")} e ${dias.at(-1)}`
        : `em ${dias.length} dias desse período, a partir de ${dias[0]}`;

  return `${quem} ${quando}. Você e ${nomes.length === 1 ? "essa pessoa" : "essas pessoas"} são do ${area} — escolha outro período ou combine com ${nomes.length === 1 ? "ela" : "elas"}.`;
}

export type DiaCombinado = { tipo: HrTipo; status: HrStatus };

type PedidoParaOCalendario = {
  tipo: HrTipo;
  status: HrStatus;
  data_inicio: string;
  data_fim: string;
};

/** Dia ISO → o período meu que já o ocupa. */
export function diasJaCombinados(
  solicitacoes: PedidoParaOCalendario[],
): Record<string, DiaCombinado> {
  const mapa: Record<string, DiaCombinado> = {};
  for (const pedido of solicitacoes) {
    if (pedido.status !== "pendente" && pedido.status !== "aprovada") continue;
    for (const dia of diasEntre(pedido.data_inicio, pedido.data_fim)) {
      // O APROVADO GANHA DO PENDENTE quando os dois cobrem o mesmo dia. Não
      // deveria acontecer — a trava do banco impede —, e acontece em base
      // antiga ou escrita à mão. Entre as duas verdades, a que vale é a
      // combinada.
      if (mapa[dia]?.status === "aprovada") continue;
      mapa[dia] = { tipo: pedido.tipo, status: pedido.status };
    }
  }
  return mapa;
}

export function rotuloDoDiaCombinado(combinado: DiaCombinado): string {
  return ROTULOS_DE_TIPO[combinado.tipo];
}

/** Os dias do intervalo que já são de um período meu, na ordem. */
export function combinadosNoIntervalo(
  inicio: string,
  fim: string,
  combinados: Record<string, DiaCombinado>,
): { dia: string; combinado: DiaCombinado }[] {
  const [de, ate] = ordenar(inicio, fim);
  const encontrados: { dia: string; combinado: DiaCombinado }[] = [];
  for (const dia of diasEntre(de, ate)) {
    const combinado = combinados[dia];
    if (combinado) encontrados.push({ dia, combinado });
  }
  return encontrados;
}

export function motivoDoCombinado(
  encontrados: { dia: string; combinado: DiaCombinado }[],
): string {
  if (encontrados.length === 0) return "";

  const dias = encontrados.map((e) => formatarDiaMes(e.dia));
  const quando =
    dias.length === 1
      ? `em ${dias[0]}`
      : dias.length <= 3
        ? `em ${dias.slice(0, -1).join(", ")} e ${dias.at(-1)}`
        : `em ${dias.length} dias desse período, a partir de ${dias[0]}`;

  // O TIPO É O DO PRIMEIRO DIA, e não uma lista: dois períodos meus diferentes
  // dentro do mesmo intervalo é caso raro, e nomear os dois daria uma frase
  // que ninguém lê até o fim. O que decide a saída é o STATUS, e esse a frase
  // carrega inteiro.
  const { tipo, status } = encontrados[0].combinado;
  const nome = ROTULOS_DE_TIPO[tipo];

  return status === "pendente"
    ? `Você já pediu ${nome} ${quando}, e esse pedido ainda espera resposta. Cancele-o em "Meus períodos" ou escolha outras datas.`
    : `Você já tem ${nome} combinado ${quando}. Dois períodos seus não podem cobrir o mesmo dia.`;
}

/** "08/09". Sem date-fns para esta função continuar pura e sem locale. */
function formatarDiaMes(iso: string): string {
  const [, mes, dia] = iso.split("-");
  return `${dia}/${mes}`;
}

export type BlocoDeAusencia = {
  nome: string;
  /** O primeiro dia do bloco, em ISO — é por ele que a lista ordena. */
  inicio: string;
  fim: string;
};

export function blocosDeAusencia(
  bloqueados: Record<string, string[]>,
  hojeISO: string,
  feriados: Set<string>,
): BlocoDeAusencia[] {
  const porPessoa = new Map<string, string[]>();
  for (const [dia, nomes] of Object.entries(bloqueados)) {
    for (const nome of nomes) {
      const dias = porPessoa.get(nome);
      if (dias) dias.push(dia);
      else porPessoa.set(nome, [dia]);
    }
  }

  const blocos: BlocoDeAusencia[] = [];
  for (const [nome, dias] of porPessoa) {
    const ordenados = [...dias].sort();
    let inicio = ordenados[0];
    let anterior = ordenados[0];

    for (const dia of ordenados.slice(1)) {
      if (temDiaUtilEntre(anterior, dia, feriados)) {
        blocos.push({ nome, inicio, fim: anterior });
        inicio = dia;
      }
      anterior = dia;
    }
    blocos.push({ nome, inicio, fim: anterior });
  }

  return blocos
    .filter((bloco) => bloco.fim >= hojeISO)
    .sort((a, b) => a.inicio.localeCompare(b.inicio) || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Há pelo menos um dia de trabalho estritamente entre os dois? */
function temDiaUtilEntre(depoisDe: string, antesDe: string, feriados: Set<string>): boolean {
  const cursor = lerData(depoisDe);
  const fim = lerData(antesDe);
  if (!cursor || !fim) return true;

  cursor.setDate(cursor.getDate() + 1);
  while (cursor < fim) {
    if (ehDiaUtil(cursor, feriados)) return true;
    cursor.setDate(cursor.getDate() + 1);
  }
  return false;
}

export function faixaDoBloco(bloco: BlocoDeAusencia, hojeISO: string): string {
  const anoDeHoje = hojeISO.slice(0, 4);
  const outroAno =
    bloco.inicio.slice(0, 4) !== anoDeHoje || bloco.fim.slice(0, 4) !== anoDeHoje;

  const escrever = (iso: string) =>
    outroAno ? `${formatarDiaMes(iso)}/${iso.slice(2, 4)}` : formatarDiaMes(iso);

  return bloco.inicio === bloco.fim
    ? escrever(bloco.inicio)
    : `${escrever(bloco.inicio)} a ${escrever(bloco.fim)}`;
}

export function podeCancelar(
  pedido: Pick<HrRequest, "status" | "data_inicio">,
  hojeISO: string,
): boolean {
  if (pedido.status === "pendente") return true;
  if (pedido.status !== "aprovada") return false;
  return pedido.data_inicio >= hojeISO;
}
