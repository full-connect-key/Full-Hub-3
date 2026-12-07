"use client";

import { Cake } from "lucide-react";

import {
  ROTULO_DO_ANIVERSARIO,
  ehAniversario,
  type ItemDoCalendario,
} from "@/lib/dominio/calendario";

export function MarcaDoAniversario({ item }: { item: ItemDoCalendario }) {
  if (!ehAniversario(item)) return null;

  return (
    <span className="inline-flex shrink-0 items-center">
      <Cake aria-hidden className="size-3" />
      <span className="sr-only">{ROTULO_DO_ANIVERSARIO} de </span>
    </span>
  );
}
