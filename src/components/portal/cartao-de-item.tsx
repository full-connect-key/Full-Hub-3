"use client";

import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { FileImage, Megaphone, Paperclip } from "lucide-react";

import { ImagemAssinada } from "@/components/shared/imagem-assinada";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import {
  estaVencendo,
  ROTULO_DO_TIPO,
  type ItemDoPortal,
  type TipoDeItem,
} from "@/lib/dominio/portal";
import { cn } from "@/lib/utils";
import type { Ancora } from "@/lib/tour/ancoras";

const ICONE: Record<TipoDeItem, typeof Paperclip> = {
  subtask: Paperclip,
  post: FileImage,
  deliverable: Megaphone,
};

export function CartaoDeItem({
  item,
  hoje,
  aoAbrir,
  href,
  ancora,
}: {
  item: ItemDoPortal;
  hoje: string;
  aoAbrir?: (item: ItemDoPortal) => void;
  href?: string;
  ancora?: Ancora;
}) {
  const Icone = ICONE[item.tipo];

  const encerrado = item.status === "aprovado" || item.status === "rejeitado";
  const vencido = !encerrado && estaVencendo(item.prazo, hoje);

  const conteudo = (
    <article
      data-tour={ancora}
      className={cn(
        "bg-surface-card rounded-card shadow-cartao flex gap-4 border p-4 text-left transition-colors sm:p-5",
        (aoAbrir || href) && "hover:border-accent-strong",
      )}
    >
      {/* A miniatura é opcional e some no celular: 96px de imagem valem menos
          que 96px de título quando a tela tem 375. */}
      {item.miniatura ? (
        <div className="relative hidden size-20 shrink-0 overflow-hidden rounded-lg border sm:block">
          <ImagemAssinada
            src={item.miniatura}
            alt=""
            className="object-cover"
          />
        </div>
      ) : (
        /* SEM IMAGEM, O CARTÃO AINDA MOSTRA QUE HÁ MATERIAL: PDF e link não
           viram miniatura, e a caixa vazia fazia o cartão parecer só texto. */
        <div className="bg-muted text-text-muted hidden size-20 shrink-0 items-center justify-center rounded-lg sm:flex">
          <Icone aria-hidden className="size-7" />
        </div>
      )}

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-text-muted inline-flex items-center gap-1.5 text-xs">
            <Icone aria-hidden className="size-3.5" />
            {ROTULO_DO_TIPO[item.tipo]}
          </span>
          <StatusBadge status={item.status} noPortal />
        </div>

        <p className="text-base leading-snug font-bold tracking-[-0.015em]">
          {item.titulo}
        </p>

        {/* A demanda é contexto, e fica embaixo — o item é o que se decide. */}
        <p className="text-text-muted truncate text-sm">{item.demanda}</p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {item.prazo ? (
            <Badge
              variant="outline"
              className={cn(
                "tabular-nums",
                encerrado && "text-text-muted",
                vencido && "bg-danger-soft text-danger border-transparent",
              )}
            >
              {encerrado ? "" : vencido ? "Vence hoje · " : "Prazo · "}
              {format(parseISO(item.prazo), "dd 'de' MMMM", { locale: ptBR })}
            </Badge>
          ) : (
            <span className="text-text-muted text-xs">Sem prazo definido</span>
          )}
        </div>
      </div>
    </article>
  );

  if (href) {
    return (
      <Link href={href} className="block">
        {conteudo}
      </Link>
    );
  }

  if (!aoAbrir) return conteudo;

  return (
    <button
      type="button"
      onClick={() => aoAbrir(item)}
      className="block w-full"
    >
      {conteudo}
    </button>
  );
}
