import {
  Bookmark,
  BookOpen,
  Clapperboard,
  GraduationCap,
  Mic,
  Sparkles,
  Tv,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import type { RecCategoria } from "@/lib/supabase/database.types";

export const CATEGORIAS: RecCategoria[] = [
  "filme",
  "serie",
  "livro",
  "curso",
  "ferramenta",
  "podcast",
  "referencia",
  "outro",
];

export const ROTULOS_DE_CATEGORIA: Record<RecCategoria, string> = {
  filme: "Filme",
  serie: "Série",
  livro: "Livro",
  curso: "Curso",
  ferramenta: "Ferramenta",
  podcast: "Podcast",
  referencia: "Referência",
  outro: "Outro",
};

export const COR_DA_CATEGORIA: Record<RecCategoria, string> = {
  filme: "bg-ferias-soft text-ferias",
  serie: "bg-ferias-soft text-ferias",
  livro: "bg-blue-soft text-accent-strong",
  curso: "bg-blue-soft text-accent-strong",
  ferramenta: "bg-success-soft text-success",
  podcast: "bg-warning-soft text-warning",
  referencia: "bg-neutral-soft text-neutral",
  outro: "bg-neutral-soft text-neutral",
};

export const ICONE_DA_CATEGORIA: Record<RecCategoria, LucideIcon> = {
  filme: Clapperboard,
  serie: Tv,
  livro: BookOpen,
  curso: GraduationCap,
  ferramenta: Wrench,
  podcast: Mic,
  referencia: Bookmark,
  outro: Sparkles,
};

export const ORDENS = ["recentes", "curtidas"] as const;
export type OrdemDoFeed = (typeof ORDENS)[number];

export const ROTULOS_DE_ORDEM: Record<OrdemDoFeed, string> = {
  recentes: "Recentes",
  curtidas: "Mais curtidas",
};

export function lerOrdem(valor: string | string[] | undefined): OrdemDoFeed {
  return valor === "curtidas" ? "curtidas" : "recentes";
}

export function lerCategoria(valor: string | string[] | undefined): RecCategoria | null {
  if (typeof valor === "string" && (CATEGORIAS as string[]).includes(valor)) {
    return valor as RecCategoria;
  }
  return null;
}

export function normalizarTag(bruta: string): string {
  return bruta.trim().toLowerCase();
}

export function lerTags(texto: string): string[] {
  const vistas = new Set<string>();
  for (const parte of texto.split(",")) {
    const tag = normalizarTag(parte);
    if (tag) vistas.add(tag);
  }
  return [...vistas];
}

export function tempoRelativo(iso: string, agoraISO: string): string | null {
  const minutos = Math.floor(
    (new Date(agoraISO).getTime() - new Date(iso).getTime()) / 60000,
  );

  if (minutos < 1) return "agora";
  if (minutos < 60) return `há ${minutos} min`;

  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${horas} ${horas === 1 ? "hora" : "horas"}`;

  const dias = Math.floor(horas / 24);
  if (dias === 1) return "ontem";
  if (dias < 7) return `há ${dias} dias`;

  return null;
}

export function nuvemDeTags(
  posts: { tags: string[] | null }[],
  limite = 12,
): { tag: string; quantas: number }[] {
  const conta = new Map<string, number>();
  for (const post of posts) {
    for (const tag of post.tags ?? []) {
      conta.set(tag, (conta.get(tag) ?? 0) + 1);
    }
  }
  return [...conta.entries()]
    .map(([tag, quantas]) => ({ tag, quantas }))
    .sort((a, b) => b.quantas - a.quantas || a.tag.localeCompare(b.tag))
    .slice(0, limite);
}

/** O domínio do link, para o cartão dizer de onde é sem mostrar a URL
 *  inteira. Endereço inválido devolve null em vez de estourar: o campo é
 *  livre, e um feed não pode quebrar por causa de um link torto. */
export function dominioDoLink(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}
