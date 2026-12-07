
import { ROTULOS_DE_PRESENCA } from "@/lib/dominio/full-days";
import { formatarMinutosCurto } from "@/lib/dominio/tempo";

/** Uma etapa que já ocupa aquele dia. A função devolve até cinco. */
export type ItemDoDia = {
  id: string;
  titulo: string;
  cliente: string | null;
  minutos: number;
  prazo: string | null;
};

export type DiaDeDisponibilidade = {
  data: string;
  diaUtil: boolean;
  capacidadeMinutos: number;
  /** `ferias`, `licenca`, `ausente`, `folga`, `feriado`, `fim_de_semana`, `evento`. */
  indisponivelMotivo: string | null;
  cargaMinutos: number;
  etapas: number;
  entregas: number;
  entregasMinutos: number;
  ocupacaoPct: number | null;
  evento: string | null;
  itens: ItemDoDia[];
};

const MOTIVOS_DO_DIA: Record<string, string> = {
  fim_de_semana: "Fim de semana",
  evento: "Em evento",
};

export function rotuloDoMotivo(motivo: string | null): string | null {
  if (!motivo) return null;
  return (
    MOTIVOS_DO_DIA[motivo] ??
    ROTULOS_DE_PRESENCA[motivo as keyof typeof ROTULOS_DE_PRESENCA] ??
    null
  );
}

const DO_CALENDARIO = new Set(["fim_de_semana", "feriado"]);

export function avisoDoDiaEscolhido(
  dia: DiaDeDisponibilidade | undefined,
  nome: string,
  dataLegivel: string,
): string | null {
  if (!dia) return null;

  const motivo = rotuloDoMotivo(dia.indisponivelMotivo);
  if (
    motivo &&
    dia.capacidadeMinutos === 0 &&
    dia.indisponivelMotivo !== null &&
    !DO_CALENDARIO.has(dia.indisponivelMotivo)
  ) {
    return `${nome} está em ${motivo.toLowerCase()} em ${dataLegivel}. Ficou registrado assim mesmo.`;
  }

  if (dia.ocupacaoPct !== null && dia.ocupacaoPct > 100) {
    return (
      `${nome} fica com ${formatarMinutosCurto(dia.cargaMinutos)} em ${dataLegivel}, ` +
      `e o dia tem ${formatarMinutosCurto(dia.capacidadeMinutos)}. Ficou registrado assim mesmo.`
    );
  }

  return null;
}

export type ResumoDoPeriodo = {
  /** Quantos dias o período cobre, de ponta a ponta. */
  dias: number;
  /** Quantos deles a pessoa de fato trabalha. */
  diasComCapacidade: number;
  cargaMinutos: number;
  capacidadeMinutos: number;
  /** Em quantos a carga passa da capacidade. */
  diasEstourados: number;
  /** Em quantos ela não está — day off, afastamento, ausência, evento. */
  diasIndisponiveis: number;
};

export function resumoDoPeriodo(dias: DiaDeDisponibilidade[]): ResumoDoPeriodo {
  let cargaMinutos = 0;
  let capacidadeMinutos = 0;
  let diasComCapacidade = 0;
  let diasEstourados = 0;
  let diasIndisponiveis = 0;

  for (const dia of dias) {
    cargaMinutos += dia.cargaMinutos;
    capacidadeMinutos += dia.capacidadeMinutos;
    if (dia.capacidadeMinutos > 0) diasComCapacidade += 1;
    if (dia.ocupacaoPct !== null && dia.ocupacaoPct > 100) diasEstourados += 1;
    // O DIA SEM CAPACIDADE SÓ CONTA COMO AUSÊNCIA QUANDO O MOTIVO É DA PESSOA:
    // fim de semana e feriado zeram a capacidade de todo mundo, e contá-los
    // faria um período de duas semanas acusar quatro ausências que não
    // existem. É o mesmo `DO_CALENDARIO` que o aviso de um dia já usa.
    if (
      dia.capacidadeMinutos === 0 &&
      dia.indisponivelMotivo !== null &&
      !DO_CALENDARIO.has(dia.indisponivelMotivo)
    ) {
      diasIndisponiveis += 1;
    }
  }

  return {
    dias: dias.length,
    diasComCapacidade,
    cargaMinutos,
    capacidadeMinutos,
    diasEstourados,
    diasIndisponiveis,
  };
}

export function avisoDoPeriodoEscolhido(
  dias: DiaDeDisponibilidade[],
  nome: string,
  dataLegivelDoPrimeiro: string,
): string | null {
  if (dias.length === 0) return null;
  if (dias.length === 1) {
    return avisoDoDiaEscolhido(dias[0], nome, dataLegivelDoPrimeiro);
  }

  const resumo = resumoDoPeriodo(dias);

  // A AUSÊNCIA VEM ANTES DA SOBRECARGA, e a ordem é a mesma do aviso de um
  // dia: "ela não está" é um fato mais duro que "ela fica apertada", e os
  // dois na mesma frase viram um parágrafo onde a pessoa precisa de uma linha.
  if (resumo.diasIndisponiveis > 0) {
    const d = resumo.diasIndisponiveis;
    return (
      `${nome} está fora em ${d} ${d === 1 ? "dia" : "dias"} deste período. ` +
      `Ficou registrado assim mesmo.`
    );
  }

  if (resumo.diasEstourados > 0) {
    return (
      `${nome} passa da capacidade em ${resumo.diasEstourados} dos ` +
      `${resumo.diasComCapacidade} dias úteis deste período. ` +
      `Ficou registrado assim mesmo.`
    );
  }

  return null;
}
