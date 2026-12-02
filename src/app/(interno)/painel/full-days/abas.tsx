"use client";

import {
  BadgeCheck,
  CalendarRange,
  ChartColumn,
  Grid3x3,
  History,
  PartyPopper,
} from "lucide-react";

import { BarraDeContexto, type SecaoDoModulo } from "@/components/shared/barra-de-contexto";
import { ANCORAS } from "@/lib/tour/ancoras";

export type Aba =
  | "matriz"
  | "relatorio"
  | "solicitar"
  | "aprovacoes"
  | "lancamentos"
  | "feriados";

const ROTULOS: Record<Aba, { rotulo: string; Icone: typeof Grid3x3 }> = {
  matriz: { rotulo: "Matriz da Equipe", Icone: Grid3x3 },
  relatorio: { rotulo: "Relatório Gerencial", Icone: ChartColumn },
  solicitar: { rotulo: "Propor período", Icone: CalendarRange },
  aprovacoes: { rotulo: "Pedidos da equipe", Icone: BadgeCheck },
  lancamentos: { rotulo: "Registrar período", Icone: History },
  // "FERIADOS" e não "Calendário": a palavra "calendário" neste produto é o
  // Calendário Full, que é outro módulo na barra lateral — a mesma palavra
  // para duas telas é como se aprende a procurar na errada.
  feriados: { rotulo: "Feriados", Icone: PartyPopper },
};

export function AbasDoFullDays({
  atual,
  visiveis,
  acoes,
}: {
  atual: Aba;
  visiveis: Aba[];
  acoes?: React.ReactNode;
}) {
  const secoes: SecaoDoModulo<Aba>[] = visiveis.map((aba) => ({
    chave: aba,
    ...ROTULOS[aba],
    // A ÚNICA COM ÂNCORA, e é a do passo do sócio: responder aos períodos é a
    // coisa deste módulo que só ele faz. As outras quatro são o trabalho de
    // todo mundo, e a tela abre numa delas.
    ancora: aba === "aprovacoes" ? ANCORAS.abaAprovacoesFullDays : undefined,
  }));

  return (
    <BarraDeContexto
      rotuloAcessivel="Seções do Day Off"
      titulo="Day Off"
      atual={atual}
      secoes={secoes}
      acoes={acoes}
      // A fila é da seção de pedidos; carregá-la para a matriz confundiria a
      // leitura da URL sem mudar nada na tela.
      limparAoSair={(destino) => (destino === "aprovacoes" ? [] : ["fila"])}
    />
  );
}
