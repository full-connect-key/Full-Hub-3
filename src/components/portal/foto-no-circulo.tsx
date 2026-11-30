"use client";

import { useEffect, useState } from "react";

type Enquadre = {
  /** Quanto ampliar para o DESENHO (sem a margem do arquivo) encher a moldura. */
  zoom: number;
  /** Onde fica o centro do desenho dentro do arquivo, de 0 a 100. */
  x: number;
  y: number;
};

const LADO = 64;

/**
 * Acha o desenho dentro do arquivo: tudo o que difere da cor dos cantos.
 * Devolve `null` quando a imagem não é quadrada (marca larga fica inteira) ou
 * quando não dá para ler os pontos.
 */
function medir(img: HTMLImageElement): Enquadre | null {
  const proporcao = img.naturalWidth / img.naturalHeight;
  if (!(proporcao > 0.8 && proporcao < 1.25)) return null;

  const tela = document.createElement("canvas");
  tela.width = LADO;
  tela.height = LADO;
  const ctx = tela.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { zoom: 1, x: 50, y: 50 };
  ctx.drawImage(img, 0, 0, LADO, LADO);

  let pontos: Uint8ClampedArray;
  try {
    pontos = ctx.getImageData(0, 0, LADO, LADO).data;
  } catch {
    // O navegador não deixou ler: preenche sem ampliar.
    return { zoom: 1, x: 50, y: 50 };
  }

  const cor = (x: number, y: number) => {
    const i = (y * LADO + x) * 4;
    return [pontos[i], pontos[i + 1], pontos[i + 2], pontos[i + 3]];
  };
  const fundo = cor(0, 0);
  const eFundo = (x: number, y: number) => {
    const c = cor(x, y);
    if (c[3] < 24) return true; // transparente
    if (fundo[3] < 24) return false;
    return (
      Math.abs(c[0] - fundo[0]) + Math.abs(c[1] - fundo[1]) + Math.abs(c[2] - fundo[2]) < 36
    );
  };

  let x0 = LADO;
  let y0 = LADO;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++) {
      if (eFundo(x, y)) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return { zoom: 1, x: 50, y: 50 };

  const largura = x1 - x0 + 1;
  const altura = y1 - y0 + 1;
  // O menor lado do desenho enche a moldura; o teto evita ampliar um desenho
  // miúdo até virar borrão.
  const zoom = Math.min(LADO / Math.min(largura, altura), 2.2);
  return {
    zoom: Math.max(zoom, 1),
    x: ((x0 + x1 + 1) / 2 / LADO) * 100,
    y: ((y0 + y1 + 1) / 2 / LADO) * 100,
  };
}

/**
 * A FOTO DA CONTA PREENCHE O CÍRCULO — decisão do usuário: "preciso que
 * preencha o círculo", com zoom.
 *
 * O arquivo de logo costuma trazer uma MARGEM em volta do desenho (o da conta
 * que motivou isto é um quadrado azul com borda branca). Encaixado inteiro,
 * sobrava branco; preenchendo o arquivo, a borda branca continuava lá. Aqui a
 * tela mede onde o desenho está de fato e amplia até ELE encher o círculo —
 * os cantos do desenho ficam fora, que é o que um círculo faz com um quadrado.
 *
 * Marca LARGA ou ALTA (um nome por extenso) continua inteira, com respiro:
 * ampliada, perderia metade das letras.
 */
export function FotoNoCirculo({ src, alt }: { src: string; alt: string }) {
  const [medida, setMedida] = useState<{ de: string; enquadre: Enquadre | null } | null>(null);

  useEffect(() => {
    let vivo = true;
    // UMA CÓPIA À PARTE para medir, pedida com permissão de leitura: a imagem
    // da tela não é tocada, então uma recusa aqui não a derruba.
    const copia = new Image();
    copia.crossOrigin = "anonymous";
    copia.onload = () => {
      if (vivo) setMedida({ de: src, enquadre: medir(copia) });
    };
    copia.onerror = () => {
      if (vivo) setMedida({ de: src, enquadre: { zoom: 1, x: 50, y: 50 } });
    };
    copia.src = src;
    return () => {
      vivo = false;
    };
  }, [src]);

  const pronta = medida?.de === src;
  const enquadre = pronta ? medida.enquadre : null;

  if (pronta && enquadre === null) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt} className="size-full object-contain p-3" />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className="size-full object-cover"
      style={
        enquadre
          ? {
              transformOrigin: `${enquadre.x}% ${enquadre.y}%`,
              transform: `translate(${50 - enquadre.x}%, ${50 - enquadre.y}%) scale(${enquadre.zoom})`,
            }
          : // Enquanto mede, não aparece: evita o pulo de tamanho.
            { opacity: 0 }
      }
    />
  );
}
