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
          {post.programado ? <SeloDeProgramado /> : null}
          {post.formato ? (
            <span className="text-text-muted text-xs">{post.formato}</span>
          ) : null}
        </div>

        <p className="leading-snug font-medium">{post.tema}</p>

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
