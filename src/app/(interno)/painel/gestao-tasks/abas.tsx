"use client";

import { BadgeCheck, ClipboardList, Repeat, Workflow } from "lucide-react";

import { BarraDeContexto, type SecaoDoModulo } from "@/components/shared/barra-de-contexto";
import { ANCORAS, type Ancora } from "@/lib/tour/ancoras";

import { ABAS, type Aba } from "./vocabulario";

const ROTULOS: Record<Aba, { rotulo: string; Icone: typeof Workflow }> = {
  demandas: { rotulo: "Demandas", Icone: ClipboardList },
  workflows: { rotulo: "Workflows", Icone: Workflow },
  recorrencias: { rotulo: "Recorrências", Icone: Repeat },
  "aprovacoes-internas": { rotulo: "Aprovações internas", Icone: BadgeCheck },
};

const ANCORA_DA_SECAO: Partial<Record<Aba, Ancora>> = {
  workflows: ANCORAS.abaWorkflows,
  "aprovacoes-internas": ANCORAS.abaAprovacoesInternas,
};

const SO_DA_LISTA = ["situacao", "modo", "regra", "deTask"];
const SO_DO_BOARD = [
  "cliente",
  "tipo",
  "responsavel",
  "prioridade",
  "status",
  "de",
  "ate",
  "atrasadas",
  "visao",
  "task",
];

export function AbasDeGestaoDeTasks({
  atual,
  aguardando,
  acoes,
}: {
  atual: Aba;
  aguardando: number;
  acoes?: React.ReactNode;
}) {
  const secoes: SecaoDoModulo<Aba>[] = ABAS.map((aba) => ({
    chave: aba,
    ...ROTULOS[aba],
    ancora: ANCORA_DA_SECAO[aba],
    ...(aba === "aprovacoes-internas"
      ? { contagem: aguardando, rotuloDaContagem: `${aguardando} esperando aval` }
      : {}),
  }));

  return (
    <BarraDeContexto
      rotuloAcessivel="Seções de Gestão de Tasks"
      titulo="Gestão de Tasks"
      atual={atual}
      secoes={secoes}
      acoes={acoes}
      limparAoSair={(destino) => [
        ...(destino === "recorrencias" ? SO_DO_BOARD : SO_DA_LISTA),
        ...(destino === "demandas" ? [] : SO_DO_BOARD),
      ]}
    />
  );
}
