"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { chamarEMostrar } from "@/lib/acoes/cliente";
import type { Resultado } from "@/lib/acoes/resultado";
import { cn } from "@/lib/utils";

/**
 * ARRASTAR O POST PARA OUTRO DIA (0198). Pedido da social media: puxar e
 * soltar o post no calendário para trocar a data — no painel e no portal.
 *
 * É o arrastar nativo do navegador: o post leva o id no `dataTransfer`, o dia
 * que recebe chama a ação com a data dele. Sem biblioteca: são dois eventos.
 */
const TIPO = "application/x-fullhub-post";

export function PostArrastavel({
  id,
  children,
  className,
}: {
  id: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(TIPO, id);
        e.dataTransfer.effectAllowed = "move";
      }}
      className={cn("cursor-grab active:cursor-grabbing", className)}
    >
      {children}
    </div>
  );
}

export function DiaQueRecebePost({
  dia,
  remarcar,
  children,
  className,
}: {
  /** `YYYY-MM-DD`. */
  dia: string;
  remarcar: (postId: string, dia: string) => Promise<Resultado>;
  children: ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const [sobre, setSobre] = useState(false);
  const [salvando, comecar] = useTransition();

  return (
    <div
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(TIPO)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (!sobre) setSobre(true);
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        const id = e.dataTransfer.getData(TIPO);
        setSobre(false);
        if (!id) return;
        e.preventDefault();
        comecar(async () => {
          const r = await chamarEMostrar(() => remarcar(id, dia));
          if (r.ok) router.refresh();
        });
      }}
      className={cn(
        className,
        sobre && "ring-accent-strong ring-2 ring-inset",
        salvando && "opacity-60",
      )}
    >
      {children}
    </div>
  );
}
