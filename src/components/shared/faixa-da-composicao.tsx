"use client";

import { enderecoEDeVideo } from "@/lib/dominio/arquivos";
import { cn } from "@/lib/utils";

export function FaixaDaComposicao({
  imagens,
  rotulo,
  atual,
  aoEscolher,
  acao,
  marcadores,
}: {
  /** As artes em ordem. `null` é slide sem arquivo legível — o quadro fica
   *  vazio em vez de sumir, senão a contagem passa a mentir. */
  imagens: (string | null)[];
  rotulo: string;
  /** Marcado com anel. Só faz sentido quando há uma ação sobre o escolhido. */
  atual?: number;
  aoEscolher?: (indice: number) => void;
  /** O que fica sobre o slide escolhido — o botão de remover, no editor. */
  acao?: React.ReactNode;
  marcadores?: (number | undefined)[];
}) {
  if (imagens.length === 0) return null;

  const uma = imagens.length === 1;

  return (
    <div
      className={cn(
        "bg-muted overflow-hidden rounded-lg",
        // ROLA SÓ QUANDO PRECISA. Com uma ou duas artes, a barra de rolagem
        // apareceria sem ter para onde rolar em alguns navegadores.
        imagens.length > 3 ? "overflow-x-auto" : "",
      )}
    >
      <ol className="flex" aria-label={`${rotulo} — ${imagens.length} artes`}>
        {imagens.map((imagem, i) => {
          const escolhido = atual === i;
          const Quadro = aoEscolher ? "button" : "div";
          return (
            <li
              key={`${imagem ?? "vazio"}-${i}`}
              className={cn(
                "relative shrink-0",
                // A LARGURA É FRAÇÃO DA FAIXA, e não pixel fixo: no painel
                // lateral do calendário a coluna é estreita, e um `280px`
                // faria um slide só caber onde deviam caber três.
                uma ? "w-full" : "w-1/3 min-w-[min(38%,180px)]",
              )}
            >
              <Quadro
                type={aoEscolher ? "button" : undefined}
                onClick={aoEscolher ? () => aoEscolher(i) : undefined}
                aria-label={aoEscolher ? `Escolher a arte ${i + 1}` : undefined}
                aria-current={escolhido ? "true" : undefined}
                className={cn(
                  "block w-full",
                  aoEscolher ? "cursor-pointer" : "",
                )}
              >
                <span className="bg-muted block aspect-[4/5] max-h-72 overflow-hidden">
                  {imagem && enderecoEDeVideo(imagem) ? (
                    // O SLIDE DE VÍDEO (carrossel de vídeos): o primeiro
                    // quadro serve de miniatura; o play fica na tela grande.
                    <video
                      src={`${imagem}#t=0.1`}
                      muted
                      playsInline
                      preload="metadata"
                      aria-label={`${rotulo} — vídeo ${i + 1} de ${imagens.length}`}
                      className="size-full object-cover"
                    />
                  ) : imagem ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imagem}
                      alt={`${rotulo} — arte ${i + 1} de ${imagens.length}`}
                      className="size-full object-cover"
                      draggable={false}
                    />
                  ) : null}
                </span>
              </Quadro>

              {!uma ? (
                <span className="bg-brand-navy/80 absolute top-1.5 left-1.5 rounded px-1.5 text-xs font-medium text-white tabular-nums">
                  {i + 1}
                  {enderecoEDeVideo(imagem) ? " · vídeo" : ""}
                </span>
              ) : null}

              {marcadores?.[i] ? (
                <span
                  className="bg-action text-action-foreground absolute top-1.5 right-1.5 rounded-full px-1.5 text-xs font-semibold tabular-nums"
                  title={`${marcadores[i]} ${marcadores[i] === 1 ? "comentário" : "comentários"} neste card`}
                >
                  {marcadores[i]}
                  <span className="sr-only">
                    {" "}
                    {marcadores[i] === 1 ? "comentário" : "comentários"} neste
                    card
                  </span>
                </span>
              ) : null}

              {escolhido ? (
                <>
                  <span
                    aria-hidden
                    className="ring-accent-strong pointer-events-none absolute inset-0 ring-2 ring-inset"
                  />
                  {acao ? (
                    <span className="absolute bottom-1.5 left-1.5">{acao}</span>
                  ) : null}
                </>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
