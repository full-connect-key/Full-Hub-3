"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { chamarEMostrar } from "@/lib/acoes/cliente";
import type { NovidadeDeArea } from "@/lib/dados/novidades";

import { marcarNovidadesComoVistas } from "../_actions/notificacoes";
import { ICONE_DA_AREA, ROTA_DA_AREA, ROTULOS_DE_AREA } from "./linhas";

export function Novidades({ novidades }: { novidades: NovidadeDeArea[] }) {
  const router = useRouter();
  const [marcando, marcar] = useTransition();

  if (novidades.length === 0) return null;

  const todos = novidades.flatMap((n) => n.ids);

  function verTudo() {
    marcar(async () => {
      const r = await chamarEMostrar(() => marcarNovidadesComoVistas(todos));
      if (r.ok) router.refresh();
    });
  }

  return (
    <section
      className="bg-blue-soft flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg px-3.5 py-2.5"
      aria-labelledby="novidades-titulo"
    >
      <h2
        id="novidades-titulo"
        className="text-text-primary flex items-center gap-2 text-sm font-semibold"
      >
        <Sparkles aria-hidden className="size-4" />
        Chegou para você
      </h2>

      <ul className="flex flex-wrap items-center gap-2">
        {novidades.map(({ area, ids }) => {
          const rotulo = ROTULOS_DE_AREA[area];
          const href = ROTA_DA_AREA[area];
          const Icone = ICONE_DA_AREA[area];
          return (
            <li key={area}>
              {/* O NOME DA ÁREA É O LINK, e o número vai dentro dele: são a
                  mesma coisa dita duas vezes, e separá-los daria um número
                  que não leva a lugar nenhum ao lado de um link que não diz
                  quanto. */}
              <Link
                href={href}
                className="bg-surface-card text-text-primary hover:bg-surface-page flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm transition-colors"
              >
                <Icone aria-hidden className="text-text-secondary size-3.5" />
                {rotulo}
                <span className="text-accent-strong font-semibold tabular-nums">
                  {ids.length}
                </span>
                <span className="sr-only">
                  {ids.length === 1 ? "novidade" : "novidades"}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <Button
        variant="ghost"
        size="sm"
        className="ms-auto"
        onClick={verTudo}
        disabled={marcando}
      >
        Marcar como vistas
      </Button>
    </section>
  );
}
