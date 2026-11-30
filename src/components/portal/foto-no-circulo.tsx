"use client";

import { useState } from "react";

/**
 * A FOTO DA CONTA DENTRO DO CÍRCULO, sem parecer cortada.
 *
 * Relato do usuário: o logo quadrado saía como um quadradinho no meio do
 * círculo branco. A regra antiga era uma só — `contain` com respiro —, certa
 * para marca LARGA (um wordmark perderia metade em `cover`) e errada para
 * imagem quadrada, que é feita para preencher o círculo.
 *
 * A proporção decide, e quem a conhece é a própria imagem ao carregar:
 * quadrada (ou quase) preenche; larga ou alta fica inteira, com respiro.
 */
export function FotoNoCirculo({ src, alt }: { src: string; alt: string }) {
  const [quadrada, setQuadrada] = useState(false);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      ref={(img) => {
        // Imagem que já veio do cache não dispara `onLoad`.
        if (img?.complete && img.naturalWidth > 0) {
          const p = img.naturalWidth / img.naturalHeight;
          if (p > 0.8 && p < 1.25 !== quadrada) setQuadrada(p > 0.8 && p < 1.25);
        }
      }}
      onLoad={(e) => {
        const p = e.currentTarget.naturalWidth / e.currentTarget.naturalHeight;
        setQuadrada(p > 0.8 && p < 1.25);
      }}
      className={
        quadrada ? "size-full object-cover" : "size-full object-contain p-3"
      }
    />
  );
}
