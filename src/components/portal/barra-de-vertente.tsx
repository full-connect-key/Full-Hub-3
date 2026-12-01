"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { escolherVertenteDoPortal } from "@/app/(cliente)/portal/_actions/preferencias";
import { chamarAcao } from "@/lib/acoes/cliente";
import { cn } from "@/lib/utils";

/**
 * A BARRA "VERTENTE" DO PORTAL (0201, proposta validada pelo usuário).
 *
 * Fica no topo e vale para TODAS as abas: a escolha vai para um cookie
 * (`COOKIE_DA_VERTENTE`, gravado por `escolherVertenteDoPortal`) e a página recarrega do servidor. Só
 * aparece em conta que tem vertente.
 */
export function BarraDeVertente({
  vertentes,
  escolhida,
}: {
  vertentes: { id: string; nome: string }[];
  escolhida: string | null;
}) {
  const router = useRouter();
  const [trocando, comecar] = useTransition();
  if (vertentes.length === 0) return null;

  function escolher(id: string | null) {
    comecar(async () => {
      const r = await chamarAcao(() => escolherVertenteDoPortal(id));
      if (r.ok) router.refresh();
    });
  }

  return (
    <nav
      aria-label="Vertente"
      className={cn("mb-5 flex flex-wrap items-center gap-2", trocando && "opacity-70")}
    >
      <span className="text-text-muted mr-1 text-xs font-bold tracking-wide uppercase">
        Vertente
      </span>
      {[{ id: null as string | null, nome: "Todas" }, ...vertentes].map((v) => {
        const atual = escolhida === v.id;
        return (
          <button
            key={v.id ?? "todas"}
            type="button"
            onClick={() => escolher(v.id)}
            aria-pressed={atual}
            className={cn(
              "bg-card rounded-full border px-3.5 py-1.5 text-sm transition-colors",
              atual
                ? "bg-action text-action-foreground border-transparent"
                : "text-text-secondary hover:bg-muted",
            )}
          >
            {v.nome}
          </button>
        );
      })}
    </nav>
  );
}
