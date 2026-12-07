import type { JSONContent } from "@tiptap/react";

const ENDERECO = /\b(?:https?:\/\/|www\.)[^\s<>"']+[^\s<>"'.,;:!?)\]]/gi;

export function comLinks(
  doc: JSONContent | null | undefined,
): JSONContent | null {
  if (!doc) return null;
  const andar = (no: JSONContent): JSONContent => {
    if (
      no.type === "text" &&
      no.text &&
      !(no.marks ?? []).some((m) => m.type === "link")
    ) {
      const partes: JSONContent[] = [];
      let resto = 0;
      for (const m of no.text.matchAll(ENDERECO)) {
        const i = m.index ?? 0;
        if (i > resto) partes.push({ ...no, text: no.text.slice(resto, i) });
        const href = m[0].startsWith("http") ? m[0] : `https://${m[0]}`;
        partes.push({
          ...no,
          text: m[0],
          marks: [...(no.marks ?? []), { type: "link", attrs: { href } }],
        });
        resto = i + m[0].length;
      }
      if (partes.length === 0) return no;
      if (resto < no.text.length)
        partes.push({ ...no, text: no.text.slice(resto) });
      return { type: "__varios", content: partes };
    }
    if (!no.content) return no;
    const filhos = no.content
      .map(andar)
      .flatMap((f) => (f.type === "__varios" ? (f.content ?? []) : [f]));
    return { ...no, content: filhos };
  };
  return andar(doc);
}

/** O briefing gravado só como texto (sem o JSON do editor), com os links. */
export function docDoTexto(
  texto: string | null | undefined,
): JSONContent | null {
  const linhas = (texto ?? "").split("\n");
  if (!linhas.some((l) => l.trim())) return null;
  return comLinks({
    type: "doc",
    content: linhas.map((l) =>
      l.trim()
        ? { type: "paragraph", content: [{ type: "text", text: l }] }
        : { type: "paragraph" },
    ),
  });
}

