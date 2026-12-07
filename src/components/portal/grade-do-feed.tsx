import { enderecoDaArte } from "@/lib/dados/conteudo";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Images, ImageOff, Play } from "lucide-react";

import { ImagemAssinada } from "@/components/shared/imagem-assinada";
import { SelosDasRedes } from "@/components/portal/selo-da-rede";
import {
  ROTULO_DA_PLATAFORMA,
  resumoDaPauta,
  type PostDoPortal,
} from "@/lib/dominio/posts";
import {
  corDoPontoDeStatus,
  rotuloDoStatus,
} from "@/components/shared/status-badge";
import { cn } from "@/lib/utils";

export function GradeDoFeed({
  posts,
  artes,
  base,
  redes,
}: {
  posts: PostDoPortal[];
  artes: Record<string, string>;
  base: string;
  /** As redes presentes no mês, para a linha de aviso. */
  redes: PostDoPortal["plataformas"];
}) {
  const emOrdem = posts.slice().sort((a, b) => {
    if (!a.dataPublicacao && !b.dataPublicacao)
      return a.tema.localeCompare(b.tema, "pt-BR");
    if (!a.dataPublicacao) return 1;
    if (!b.dataPublicacao) return -1;
    return b.dataPublicacao.localeCompare(a.dataPublicacao);
  });

  return (
    <div className="space-y-4">
      {redes.length > 1 ? (
        <p className="text-warning text-sm">
          Esta grade mistura {redes.length} redes —{" "}
          {redes.map((r) => ROTULO_DA_PLATAFORMA[r]).join(", ")}. Escolha uma no
          filtro acima para ver como o feed dela vai ficar.
        </p>
      ) : null}

      {/* SEM `gap` GRANDE: no Instagram as peças quase se encostam, e é a
          composição entre elas que se confere. Dois pixels é o que separa uma
          arte da outra sem elas virarem uma imagem só. */}
      <ul className="grid grid-cols-3 gap-0.5">
        {emOrdem.map((post) => {
          const arte = enderecoDaArte(post.thumbnailUrl, artes);
          const estado = rotuloDoStatus(post.status);
          const quando = post.dataPublicacao
            ? format(parseISO(post.dataPublicacao), "d 'de' MMMM", {
                locale: ptBR,
              })
            : "Sem data definida";

          return (
            <li key={post.id}>
              <Link
                href={`${base}/social-media/${post.id}`}
                title={`${post.tema} — ${quando} · ${estado}`}
                className="group bg-neutral-soft focus-visible:ring-accent-strong relative block aspect-square overflow-hidden focus-visible:ring-2 focus-visible:outline-none"
              >
                {arte ? (
                  <ImagemAssinada
                    src={arte}
                    alt=""
                    className="object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                ) : // SEM ARTE NÃO É UM QUADRADO VAZIO: o tema entra no lugar.
                // Numa grade, um buraco parece imagem que não carregou —
                // e a pessoa recarrega a página esperando outra coisa.
                // `text-text-secondary` E NAO `text-text-muted`: o
                // `muted` sobre `--neutral-soft` dá 3,9:1, e o axe reprovou
                // na primeira rodada do protótipo. O par nomeado é o que o
                // produto usa; opacidade sobre um fundo qualquer dá uma cor
                // que ninguém mediu.
                // COM PAUTA, A PAUTA OCUPA O LUGAR DA ARTE até ela entrar
                // (pedido do usuário).
                resumoDaPauta(post.pauta) ? (
                  <span className="text-text-secondary flex size-full items-center justify-center p-3 text-center">
                    <span className="line-clamp-6 text-xs leading-snug">
                      {resumoDaPauta(post.pauta)}
                    </span>
                  </span>
                ) : (
                  <span className="text-text-secondary flex size-full flex-col items-center justify-center gap-1 p-2 text-center">
                    <ImageOff aria-hidden className="size-5" />
                    <span className="line-clamp-2 text-xs">{post.tema}</span>
                  </span>
                )}

                {/* O CANTO DE CIMA diz o que a miniatura não mostra: que há
                    mais de uma arte, ou que é vídeo. É o que o Instagram faz,
                    e pelo mesmo motivo — a capa de um carrossel é idêntica à
                    de um post único. */}
                {post.midia === "carrossel" || post.midia === "video" ? (
                  <span className="text-text-on-dark absolute top-1.5 right-1.5 drop-shadow">
                    {post.midia === "video" ? (
                      <Play aria-hidden className="size-4 fill-current" />
                    ) : (
                      <Images aria-hidden className="size-4" />
                    )}
                  </span>
                ) : null}

                {/* O PONTO DE STATUS no canto de baixo, do mesmo mapa de cores
                    do calendário e do cartão — uma quarta escala de cor para o
                    mesmo estado seria uma quarta verdade. */}
                <span
                  className={cn(
                    "absolute bottom-1.5 left-1.5 size-2.5 rounded-full ring-2 ring-white",
                    corDoPontoDeStatus(post.status),
                  )}
                />

                <span className="sr-only">
                  {post.tema} — {quando}, {estado},{" "}
                  {post.plataformas
                    .map((p) => ROTULO_DA_PLATAFORMA[p])
                    .join(", ")}
                </span>

                {/* A REDE só aparece quando há mais de uma na grade: com uma
                    só, o selo repetiria a mesma sigla em doze quadradinhos. */}
                {redes.length > 1 ? (
                  <SelosDasRedes
                    plataformas={post.plataformas}
                    className="absolute top-1.5 left-1.5"
                  />
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
