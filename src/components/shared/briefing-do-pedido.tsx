import type { JSONContent } from "@tiptap/core";

import { VisualizadorRico } from "@/components/shared/editor-rico-tardio";

export function BriefingDoPedido({
  texto,
  rico,
  className,
}: {
  texto: string | null;
  rico: unknown;
  className?: string;
}) {
  if (!texto?.trim()) return null;

  // O TEXTO DECIDE SE HÁ BRIEFING, e nunca o documento. Um doc do TipTap sem
  // nada dentro ainda é um parágrafo vazio — guardá-lo é guardar o formato do
  // nada —, e é essa a regra do par `descricao_rica`/`descricao_texto` desde
  // o Sprint 3B.
  const doc = rico as { content?: unknown } | null;
  const temRico = Array.isArray(doc?.content) && doc.content.length > 0;

  if (temRico) {
    return (
      <VisualizadorRico conteudo={rico as JSONContent} className={className} />
    );
  }

  return (
    <p className="text-text-secondary text-sm whitespace-pre-wrap">{texto}</p>
  );
}
