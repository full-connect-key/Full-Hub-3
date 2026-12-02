import { ImageIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export function CapaDoCartao({
  url,
  alt,
  proporcao = "larga",
  semCapa = "nada",
  className,
}: {
  url: string | null;
  /** O nome da campanha; é o que um leitor de tela ouve no lugar da imagem. */
  alt: string;
  proporcao?: "larga" | "quadrada";
  /** O que desenhar quando não há capa — ver as três respostas acima. */
  semCapa?: "nada" | "moldura" | "fundo";
  className?: string;
}) {
  const forma =
    proporcao === "quadrada" ? "aspect-square" : "aspect-[16/6]";

  if (!url) {
    if (semCapa === "nada") return null;

    if (semCapa === "fundo") {
      return (
        <div
          aria-hidden
          className={cn("bg-brand-navy rounded-lg", forma, className)}
        />
      );
    }

    return (
      <div
        className={cn(
          "border-border bg-muted text-text-muted flex items-center justify-center rounded-lg border border-dashed",
          forma,
          className,
        )}
      >
        <ImageIcon aria-hidden className="size-5" />
      </div>
    );
  }

  return (
    // `next/image` exigiria declarar o domínio do Supabase em `next.config`, e
    // a URL assinada muda de assinatura a cada hora — o cache dele guardaria
    // uma que vence. Uma tag simples é o que esta imagem precisa.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={`Capa de ${alt}`}
      className={cn("w-full rounded-lg object-cover", forma, className)}
    />
  );
}
