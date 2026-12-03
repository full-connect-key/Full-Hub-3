"use client";

import { Inbox, Receipt } from "lucide-react";

import {
  BarraDeContexto,
  type SecaoDoModulo,
} from "@/components/shared/barra-de-contexto";

import { ABAS, type Aba } from "./vocabulario";

const ROTULOS: Record<Aba, { rotulo: string; Icone: typeof Inbox }> = {
  // "NOTAS RECEBIDAS" e não "A conferir": a seção carrega as quatro colunas do
  // ciclo inteiro — o que espera leitura, o que espera transferência, o que
  // espera uma nota nova e o que já saiu —, e "a conferir" nomeia só a
  // primeira. O selo ao lado é que cobra a primeira.
  notas: { rotulo: "Notas recebidas", Icone: Inbox },
  softwares: { rotulo: "Softwares", Icone: Receipt },
};

/** Os filtros de cada seção, e o que não significa nada na outra. */
const DOS_GASTOS = ["cliente", "categoria", "situacao"];
const DAS_NOTAS = ["pessoa"];

export function AbasDoFinanceiro({
  atual,
  aConferir,
  acoes,
}: {
  atual: Aba;
  /** Quantas notas esperam leitura. Zero não vira selo: só o que pede ação aparece. */
  aConferir: number;
  acoes?: React.ReactNode;
}) {
  const secoes: SecaoDoModulo<Aba>[] = ABAS.map((aba) => ({
    chave: aba,
    ...ROTULOS[aba],
    ...(aba === "notas"
      ? {
          contagem: aConferir,
          rotuloDaContagem: `${aConferir} nota(s) esperando conferência`,
        }
      : {}),
  }));

  return (
    <BarraDeContexto
      rotuloAcessivel="Seções do Financeiro"
      titulo="Financeiro"
      atual={atual}
      secoes={secoes}
      acoes={acoes}
      limparAoSair={(destino) => [
        ...(destino === "softwares" ? [] : DOS_GASTOS),
        ...(destino === "notas" ? [] : DAS_NOTAS),
      ]}
    />
  );
}
