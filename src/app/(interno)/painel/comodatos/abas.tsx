"use client";

import { Boxes, PackageOpen } from "lucide-react";

import { BarraDeContexto, type SecaoDoModulo } from "@/components/shared/barra-de-contexto";

import type { Aba } from "./vocabulario";

const ROTULOS: Record<Aba, { rotulo: string; Icone: typeof Boxes }> = {
  meus: { rotulo: "Meus equipamentos", Icone: PackageOpen },
  geral: { rotulo: "Visão geral", Icone: Boxes },
};

export function AbasDosComodatos({
  ativa,
  visiveis,
  aceitesPendentes,
  acoes,
}: {
  ativa: Aba;
  visiveis: Aba[];
  /** Quantos recebimentos esperam confirmação. Zero não vira selo. */
  aceitesPendentes: number;
  acoes?: React.ReactNode;
}) {
  const secoes: SecaoDoModulo<Aba>[] = visiveis.map((chave) => ({
    chave,
    ...ROTULOS[chave],
    ...(chave === "geral"
      ? {
          contagem: aceitesPendentes,
          rotuloDaContagem: `${aceitesPendentes} recebimento(s) esperando confirmação`,
        }
      : {}),
  }));

  return (
    <BarraDeContexto
      rotuloAcessivel="Seções dos comodatos"
      titulo="Comodatos"
      atual={ativa}
      secoes={secoes}
      acoes={acoes}
    />
  );
}
