import Link from "next/link";
import { resumoDaPauta } from "@/lib/dominio/posts";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ImageOff } from "lucide-react";

import { ImagemAssinada } from "@/components/shared/imagem-assinada";
import { SeloDeProgramado } from "@/components/portal/selo-de-programado";
import { SelosDasRedes } from "@/components/portal/selo-da-rede";
import { StatusBadge } from "@/components/shared/status-badge";
import type { PostDoPortal } from "@/lib/dominio/posts";

/**
 * Um post, em linha.
 *
 * É o cartão da visão Lista e o da gaveta de um dia do calendário — o mesmo
 * componente, porque é a mesma informação: miniatura, rede, tema, horário e
 * status. Duas versões divergiriam no dia em que alguém acrescentasse o
 * formato só numa delas.
 */
export function CartaoDePost({
  post,
  arte,
  base,
}: {
  post: PostDoPortal;
  /** O endereço já assinado da miniatura, quando existe. */
  arte: string | null;
  base: string;
}) {
  return (
    <Link
      href={`${base}/social-media/${post.id}`}
      className="bg-surface-card hover:border-accent-strong rounded-card shadow-cartao flex items-center gap-4 border p-3 transition-colors sm:p-4"
    >
      <div className="bg-neutral-soft relative size-16 shrink-0 overflow-hidden rounded-lg border">
        {arte ? (
          <ImagemAssinada src={arte} alt="" className="object-cover" />
        ) : resumoDaPauta(post.pauta) ? (
          <span className="text-text-secondary flex size-full items-center p-1 text-center">
            <span className="line-clamp-4 text-[0.55rem] leading-tight">
              {resumoDaPauta(post.pauta)}
            </span>
          </span>
        ) : (
          <span className="text-text-muted flex size-full items-center justify-center">
            <ImageOff aria-hidden className="size-5" />
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <SelosDasRedes plataformas={post.plataformas} />
          <StatusBadge status={post.status} noPortal />
          {/* "PROGRAMADO" VEM DEPOIS DO STATUS, e os dois não se repetem: o
              status é o ciclo com o cliente — ele aprovou —, e este é o que a
              agência fez depois. Antes da 0111 a linha era IDÊNTICA para a
              peça aprovada que ninguém agendou e para a que já está na fila
              da rede, que é a mesma queixa que criou o selo do lado de cá. */}
          {post.programado ? <SeloDeProgramado /> : null}
          {post.formato ? (
            <span className="text-text-muted text-xs">{post.formato}</span>
          ) : null}
        </div>

        <p className="leading-snug font-medium">{post.tema}</p>

        {/* SEM DATA A LINHA DIZ ISSO, e não desaparece: a peça está esperando
            uma decisão, e uma linha a menos faria o cartão parecer igual ao de
            uma peça datada — com um vão onde estava a data. "Sem data
            definida" é o que a agência ainda vai combinar, e o cliente decide
            a pauta antes disso (0044, 0076). */}
        <p className="text-text-muted text-sm tabular-nums">
          {post.dataPublicacao
            ? format(parseISO(post.dataPublicacao), "dd 'de' MMMM", {
                locale: ptBR,
              })
            : "Sem data definida"}
          {post.horario ? ` · ${post.horario}` : ""}
        </p>
      </div>
    </Link>
  );
}
