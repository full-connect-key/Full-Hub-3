"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MapPin } from "lucide-react";

import {
  apagarMarcaDaEntrega,
  marcarNaEntrega,
} from "@/app/(cliente)/portal/_actions/conteudo";
import { ImagemAssinada } from "@/components/shared/imagem-assinada";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { chamarEMostrar } from "@/lib/acoes/cliente";
import type { MarcaNaEntrega } from "@/lib/dados/conteudo";
import { cn } from "@/lib/utils";

/**
 * A ARTE DE UMA ENTREGA COM OS PONTOS MARCADOS (0165).
 *
 * O cliente clica em "Marcar na arte", escolhe o ponto e escreve o que quer
 * dizer sobre ele; a equipe vê a mesma imagem com os mesmos números. A posição
 * é uma PROPORÇÃO sobre a imagem, então o ponto cai no mesmo lugar em qualquer
 * tamanho de tela.
 */
export function ArteComMarcas({
  entregaId,
  src,
  alt,
  marcas,
  podeMarcar,
  podeApagarTodas = false,
  aoAmpliar,
  className,
}: {
  entregaId: string;
  src: string | null;
  alt: string;
  marcas: MarcaNaEntrega[];
  podeMarcar: boolean;
  /** A gestão apaga qualquer ponto; o autor, só os dele. */
  podeApagarTodas?: boolean;
  aoAmpliar?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();
  const [marcando, setMarcando] = useState(false);
  const [ponto, setPonto] = useState<{ x: number; y: number } | null>(null);
  const [texto, setTexto] = useState("");

  function aoClicar(evento: React.MouseEvent<HTMLDivElement>) {
    if (!marcando) {
      aoAmpliar?.();
      return;
    }
    const img = evento.currentTarget.querySelector("img");
    if (!img) return;
    const r = img.getBoundingClientRect();
    const x = (evento.clientX - r.left) / r.width;
    const y = (evento.clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    setPonto({ x, y });
    setMarcando(false);
  }

  function salvar() {
    if (!ponto) return;
    iniciar(async () => {
      const r = await chamarEMostrar(() =>
        marcarNaEntrega(entregaId, ponto.x, ponto.y, texto),
      );
      if (r.ok) {
        setPonto(null);
        setTexto("");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-center p-4">
        {/* A caixa abraça a imagem: os pontos são posicionados sobre ELA. */}
        <div
          onClick={aoClicar}
          className={cn(
            "relative inline-block max-w-full",
            marcando
              ? "cursor-crosshair"
              : aoAmpliar
                ? "cursor-zoom-in"
                : undefined,
          )}
        >
          <ImagemAssinada
            emFluxo
            src={src}
            alt={alt}
            className={cn("block max-w-full rounded-md", className)}
          />
          {marcas.map((m, i) => (
            <span
              key={m.id}
              title={m.texto}
              style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
              className="bg-action text-action-foreground border-card pointer-events-none absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[11px] font-bold shadow-md"
            >
              {i + 1}
            </span>
          ))}
          {ponto ? (
            <span
              style={{ left: `${ponto.x * 100}%`, top: `${ponto.y * 100}%` }}
              className="bg-status-atencao text-status-atencao-foreground border-card pointer-events-none absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[11px] font-bold shadow-md"
            >
              {marcas.length + 1}
            </span>
          ) : null}
        </div>
      </div>

      {podeMarcar ? (
        <div className="space-y-2 px-4">
          {ponto ? (
            <div className="space-y-2">
              <Textarea
                autoFocus
                rows={2}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="O que precisa mudar neste ponto?"
                aria-label="Comentário do ponto marcado"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={ocupado || texto.trim().length === 0}
                  onClick={salvar}
                >
                  Salvar o ponto
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPonto(null);
                    setTexto("");
                  }}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              variant={marcando ? "default" : "outline"}
              onClick={() => setMarcando((m) => !m)}
            >
              <MapPin aria-hidden className="size-4" />
              {marcando ? "Clique no ponto da arte" : "Marcar na arte"}
            </Button>
          )}
        </div>
      ) : null}

      {marcas.length > 0 ? (
        <ol className="space-y-1.5 px-4 pb-3">
          {marcas.map((m, i) => (
            <li key={m.id} className="flex items-start gap-2 text-sm">
              <span className="bg-action text-action-foreground mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                {m.texto}
                <span className="text-text-muted text-xs"> · {m.autor}</span>
              </span>
              {m.minha || podeApagarTodas ? (
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() =>
                    iniciar(async () => {
                      const r = await chamarEMostrar(() =>
                        apagarMarcaDaEntrega(m.id),
                      );
                      if (r.ok) router.refresh();
                    })
                  }
                  className="text-destructive shrink-0 text-xs hover:underline"
                >
                  Apagar
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
