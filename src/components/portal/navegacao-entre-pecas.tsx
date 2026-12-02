"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

export function NavegacaoEntrePecas({
  anterior,
  proximo,
  posicao,
  total,
  rotulo,
}: {
  anterior: string | null;
  proximo: string | null;
  posicao: number | null;
  total: number;
  rotulo: string;
}) {
  const router = useRouter();

  useEffect(() => {
    if (!anterior && !proximo) return;

    function naTecla(evento: KeyboardEvent) {
      if (evento.metaKey || evento.ctrlKey || evento.altKey) return;

      // QUEM ESTÁ DIGITANDO FICA COM A TECLA. `isContentEditable` cobre o
      // editor rico, que não é input nem textarea.
      const alvo = evento.target as HTMLElement | null;
      const digitando =
        alvo?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(alvo?.tagName ?? "");
      if (digitando) return;

      if (evento.key === "ArrowLeft" && anterior) router.push(anterior);
      if (evento.key === "ArrowRight" && proximo) router.push(proximo);
    }

    window.addEventListener("keydown", naTecla);
    return () => window.removeEventListener("keydown", naTecla);
  }, [anterior, proximo, router]);

  if (!anterior && !proximo) return null;

  return (
    <nav aria-label={rotulo} className="flex items-center gap-1.5">
      <Passo href={anterior} rotulo="Peça anterior" lado="anterior" />

      {/* O NÚMERO SÓ APARECE QUANDO ELE É SABIDO. `posicao` é nula quando a
          peça não está na lista do recorte — um material que chegou por link
          direto e não é do mês aberto —, e "— de 8" não informa nada. */}
      {posicao !== null && total > 1 ? (
        <span className="text-text-muted px-1 text-sm tabular-nums">
          <span className="sr-only">
            Peça {posicao} de {total}
          </span>
          <span aria-hidden>
            {posicao} de {total}
          </span>
        </span>
      ) : null}

      <Passo href={proximo} rotulo="Próxima peça" lado="proximo" />
    </nav>
  );
}

function Passo({
  href,
  rotulo,
  lado,
}: {
  href: string | null;
  rotulo: string;
  lado: "anterior" | "proximo";
}) {
  const seta =
    lado === "anterior" ? (
      <ChevronLeft aria-hidden className="size-4 shrink-0" />
    ) : (
      <ChevronRight aria-hidden className="size-4 shrink-0" />
    );

  // A PALAVRA SOME NO CELULAR e a seta fica. Em 375px esta linha divide o
  // espaço com o "voltar" e o título; o rótulo acessível continua inteiro nos
  // dois tamanhos, então quem usa leitor de tela nunca ouve só uma seta.
  const palavra = (
    <span className="hidden sm:inline">
      {lado === "anterior" ? "Anterior" : "Próxima"}
    </span>
  );

  const forma =
    "inline-flex min-h-9 items-center gap-1 rounded-md border px-2.5 text-sm font-medium";

  if (!href) {
    return (
      <span aria-hidden className={cn(forma, "bg-muted text-text-muted")}>
        {lado === "anterior" ? seta : null}
        {palavra}
        {lado === "proximo" ? seta : null}
      </span>
    );
  }

  return (
    <Link href={href} aria-label={rotulo} className={cn(forma, "hover:bg-accent transition-colors")}>
      {lado === "anterior" ? seta : null}
      {palavra}
      {lado === "proximo" ? seta : null}
    </Link>
  );
}
