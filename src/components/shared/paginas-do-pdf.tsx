"use client";

import { useEffect, useRef, useState } from "react";

import type { MarcaNaEntrega } from "@/lib/dados/conteudo";
import { cn } from "@/lib/utils";

/** Quantas páginas a tela desenha. O resto se lê em "Abrir em outra aba". */
const TETO_DE_PAGINAS = 12;

/**
 * AS PÁGINAS DE UM PDF, DESENHADAS NA TELA (0171 → ponto exato).
 *
 * O navegador mostra PDF numa moldura que não entrega o clique à página, e
 * por isso a marca era só o número da página. Aqui cada página vira uma
 * imagem (pdf.js), e o clique nela é um ponto como o da arte: proporção sobre
 * a página, mais o número dela.
 *
 * O LEITOR É CARREGADO SÓ NESTA TELA (`import()` dentro do efeito): são
 * centenas de kB que nenhuma outra página do produto precisa. O worker mora em
 * `public/`, na mesma origem — é o que a política de segurança aceita.
 */
export function PaginasDoPdf({
  src,
  marcas,
  pendente,
  marcando,
  aoMarcar,
  aoFalhar,
}: {
  src: string;
  marcas: MarcaNaEntrega[];
  pendente: { x: number; y: number; pagina: number } | null;
  marcando: boolean;
  aoMarcar: (ponto: { x: number; y: number; pagina: number }) => void;
  /** O PDF não pôde ser desenhado: quem chama mostra a moldura antiga. */
  aoFalhar: () => void;
}) {
  const palco = useRef<HTMLDivElement>(null);
  const [paginas, setPaginas] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const documento = await pdfjs.getDocument({ url: src }).promise;
        if (!vivo) return;
        setTotal(documento.numPages);

        const imagens: string[] = [];
        const ate = Math.min(documento.numPages, TETO_DE_PAGINAS);
        for (let numero = 1; numero <= ate; numero += 1) {
          const pagina = await documento.getPage(numero);
          // Largura-alvo de ~1100px: nítido no cartão e na janela ampliada,
          // sem desenhar uma prancha A0 em tamanho real.
          const base = pagina.getViewport({ scale: 1 });
          const escala = Math.min(2, 1100 / base.width);
          const viewport = pagina.getViewport({ scale: escala });
          const tela = document.createElement("canvas");
          tela.width = Math.ceil(viewport.width);
          tela.height = Math.ceil(viewport.height);
          const contexto = tela.getContext("2d");
          if (!contexto) throw new Error("sem contexto de desenho");
          await pagina.render({ canvasContext: contexto, viewport }).promise;
          if (!vivo) return;
          imagens.push(tela.toDataURL("image/jpeg", 0.85));
          setPaginas([...imagens]);
        }
        setCarregando(false);
      } catch (erro) {
        console.error("[pdf] não foi possível desenhar as páginas:", erro);
        if (vivo) aoFalhar();
      }
    })();
    return () => {
      vivo = false;
    };
    // `aoFalhar` muda de identidade a cada render de quem chama; o que
    // decide redesenhar é o arquivo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  return (
    <div ref={palco} className="max-h-[70vh] space-y-3 overflow-auto p-3">
      {paginas.map((imagem, i) => {
        const numero = i + 1;
        return (
          <div
            key={numero}
            onClick={(evento) => {
              if (!marcando) return;
              const r = evento.currentTarget.getBoundingClientRect();
              const x = (evento.clientX - r.left) / r.width;
              const y = (evento.clientY - r.top) / r.height;
              if (x < 0 || x > 1 || y < 0 || y > 1) return;
              aoMarcar({ x, y, pagina: numero });
            }}
            className={cn(
              "bg-card relative mx-auto w-fit max-w-full overflow-hidden rounded-md border shadow-sm",
              marcando && "cursor-crosshair",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a página
                é desenhada aqui mesmo, em memória: não há o que otimizar. */}
            <img
              src={imagem}
              alt={`Página ${numero}`}
              draggable={false}
              className="block max-w-full"
            />
            <span className="bg-card text-text-muted absolute top-2 left-2 rounded px-1.5 py-0.5 text-[11px] font-medium">
              pág. {numero}
            </span>
            {marcas.map((m, indice) =>
              m.pagina === numero && m.x !== null && m.y !== null ? (
                <span
                  key={m.id}
                  title={m.texto}
                  style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
                  className="bg-action text-action-foreground border-card pointer-events-none absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[11px] font-bold shadow-md"
                >
                  {indice + 1}
                </span>
              ) : null,
            )}
            {pendente && pendente.pagina === numero ? (
              <span
                style={{
                  left: `${pendente.x * 100}%`,
                  top: `${pendente.y * 100}%`,
                }}
                className="bg-status-atencao text-status-atencao-foreground border-card pointer-events-none absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[11px] font-bold shadow-md"
              >
                {marcas.length + 1}
              </span>
            ) : null}
          </div>
        );
      })}

      {carregando ? (
        <p className="text-text-muted py-6 text-center text-sm">
          Abrindo o PDF…
        </p>
      ) : total > TETO_DE_PAGINAS ? (
        <p className="text-text-muted text-center text-xs">
          Mostrando as {TETO_DE_PAGINAS} primeiras páginas de {total}. O
          arquivo inteiro abre em outra aba.
        </p>
      ) : null}
    </div>
  );
}
