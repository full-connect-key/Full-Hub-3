"use client";

import { useState } from "react";
import { ImageOff } from "lucide-react";

import { cn } from "@/lib/utils";

/** O slide pode ser vídeo (carrossel de vídeos): decide pela extensão do caminho. */
function ehVideo(endereco: string): boolean {
  const caminho = endereco.split(/[?#]/)[0] ?? "";
  return /\.(mp4|mov|webm|m4v)$/i.test(caminho);
}

function ehEndereco(valor: string): boolean {
  return /^(https?:\/\/|\/|data:|blob:)/i.test(valor);
}
export function ImagemAssinada({
  src,
  alt,
  className,
  aoFalhar,
  emFluxo = false,
}: {
  emFluxo?: boolean;
  /** O endereço já assinado. Nulo quando a assinatura não veio. */
  src: string | null;
  alt: string;
  className?: string;
  /** O que desenhar no lugar. Sem ele, o aviso padrão. */
  aoFalhar?: React.ReactNode;
}) {
  const [falhou, setFalhou] = useState(false);

  // O CAMINHO CRU É TRATADO COMO AUSENTE, e não tentado: ver o cabeçalho.
  const endereco = src && ehEndereco(src) ? src : null;
  if (src && !endereco) {
    console.error(
      "[imagem] o caminho chegou sem assinatura, e não é endereço:",
      src,
    );
  }

  if (!endereco || falhou) {
    return (
      aoFalhar ?? (
        <span
          className="bg-neutral-soft text-text-muted absolute inset-0 flex flex-col items-center justify-center gap-1 p-2 text-center"
          role="img"
          aria-label={
            endereco
              ? "O arquivo não pôde ser carregado"
              : "O arquivo não está disponível"
          }
        >
          <ImageOff aria-hidden className="size-5 shrink-0" />
          <span className="line-clamp-2 text-[11px] leading-tight">
            {endereco ? "Não foi possível carregar" : "Arquivo indisponível"}
          </span>
        </span>
      )
    );
  }

  if (ehVideo(endereco)) {
    return (
      <video
        src={`${endereco}#t=0.1`}
        controls
        playsInline
        preload="metadata"
        aria-label={alt || undefined}
        onError={() => setFalhou(true)}
        className={cn(
          !emFluxo && "absolute inset-0 size-full",
          "bg-black object-contain",
          className,
        )}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={endereco}
      alt={alt}
      onError={() => setFalhou(true)}
      className={cn(!emFluxo && "absolute inset-0 size-full", className)}
    />
  );
}
