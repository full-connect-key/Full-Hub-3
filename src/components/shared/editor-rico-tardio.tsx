"use client";

import dynamic from "next/dynamic";

/**
 * O EDITOR E O VISUALIZADOR CARREGAM SÓ QUANDO APARECEM (refatoração de
 * velocidade): o Tiptap é das peças mais pesadas que o navegador baixa, e a
 * maior parte das telas abre sem briefing nenhum à vista. Mesmas props dos
 * originais em `editor-rico.tsx`.
 */
function Carregando() {
  return <div aria-busy="true" className="bg-muted h-24 animate-pulse rounded-md" />;
}

export const EditorRico = dynamic(
  () => import("./editor-rico").then((m) => m.EditorRico),
  { ssr: false, loading: Carregando },
);

export const VisualizadorRico = dynamic(
  () => import("./editor-rico").then((m) => m.VisualizadorRico),
  { ssr: false, loading: Carregando },
);
