"use client";

import dynamic from "next/dynamic";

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
