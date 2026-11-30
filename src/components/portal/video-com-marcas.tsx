"use client";

import { useEffect, useRef } from "react";
import { MapPin } from "lucide-react";

import { useCardSelecionado } from "@/components/portal/card-selecionado";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * O VÍDEO DO MATERIAL, COM O PONTO DO COMENTÁRIO (0176).
 *
 * O cliente pausa, clica em "Marcar neste momento", clica na tela — e o
 * comentário que ele escrever em seguida leva o ponto E o instante. Na
 * conversa, a marca leva o vídeo de volta àquele quadro.
 *
 * Só vale para o vídeo que mora no Full Hub: o que está no YouTube ou no
 * Drive abre em outra aba, e ali não há onde clicar.
 */
export function VideoComMarcas({
  src,
  poster,
  titulo,
}: {
  src: string;
  poster?: string | null;
  titulo: string;
}) {
  const foco = useCardSelecionado();
  const video = useRef<HTMLVideoElement>(null);

  // A conversa pede um instante (clique na marca): o vídeo vai até ele.
  const pedido = foco?.tempoPedido ?? null;
  useEffect(() => {
    if (pedido === null || !video.current) return;
    video.current.currentTime = pedido;
    video.current.pause();
    video.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [pedido]);

  const marcando = foco?.marcando ?? false;

  return (
    <div className="space-y-3">
      <div className="bg-surface-sidebar rounded-card flex min-h-72 items-center justify-center overflow-hidden border">
        <div
          className={cn(
            "relative inline-block max-w-full",
            marcando && "cursor-crosshair",
          )}
          onClick={(evento) => {
            if (!foco?.marcando || !video.current) return;
            const r = video.current.getBoundingClientRect();
            const x = (evento.clientX - r.left) / r.width;
            const y = (evento.clientY - r.top) / r.height;
            if (x < 0 || x > 1 || y < 0 || y > 1) return;
            video.current.pause();
            foco.definirPonto({
              x,
              y,
              card: 0,
              tempo: video.current.currentTime,
            });
            foco.marcar(false);
            const campo = document.getElementById("comentar-no-material");
            campo?.scrollIntoView({ behavior: "smooth", block: "center" });
            campo?.focus({ preventScroll: true });
          }}
        >
          <video
            ref={video}
            src={src}
            poster={poster ?? undefined}
            controls
            preload="metadata"
            playsInline
            className="mx-auto block max-h-[70vh] w-auto max-w-full"
            aria-label={`Vídeo de ${titulo}`}
          />

          {/* Enquanto se marca, esta camada recebe o clique no lugar dos
              controles do player. */}
          {marcando ? <span className="absolute inset-0" aria-hidden /> : null}

          {(foco?.pinos ?? []).map((p) => (
            <span
              key={p.numero}
              aria-label={`Ponto ${p.numero}`}
              style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
              className="bg-action text-action-foreground border-card pointer-events-none absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[11px] font-bold shadow-md"
            >
              {p.numero}
            </span>
          ))}
          {foco?.ponto ? (
            <span
              style={{
                left: `${foco.ponto.x * 100}%`,
                top: `${foco.ponto.y * 100}%`,
              }}
              className="bg-status-atencao text-status-atencao-foreground border-card pointer-events-none absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[11px] font-bold shadow-md"
            >
              +
            </span>
          ) : null}
        </div>
      </div>

      {foco ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant={marcando ? "default" : "outline"}
            size="sm"
            onClick={() => {
              video.current?.pause();
              foco.marcar(!marcando);
            }}
          >
            <MapPin aria-hidden className="size-4" />
            {marcando ? "Cancelar" : "Marcar neste momento do vídeo"}
          </Button>
          {marcando ? (
            <p className="text-action text-sm font-medium">
              Clique no ponto do vídeo que você quer comentar.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
