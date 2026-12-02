"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Voltar({
  para,
  rotulo,
  className,
}: {
  /** Para onde ir quando não há passo de trás. É o nome do lugar, não "voltar". */
  para: string;
  rotulo: string;
  className?: string;
}) {
  const router = useRouter();

  return (
    <Button
      asChild
      variant="ghost"
      size="sm"
      className={cn("text-text-secondary -ms-2 w-fit", className)}
    >
      <Link
        href={para}
        onClick={(evento) => {
          // CLIQUE MODIFICADO PASSA DIRETO: quem segura Ctrl, Shift ou Cmd,
          // ou clica com o meio, está pedindo outra aba — e aba nova não tem
          // passo de trás nenhum para dar.
          if (
            evento.metaKey ||
            evento.ctrlKey ||
            evento.shiftKey ||
            evento.altKey ||
            evento.button !== 0
          ) {
            return;
          }
          if (typeof window !== "undefined" && window.history.length > 1) {
            evento.preventDefault();
            router.back();
          }
        }}
      >
        <ArrowLeft aria-hidden className="size-4" />
        {rotulo}
      </Link>
    </Button>
  );
}
