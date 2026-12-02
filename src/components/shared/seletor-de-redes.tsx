"use client";

import { IconeDaRede } from "./icone-da-rede";
import { PLATAFORMAS, ROTULO_DA_PLATAFORMA } from "@/lib/dominio/posts";
import type { PlataformaSocial } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

export function SeletorDeRedes({
  valor,
  aoMudar,
  desabilitado,
  id,
  rotulo = "Redes",
}: {
  valor: PlataformaSocial[];
  aoMudar: (redes: PlataformaSocial[]) => void;
  desabilitado?: boolean;
  id?: string;
  /** Nomeia o grupo para quem usa leitor de tela. */
  rotulo?: string;
}) {
  function alternar(rede: PlataformaSocial) {
    // A LISTA SAI SEMPRE NA ORDEM DE `PLATAFORMAS`, e por isso ela é
    // reconstruída por filtro em vez de receber um `push`.
    const marcadas = new Set(valor);
    if (marcadas.has(rede)) marcadas.delete(rede);
    else marcadas.add(rede);
    aoMudar(PLATAFORMAS.filter((p) => marcadas.has(p)));
  }

  return (
    <div
      id={id}
      role="group"
      aria-label={rotulo}
      className="flex flex-wrap items-center gap-1.5"
    >
      {PLATAFORMAS.map((rede) => {
        const marcada = valor.includes(rede);
        return (
          <button
            key={rede}
            type="button"
            disabled={desabilitado}
            onClick={() => alternar(rede)}
            aria-pressed={marcada}
            className={cn(
              "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-input bg-card px-3 text-sm transition-colors disabled:opacity-50",
              marcada
                ? "border-accent-strong bg-accent text-accent-foreground font-medium"
                : "hover:bg-accent",
            )}
          >
            <IconeDaRede plataforma={rede} />
            {ROTULO_DA_PLATAFORMA[rede]}
          </button>
        );
      })}
    </div>
  );
}
