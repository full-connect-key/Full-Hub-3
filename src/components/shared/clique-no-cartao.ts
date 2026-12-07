"use client";

import { useRef } from "react";

const INTERATIVOS =
  'a,button,input,select,textarea,label,[role="button"],[role="combobox"],[role="menuitem"],[role="option"],[data-radix-collection-item]';

/** O mesmo 6px da restrição de ativação do `PointerSensor` dos dois boards. */
const ARRASTO_MINIMO = 6;

export function useCliqueNoCartao(abrir: () => void) {
  const inicio = useRef<{ x: number; y: number } | null>(null);

  return {
    // `Capture` de propósito: os `listeners` do dnd-kit também escutam
    // `onPointerDown`, e um deles chama `stopPropagation` no bloco das ações.
    // Na fase de captura o evento desce antes de qualquer um deles parar.
    onPointerDownCapture: (evento: React.PointerEvent<HTMLElement>) => {
      inicio.current = { x: evento.clientX, y: evento.clientY };
    },
    onClick: (evento: React.MouseEvent<HTMLElement>) => {
      const partiu = inicio.current;
      inicio.current = null;
      if (partiu) {
        const andou = Math.hypot(evento.clientX - partiu.x, evento.clientY - partiu.y);
        if (andou >= ARRASTO_MINIMO) return;
      }

      const alvo = evento.target as HTMLElement | null;
      if (alvo?.closest(INTERATIVOS)) return;
      if (typeof window !== "undefined" && window.getSelection()?.toString()) return;
      abrir();
    },
  };
}
