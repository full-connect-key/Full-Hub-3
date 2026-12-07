import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  ClipboardCheck,
  MessageSquare,
  Receipt,
  Sun,
  type LucideIcon,
} from "lucide-react";

import type { ResumoDaHome } from "@/lib/dados/home";

export function PrecisaDeMim({
  dados,
  notasRecusadas,
  notasEsperandoOSocio,
  notasPedidas,
  destinoDoComentario,
}: {
  dados: ResumoDaHome["precisa_de_mim"];
  /** Onde está o comentário mais antigo sem resposta — o material, não o módulo. */
  destinoDoComentario?: string | null;
  /** As minhas notas que voltaram e cujo mês ainda não tem nota nova. */
  notasRecusadas: number;
  /** Quantas esperam a conferência — zero para quem não é sócio. */
  notasEsperandoOSocio: number;
  notasPedidas: number;
}) {
  const linhas = linhasDoPrecisaDeMim({
    dados,
    notasRecusadas,
    notasEsperandoOSocio,
    notasPedidas,
    destinoDoComentario,
  });

  if (linhas.length === 0) return null;

  return (
    <section id="precisa-de-mim" className="space-y-2.5">
      <h2 className="text-text-secondary text-xs font-bold tracking-wider uppercase">
        Precisa de mim
      </h2>

      <ul className="flex flex-col gap-2">
        {linhas.map((linha) => (
          <li key={linha.href}>
            <Link
              href={linha.href}
              className="group bg-card rounded-card shadow-cartao hover:border-action/40 flex items-center gap-3 border p-3.5 transition-colors"
            >
              <span
                aria-hidden
                className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${linha.tom}`}
              >
                <linha.Icone className="size-[18px]" />
              </span>
              <span className="text-text-primary text-lg font-bold tabular-nums">
                {linha.quantos}
              </span>
              <span className="text-text-secondary min-w-0 flex-1 text-sm font-semibold">
                {linha.quantos === 1 ? linha.singular : linha.plural}
              </span>
              <ArrowRight
                aria-hidden
                className="text-text-muted group-hover:text-action-text size-4 shrink-0"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function linhasDoPrecisaDeMim({
  dados,
  notasRecusadas,
  notasEsperandoOSocio,
  notasPedidas,
  destinoDoComentario,
}: {
  dados: ResumoDaHome["precisa_de_mim"];
  notasRecusadas: number;
  notasEsperandoOSocio: number;
  notasPedidas: number;
  destinoDoComentario?: string | null;
}): {
  quantos: number;
  href: string;
  singular: string;
  plural: string;
  Icone: LucideIcon;
  tom: string;
}[] {
  return [
    {
      quantos: dados?.aprovacoes ?? 0,
      href: "/painel/gestao-tasks?aba=aprovacoes-internas",
      singular: "entrega esperando o seu aval interno",
      plural: "entregas esperando o seu aval interno",
      Icone: ClipboardCheck,
      tom: "bg-action-soft text-action-text",
    },
    {
      quantos: dados?.comentarios ?? 0,
      href: destinoDoComentario ?? "/painel/social-media",
      singular: "comentário de cliente sem resposta",
      plural: "comentários de cliente sem resposta",
      Icone: MessageSquare,
      tom: "bg-ferias-soft text-ferias",
    },
    {
      quantos: dados?.pedidos_rh ?? 0,
      href: "/painel/full-days?aba=aprovacoes",
      singular: "pedido de Day Off esperando você",
      plural: "pedidos de Day Off esperando você",
      Icone: Sun,
      tom: "bg-warning-soft text-warning",
    },
    {
      quantos: notasRecusadas,
      href: "/painel/notas-fiscais",
      singular: "nota fiscal sua para reenviar",
      plural: "notas fiscais suas para reenviar",
      Icone: Receipt,
      tom: "bg-danger-soft text-danger",
    },
    {
      quantos: notasEsperandoOSocio,
      href: "/painel/financeiro?aba=notas",
      singular: "nota fiscal da equipe esperando você",
      plural: "notas fiscais da equipe esperando você",
      Icone: Banknote,
      tom: "bg-success-soft text-success",
    },
    {
      quantos: notasPedidas,
      href: "/painel/notas-fiscais",
      singular: "nota fiscal que o Financeiro pediu e você não mandou",
      plural: "notas fiscais que o Financeiro pediu e você não mandou",
      Icone: Receipt,
      tom: "bg-neutral-soft text-neutral",
    },
  ].filter((linha) => linha.quantos > 0);
}
