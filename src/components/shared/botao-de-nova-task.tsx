"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ANCORAS, ancora } from "@/lib/tour/ancoras";
import { chamarAcao } from "@/lib/acoes/cliente";
import { criarRascunho } from "@/app/(interno)/painel/gestao-tasks/acoes";
import { cn } from "@/lib/utils";

export function BotaoDeNovaTask({
  className,
  id,
  atalho,
  destaque,
}: {
  className?: string;
  id?: string;
  /** A tecla que faz a mesma coisa, mostrada dentro do botão. */
  atalho?: string;
  destaque?: boolean;
}) {
  const router = useRouter();
  const [abrindo, iniciar] = useTransition();

  function abrir() {
    iniciar(async () => {
      const resultado = await chamarAcao(() => criarRascunho());
      if (!resultado.ok) {
        toast.error(resultado.error);
        return;
      }
      router.push(`/painel/gestao-tasks/${resultado.dados}`);
    });
  }

  return (
    <Button
      id={id}
      {...ancora(ANCORAS.novaTask)}
      className={cn(
        destaque &&
          "pilula-de-acao text-action-foreground h-11 rounded-full text-sm font-bold hover:brightness-105",
        className,
      )}
      onClick={abrir}
      disabled={abrindo}
    >
      {abrindo ? <Loader2 className="animate-spin" /> : <Plus aria-hidden />}
      Nova task
      {atalho ? (
        <kbd className="bg-primary-foreground/15 ml-1 hidden rounded px-1.5 py-0.5 text-[10px] sm:inline">
          {atalho}
        </kbd>
      ) : null}
    </Button>
  );
}
