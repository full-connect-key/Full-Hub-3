"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, Check, ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { escolherConta } from "@/app/(cliente)/portal/_actions/conta";
import { chamarAcao } from "@/lib/acoes/cliente";

/** As contas da pessoa, uma por linha; o clique grava a escolha e entra. */
export function ListaDeContas({
  contas,
  pendentes = {},
  atual,
}: {
  contas: { id: string; nome_empresa: string }[];
  /** Quantas coisas esperam aprovação em cada conta (0202). */
  pendentes?: Record<string, number>;
  atual: string | null;
}) {
  const router = useRouter();
  const [escolhendo, setEscolhendo] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  function entrar(id: string) {
    setEscolhendo(id);
    iniciar(async () => {
      const resultado = await chamarAcao(() => escolherConta(id));
      if (!resultado.ok) {
        toast.error(resultado.error);
        setEscolhendo(null);
        return;
      }
      router.replace("/portal");
      router.refresh();
    });
  }

  return (
    <ul className="mt-6 space-y-2">
      {contas.map((conta) => {
        const carregando = escolhendo === conta.id;
        return (
          <li key={conta.id}>
            <button
              type="button"
              onClick={() => entrar(conta.id)}
              disabled={escolhendo !== null}
              className="bg-card border-border hover:border-primary focus-visible:ring-ring flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60"
            >
              <span className="bg-muted text-text-secondary flex size-9 shrink-0 items-center justify-center rounded-full">
                <Building2 aria-hidden className="size-4" />
              </span>
              <span className="text-text-primary min-w-0 flex-1 truncate font-medium">
                {conta.nome_empresa}
              </span>
              {(pendentes[conta.id] ?? 0) > 0 ? (
                <span
                  className="bg-destructive text-destructive-foreground inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums"
                  title="Esperando sua aprovação"
                >
                  {pendentes[conta.id]}
                  <span className="sr-only"> esperando sua aprovação</span>
                </span>
              ) : null}
              {conta.id === atual ? (
                <span className="text-text-muted inline-flex items-center gap-1 text-xs">
                  <Check aria-hidden className="size-3.5" />
                  Vendo agora
                </span>
              ) : null}
              {carregando ? (
                <Loader2 aria-hidden className="text-text-muted size-4 animate-spin" />
              ) : (
                <ChevronRight aria-hidden className="text-text-muted size-4" />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
