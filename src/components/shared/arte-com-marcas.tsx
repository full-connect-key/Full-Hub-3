"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MapPin } from "lucide-react";

import {
  apagarMarcaDaEntrega,
  marcarNaEntrega,
} from "@/app/(cliente)/portal/_actions/conteudo";
import { ImagemAssinada } from "@/components/shared/imagem-assinada";
import { PaginasDoPdf } from "@/components/shared/paginas-do-pdf";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { chamarEMostrar } from "@/lib/acoes/cliente";
import type { MarcaNaEntrega } from "@/lib/dados/conteudo";
import { cn } from "@/lib/utils";

/**
 * O MATERIAL DE UMA ENTREGA COM AS MARCAS DO CLIENTE (0165, 0171).
 *
 * Três famílias, e cada uma aponta do jeito que o material deixa:
 *
 *   imagem  um ponto sobre a arte — a posição é uma PROPORÇÃO, então cai no
 *           mesmo lugar em qualquer tamanho de tela;
 *   vídeo   o mesmo ponto, mais o INSTANTE: a equipe volta àquele quadro
 *           clicando na marca;
 *   pdf     a PÁGINA. O navegador mostra o PDF numa moldura que não entrega o
 *           clique, então não há ponto para guardar.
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
  familia = "imagem",
}: {
  entregaId: string;
  src: string | null;
  alt: string;
  marcas: MarcaNaEntrega[];
  podeMarcar: boolean;
  /** A gestão apaga qualquer marca; o autor, só as dele. */
  podeApagarTodas?: boolean;
  aoAmpliar?: () => void;
  className?: string;
  familia?: "imagem" | "video" | "pdf";
}) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [ocupado, iniciar] = useTransition();
  const [marcando, setMarcando] = useState(false);
  const [ponto, setPonto] = useState<{
    x: number;
    y: number;
    tempo: number | null;
    /** A página, quando o ponto é sobre um PDF desenhado na tela. */
    pagina?: number;
  } | null>(null);
  // O PDF é desenhado página a página; se o leitor falhar, volta a moldura
  // do navegador e a marca volta a ser só o número da página.
  const [pdfDesenhado, setPdfDesenhado] = useState(true);
  const [pagina, setPagina] = useState("");
  const [escrevendo, setEscrevendo] = useState(false);
  const [texto, setTexto] = useState("");

  const comPonto = marcas.filter((m) => m.x !== null && m.y !== null);

  function aoClicar(evento: React.MouseEvent<HTMLDivElement>) {
    if (!marcando) {
      if (familia === "imagem") aoAmpliar?.();
      return;
    }
    const alvo = evento.currentTarget.querySelector("img, video");
    if (!alvo) return;
    const r = alvo.getBoundingClientRect();
    const x = (evento.clientX - r.left) / r.width;
    const y = (evento.clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    video.current?.pause();
    setPonto({
      x,
      y,
      tempo: familia === "video" ? (video.current?.currentTime ?? 0) : null,
    });
    setMarcando(false);
    setEscrevendo(true);
  }

  function cancelar() {
    setPonto(null);
    setPagina("");
    setTexto("");
    setEscrevendo(false);
    setMarcando(false);
  }

  function salvar() {
    const numeroDaPagina = Number(pagina);
    iniciar(async () => {
      const r = await chamarEMostrar(() =>
        marcarNaEntrega(
          entregaId,
          familia === "pdf"
            ? ponto?.pagina
              ? { x: ponto.x, y: ponto.y, pagina: ponto.pagina }
              : { pagina: numeroDaPagina }
            : { x: ponto?.x, y: ponto?.y, tempo: ponto?.tempo },
          texto,
        ),
      );
      if (r.ok) {
        cancelar();
        router.refresh();
      }
    });
  }

  const podeSalvar =
    texto.trim().length > 0 &&
    (familia === "pdf"
      ? ponto?.pagina !== undefined ||
        (Number.isInteger(Number(pagina)) && Number(pagina) >= 1)
      : ponto !== null);

  return (
    <div className="space-y-3">
      {familia === "pdf" && src ? (
        pdfDesenhado ? (
          <PaginasDoPdf
            src={src}
            marcas={marcas}
            marcando={marcando}
            pendente={
              ponto?.pagina !== undefined
                ? { x: ponto.x, y: ponto.y, pagina: ponto.pagina }
                : null
            }
            aoMarcar={(novo) => {
              setPonto({ ...novo, tempo: null });
              setMarcando(false);
              setEscrevendo(true);
            }}
            aoFalhar={() => setPdfDesenhado(false)}
          />
        ) : (
          <iframe
            src={`${src}#view=FitH`}
            title={alt}
            className="bg-card h-72 w-full"
          />
        )
      ) : null}

      {familia !== "pdf" ? (
        <div className="flex justify-center p-4">
          {/* A caixa abraça o material: os pontos são posicionados sobre ELE. */}
          <div
            onClick={aoClicar}
            className={cn(
              "relative inline-block max-w-full",
              marcando
                ? "cursor-crosshair"
                : familia === "imagem" && aoAmpliar
                  ? "cursor-zoom-in"
                  : undefined,
            )}
          >
            {familia === "video" ? (
              <video
                ref={video}
                src={src ?? undefined}
                controls
                playsInline
                preload="metadata"
                className={cn("block max-w-full rounded-md", className)}
              />
            ) : (
              <ImagemAssinada
                emFluxo
                src={src}
                alt={alt}
                className={cn("block max-w-full rounded-md", className)}
              />
            )}

            {/* NO VÍDEO, QUEM RECEBE O CLIQUE É ESTA CAMADA, e só enquanto se
                marca: sem ela o clique cairia nos controles do player. */}
            {familia === "video" && marcando ? (
              <span className="absolute inset-0" aria-hidden />
            ) : null}

            {comPonto.map((m) => (
              <span
                key={m.id}
                title={m.texto}
                style={{ left: `${m.x! * 100}%`, top: `${m.y! * 100}%` }}
                className="bg-action text-action-foreground border-card pointer-events-none absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[11px] font-bold shadow-md"
              >
                {marcas.indexOf(m) + 1}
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
      ) : null}

      {podeMarcar ? (
        <div className="space-y-2 px-4">
          {escrevendo ? (
            <div className="space-y-2">
              {familia === "pdf" && ponto?.pagina !== undefined ? (
                <p className="text-text-muted text-xs">
                  Ponto marcado na página {ponto.pagina}.
                </p>
              ) : familia === "pdf" ? (
                <Input
                  type="number"
                  min={1}
                  value={pagina}
                  onChange={(e) => setPagina(e.target.value)}
                  placeholder="Página"
                  aria-label="Página do PDF"
                  className="bg-card w-28"
                />
              ) : ponto?.tempo !== null && ponto?.tempo !== undefined ? (
                <p className="text-text-muted text-xs">
                  Ponto marcado em {minutosESegundos(ponto.tempo)} do vídeo.
                </p>
              ) : null}
              <Textarea
                autoFocus
                rows={2}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder={
                  familia === "pdf"
                    ? "O que precisa mudar nesta página?"
                    : "O que precisa mudar neste ponto?"
                }
                aria-label="Comentário da marca"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={ocupado || !podeSalvar}
                  onClick={salvar}
                >
                  Salvar
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={cancelar}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : familia === "pdf" && !pdfDesenhado ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setEscrevendo(true)}
            >
              <MapPin aria-hidden className="size-4" />
              Comentar uma página
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant={marcando ? "default" : "outline"}
              onClick={() => {
                video.current?.pause();
                setMarcando((m) => !m);
              }}
            >
              <MapPin aria-hidden className="size-4" />
              {marcando
                ? familia === "video"
                  ? "Clique no ponto do vídeo"
                  : familia === "pdf"
                    ? "Clique no ponto da página"
                    : "Clique no ponto da arte"
                : familia === "video"
                  ? "Marcar neste momento do vídeo"
                  : familia === "pdf"
                    ? "Marcar no PDF"
                    : "Marcar na arte"}
            </Button>
          )}
        </div>
      ) : null}

      {marcas.length > 0 ? (
        <ol className="space-y-1.5 px-4 pb-3">
          {marcas.map((m, i) => {
            const onde =
              m.pagina != null
                ? `pág. ${m.pagina}`
                : m.tempo != null
                  ? minutosESegundos(m.tempo)
                  : null;
            return (
              <li key={m.id} className="flex items-start gap-2 text-sm">
                <span className="bg-action text-action-foreground mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  {onde ? (
                    m.tempo != null ? (
                      /* A MARCA DO VÍDEO LEVA AO QUADRO: é o que o instante
                         guardado serve para fazer. */
                      <button
                        type="button"
                        onClick={() => {
                          if (!video.current) return;
                          video.current.currentTime = m.tempo!;
                          video.current.pause();
                        }}
                        className="text-accent-strong mr-1.5 font-medium tabular-nums hover:underline"
                      >
                        {onde}
                      </button>
                    ) : (
                      <span className="mr-1.5 font-medium">{onde}</span>
                    )
                  ) : null}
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
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}

function minutosESegundos(segundos: number): string {
  const inteiro = Math.floor(segundos);
  return `${Math.floor(inteiro / 60)}:${String(inteiro % 60).padStart(2, "0")}`;
}
