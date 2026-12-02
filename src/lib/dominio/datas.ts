export const FUSO_DA_AGENCIA = "America/Sao_Paulo";

export function hojeNaAgencia(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_DA_AGENCIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
}

export function horaNaAgencia(instante: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO_DA_AGENCIA,
    hour: "2-digit",
    minute: "2-digit",
  }).format(instante);
}

export function fimDaSemanaNaAgencia(agora: Date = new Date()): string {
  const base = new Date(`${hojeNaAgencia(agora)}T00:00:00Z`);
  const diaDaSemana = base.getUTCDay(); // 0 = domingo
  base.setUTCDate(base.getUTCDate() + (diaDaSemana === 0 ? 0 : 7 - diaDaSemana));
  return base.toISOString().slice(0, 10);
}

export function saudacaoDaAgencia(agora: Date = new Date()): string {
  const hora = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: FUSO_DA_AGENCIA,
      hour: "2-digit",
      hour12: false,
    }).format(agora),
  );
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

export function somarDias(data: string, quantos: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + quantos);
  return d.toISOString().slice(0, 10);
}

export function segundaDaSemana(data: string): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export const MESES_POR_EXTENSO = [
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

/** `2027-09-01` → "Setembro de 2027". Aceita `2027-09` também. */
export function mesPorExtenso(competencia: string): string {
  const [ano, mes] = competencia.split("-");
  return `${MESES_POR_EXTENSO[Number(mes) - 1] ?? mes} de ${ano}`;
}

/** "2027-09" → o primeiro dia, que é como a competência é gravada. */
export function competenciaDoMes(mes: string): string {
  return `${mes}-01`;
}

/** "2027-09-01" → "2027-09". O inverso de `competenciaDoMes`. */
export function mesDaCompetencia(competencia: string): string {
  return competencia.slice(0, 7);
}
