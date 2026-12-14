"use client";

import { useState } from "react";

/**
 * A FOTO DA CONTA COMO FOI ENVIADA (pedido do usuário, 14/12/2026): sem
 * ampliar o desenho. A versão anterior media a margem do arquivo e dava zoom
 * para o desenho encher o círculo, e o logo saía cortado.
 *
 * A imagem quadrada (ou quase) preenche o círculo, como qualquer foto de
 * perfil; a que é larga ou alta aparece inteira, com respiro.
 */
export function FotoNoCirculo({ src, alt }: { src: string; alt: string }) {
  const [inteira, setInteira] = useState(false);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onLoad={(e) => {
        const { naturalWidth: l, naturalHeight: a } = e.currentTarget;
        const proporcao = a > 0 ? l / a : 1;
        setInteira(!(proporcao > 0.8 && proporcao < 1.25));
      }}
      className={
        inteira ? "size-full object-contain p-3" : "size-full object-cover"
      }
    />
  );
}
