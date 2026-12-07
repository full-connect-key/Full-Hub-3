"use client";

import { CalendarRange, Workflow } from "lucide-react";

import { BarraDeContexto, type SecaoDoModulo } from "@/components/shared/barra-de-contexto";

export type AbaDoSocial = "social" | "fluxos" | "relatorios";

const SECOES: SecaoDoModulo<AbaDoSocial>[] = [
  { chave: "social", rotulo: "Social", Icone: CalendarRange },
  { chave: "fluxos", rotulo: "Fluxos", Icone: Workflow },
];

export function AbasDoSocial({
  atual,
  souGestor,
}: {
  atual: AbaDoSocial;
  souGestor: boolean;
}) {
  return (
    <BarraDeContexto
      rotuloAcessivel="Seções de Social Media"
      titulo="Social Media"
      atual={atual}
      secoes={souGestor ? SECOES : SECOES.filter((s) => s.chave !== "fluxos")}
      limparAoSair={(destino) =>
        destino === "relatorios"
          ? ["visao", "foco", "post", "situacao", "contas", "anos"]
          : [
              "visao",
              "mes",
              "cliente",
              "foco",
              "post",
              "situacao",
              "contas",
              "anos",
            ]
      }
    />
  );
}
