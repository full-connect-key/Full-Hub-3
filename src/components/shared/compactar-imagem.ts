"use client";

import { TETO_DA_FAMILIA } from "@/lib/dominio/arquivos";

const TETO = TETO_DA_FAMILIA.imagem;
const LADO_MAXIMO = 8000;

/**
 * COMPACTA A IMAGEM QUE PASSA DO TETO, no navegador, antes de subir (pedido
 * do usuário: artes de mais de 15 MB não subiam). JPG vira JPG; PNG e WebP
 * viram WebP, que guarda a transparência. Abaixa a qualidade (e, no limite,
 * o tamanho) até caber. O que não é imagem de pixel, ou já cabe, volta igual.
 */
export async function compactarSePreciso(arquivo: File): Promise<File> {
  if (arquivo.size <= TETO) return arquivo;
  if (!/^image\/(jpeg|png|webp)$/.test(arquivo.type)) return arquivo;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(arquivo);
  } catch {
    return arquivo;
  }

  const tipo = arquivo.type === "image/jpeg" ? "image/jpeg" : "image/webp";
  const extensao = tipo === "image/jpeg" ? "jpg" : "webp";
  let escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height));

  for (let tentativa = 0; tentativa < 8; tentativa++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    for (const qualidade of [0.92, 0.85, 0.75]) {
      const blob = await new Promise<Blob | null>((ok) =>
        canvas.toBlob(ok, tipo, qualidade),
      );
      if (blob && blob.size <= TETO) {
        bitmap.close();
        const nome = arquivo.name.replace(/\.[^.]+$/, "") + "." + extensao;
        return new File([blob], nome, { type: tipo, lastModified: Date.now() });
      }
    }
    escala *= 0.8;
  }
  bitmap.close();
  return arquivo;
}
