"use client";

import { CalendarDays, Columns3, List, type LucideIcon } from "lucide-react";

import { ControleSegmentado } from "@/components/shared/controle-segmentado";
import { ANCORAS } from "@/lib/tour/ancoras";

export type Visao = "board" | "lista" | "calendario";

export const VISOES: { chave: Visao; rotulo: string; Icone: LucideIcon }[] = [
  { chave: "board", rotulo: "Board", Icone: Columns3 },
  { chave: "lista", rotulo: "Lista", Icone: List },
  { chave: "calendario", rotulo: "Calendário", Icone: CalendarDays },
];

export function SeletorDeVisao({
  atual,
  aoTrocar,
}: {
  atual: Visao;
  aoTrocar: (visao: Visao) => void;
}) {
  return (
    <ControleSegmentado
      opcoes={VISOES}
      atual={atual}
      aoTrocar={aoTrocar}
      rotuloAcessivel="Visualização"
      ancoraDoTour={ANCORAS.seletorDeVisao}
    />
  );
}
