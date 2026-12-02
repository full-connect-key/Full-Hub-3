"use client";

import Link from "next/link";
import { BookOpen, CircleHelp, Compass } from "lucide-react";

import { useTour } from "@/components/tour/provedor-do-tour";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Tour } from "@/lib/tour/passos";

export function MenuDeAjuda({
  tour,
  rotuloDoTour,
  comecado,
  convidaARever,
  hrefDosPlaybooks,
}: {
  tour: Tour;
  /** "o tour do painel" / "o tour do portal" — a frase muda com a área. */
  rotuloDoTour: string;
  /** A pessoa parou no meio: o item diz "retomar" em vez de "fazer". */
  comecado: boolean;
  /** O tour mudou de verdade desde que ela o concluiu. */
  convidaARever: boolean;
  /** `null` no portal: o Acervo é interno, e o cliente não o alcança. */
  hrefDosPlaybooks: string | null;
}) {
  const { comecar, andando } = useTour();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="disco-da-topbar rounded-full"
          aria-label="Ajuda"
        >
          <CircleHelp aria-hidden />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          {convidaARever
            ? "O tour mudou desde a última vez que você o fez."
            : "Como o Full Hub funciona"}
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          // DESLIGADO ENQUANTO UM TOUR CORRE, em vez de começar de novo: o
          // clique recomeçaria do passo zero e a pessoa perderia o lugar sem
          // ter pedido. Um item que faz a coisa errada é pior que um item
          // desligado.
          disabled={andando}
          onSelect={() => comecar(tour)}
        >
          <Compass aria-hidden />
          {comecado ? `Retomar ${rotuloDoTour}` : `Fazer ${rotuloDoTour}`}
        </DropdownMenuItem>

        {hrefDosPlaybooks ? (
          <DropdownMenuItem asChild>
            <Link href={hrefDosPlaybooks}>
              <BookOpen aria-hidden />
              Playbooks no Acervo
            </Link>
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
