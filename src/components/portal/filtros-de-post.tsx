"use client";

import { IconeDaRede } from "@/components/shared/icone-da-rede";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";

import { FASES_DO_MATERIAL, type FaseDoMaterial } from "@/lib/dominio/portal";
import {
  ROTULO_DA_PLATAFORMA,
  type FiltrosDePost,
} from "@/lib/dominio/posts";
import type { PlataformaSocial } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

function Chip({
  ativo,
  cobra,
  children,
  rotulo,
  aoClicar,
}: {
  ativo: boolean;
  /** Em repouso, o chip que pede uma decisão — âmbar em vez de neutro. */
  cobra?: boolean;
  children: React.ReactNode;
  rotulo?: string;
  aoClicar: () => void;
}) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      aria-pressed={ativo}
      aria-label={rotulo}
      className={cn(
        "inline-flex min-h-9 items-center gap-2 rounded-full border border-input bg-card px-3.5 text-sm transition-colors",
        ativo
          ? "border-accent-strong bg-accent text-accent-foreground font-medium"
          : cobra
            ? "border-warning bg-warning-soft text-warning font-medium"
            : "hover:bg-accent",
      )}
    >
      {children}
    </button>
  );
}

export function FiltrosDePosts({
  filtros,
  contagens,
  redes,
  comoEquipe,
}: {
  filtros: FiltrosDePost;
  /** Quantos materiais o MÊS tem em cada fase — nunca o que sobrou do filtro. */
  contagens: Record<FaseDoMaterial, number>;
  /** As redes presentes no mês, na ordem do enum. */
  redes: PlataformaSocial[];
  /** Na visualização administrativa o dono da espera é o cliente, não quem lê. */
  comoEquipe: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const parametros = useSearchParams();

  function navegar(mudancas: Record<string, string | null>) {
    const proximos = new URLSearchParams(parametros.toString());
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor === null || valor === "") proximos.delete(chave);
      else proximos.set(chave, valor);
    }
    router.replace(`${pathname}?${proximos.toString()}`, { scroll: false });
  }

  const algumAtivo = filtros.plataforma !== null || filtros.fase !== null;

  // A quinta fase só desenha quando há material nela — a decisão da aba
  // "Recusado" dos Pedidos. Um chip permanente de recusados num mês em que
  // nada foi recusado é um lembrete diário de um problema que não existe.
  const fases = FASES_DO_MATERIAL.filter(
    (f) => !f.soComItem || contagens[f.fase] > 0,
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      {fases.map(({ fase, rotulo, rotuloParaEquipe }) => {
        const ativo = filtros.fase === fase;
        const cobra = fase === "esperando" && contagens[fase] > 0;
        return (
          <Chip
            key={fase}
            ativo={ativo}
            cobra={cobra}
            aoClicar={() => navegar({ fase: ativo ? null : fase })}
          >
            {comoEquipe ? (rotuloParaEquipe ?? rotulo) : rotulo}
            <span
              className={cn(
                "tabular-nums",
                ativo
                  ? "font-semibold"
                  : cobra
                    ? // A pílula cheia, com o par nomeado do âmbar. Em texto
                      // simples o número se perderia dentro de um chip que já
                      // é todo âmbar.
                      "bg-warning text-warning-foreground min-w-5 rounded-full px-1.5 text-center text-xs font-semibold"
                    : "text-text-muted",
              )}
            >
              {contagens[fase]}
            </span>
          </Chip>
        );
      })}

      {redes.length > 0 ? (
        <span
          aria-hidden
          className="bg-border h-0 w-full sm:mx-1 sm:h-6 sm:w-px"
        />
      ) : null}

      {redes.map((rede) => {
        const ativo = filtros.plataforma === rede;
        return (
          <Chip
            key={rede}
            ativo={ativo}
            rotulo={ROTULO_DA_PLATAFORMA[rede]}
            aoClicar={() => navegar({ plataforma: ativo ? null : rede })}
          >
            <span aria-hidden>
              <IconeDaRede plataforma={rede} />
            </span>
          </Chip>
        );
      })}

      {algumAtivo ? (
        <button
          type="button"
          onClick={() => navegar({ plataforma: null, fase: null })}
          className="text-text-muted hover:text-foreground ml-auto inline-flex min-h-9 items-center gap-1 text-sm transition-colors"
        >
          <X aria-hidden className="size-3.5" />
          Limpar
        </button>
      ) : null}
    </div>
  );
}
