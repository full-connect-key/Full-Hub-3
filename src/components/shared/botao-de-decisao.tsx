"use client";

import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DECISOES, type Decisao } from "@/lib/aprovacoes/decisoes";
import { cn } from "@/lib/utils";

export function BotaoDeDecisao({
  decisao,
  rotulo,
  size = "default",
  carregando = false,
  disabled = false,
  className,
  onClick,
  ...resto
}: {
  decisao: Decisao;
  /** Outra frase, quando o botão confirma em vez de oferecer. */
  rotulo?: string;
  size?: "sm" | "default";
  carregando?: boolean;
} & Omit<React.ComponentProps<typeof Button>, "variant" | "size">) {
  const { rotulo: padrao, Icone, variant } = DECISOES[decisao];

  return (
    <Button
      variant={variant}
      size={size}
      disabled={disabled || carregando}
      className={className}
      onClick={onClick}
      {...resto}
    >
      {carregando ? (
        <Loader2 aria-hidden className="animate-spin" />
      ) : (
        <Icone aria-hidden />
      )}
      {rotulo ?? padrao}
    </Button>
  );
}

export function ConteudoDaDecisao({
  decisao,
  rotulo,
}: {
  decisao: Decisao;
  rotulo?: string;
}) {
  const { rotulo: padrao, Icone, classeDeTexto } = DECISOES[decisao];
  return (
    <span className={cn("inline-flex items-center gap-2", classeDeTexto)}>
      <Icone aria-hidden className="size-4" />
      {rotulo ?? padrao}
    </span>
  );
}
