"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Compass, X } from "lucide-react";

import { useTour } from "@/components/tour/provedor-do-tour";
import { Button } from "@/components/ui/button";
import { chamarAcao } from "@/lib/acoes/cliente";
import { salvarOTour } from "@/lib/tour/acoes";
import { microTourDaRota } from "@/lib/tour/micro-tours";
import type { ProgressoDeTour } from "@/lib/tour/passos";

export function ConviteDeMicroTour({ tours }: { tours: ProgressoDeTour[] }) {
  const caminho = usePathname();
  const { comecar, andando } = useTour();

  const [decididos, setDecididos] = useState<string[]>([]);

  const tour = microTourDaRota(caminho);
  if (!tour) return null;

  // Já há um tour correndo: dois balões na tela ao mesmo tempo é a oferta
  // competindo com o passo que a pessoa está lendo.
  if (andando) return null;

  if (decididos.includes(tour.id)) return null;
  // Qualquer linha já gravada — concluído, pulado ou no meio — quer dizer que
  // a oferta já foi feita uma vez. Ela não se repete: quem quiser refazer
  // encontra o tour no menu de ajuda.
  if (tours.some((t) => t.tourId === tour.id)) return null;

  function decidir(aceitar: boolean) {
    setDecididos((antes) => [...antes, tour!.id]);

    if (aceitar) {
      comecar(tour!);
      return;
    }

    void chamarAcao(() =>
      salvarOTour({
        tourId: tour!.id,
        versao: tour!.versao,
        status: "pulado",
        passoAtual: 0,
        pulados: [],
        semAncora: [],
      }),
    ).then((r) => {
      if (!r.ok) console.error("[tour] não deu para gravar a recusa:", r.error);
    });
  }

  return (
    <div
      role="region"
      aria-label="Convite para o tour desta tela"
      className="bg-card rounded-card shadow-cartao border-border fixed inset-x-4 bottom-4 z-[60] border p-4 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-80"
    >
      <div className="flex items-start gap-3">
        {/* O LADRILHO É A COR DE AÇÃO, nunca `--warning`: o convite não cobra
            nada nem avisa de problema — é um "olhe aqui", que é o que a cor de
            ação diz no resto do produto. */}
        <span className="bg-action-soft text-action-text flex size-8 shrink-0 items-center justify-center rounded-lg">
          <Compass aria-hidden className="size-4" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-text-primary text-sm font-semibold">
            Primeira vez aqui
          </p>
          <p className="text-text-secondary mt-0.5 text-sm">
            Quer uma volta rápida? Leva uns 20 segundos.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => decidir(true)}>
              Quero
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => decidir(false)}
            >
              Não, obrigado
            </Button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => decidir(false)}
          aria-label="Fechar o convite"
          className="text-text-muted hover:text-text-primary -mt-1 -mr-1 shrink-0 rounded p-1 transition-colors"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}
