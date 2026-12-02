"use client";

import type { LucideIcon } from "lucide-react";

import { ancora, type Ancora } from "@/lib/tour/ancoras";
import { cn } from "@/lib/utils";

export type OpcaoSegmentada<T extends string> = {
  chave: T;
  rotulo: string;
  /** Opcional: o recorte do Acervo não tem ícone, e isso é escolha — não há
   *  desenho óbvio para "Para você", e quatro ícones inventados numa linha de
   *  quatro gomos são ruído onde a palavra já responde. */
  Icone?: LucideIcon;
};

export function ControleSegmentado<T extends string>({
  opcoes,
  atual,
  aoTrocar,
  rotuloAcessivel,
  ancoraDoTour,
  className,
}: {
  opcoes: readonly OpcaoSegmentada<T>[];
  atual: T;
  aoTrocar: (chave: T) => void;
  rotuloAcessivel: string;
  /** O nome sai de `ANCORAS`, nunca uma string escrita aqui: é o que faz o
   *  typo passar pelo compilador em vez de virar um passo de tour apontando
   *  para o nada. */
  ancoraDoTour?: Ancora;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={rotuloAcessivel}
      className={cn(
        "bg-card shadow-cartao inline-flex rounded-lg border p-0.5",
        className,
      )}
      {...(ancoraDoTour ? ancora(ancoraDoTour) : {})}
    >
      {opcoes.map(({ chave, rotulo, Icone }) => (
        <button
          key={chave}
          type="button"
          onClick={() => aoTrocar(chave)}
          aria-pressed={atual === chave}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors",
            atual === chave
              ? "bg-action-soft text-action-text font-semibold"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {Icone ? <Icone aria-hidden className="size-4" /> : null}
          {rotulo}
        </button>
      ))}
    </div>
  );
}
