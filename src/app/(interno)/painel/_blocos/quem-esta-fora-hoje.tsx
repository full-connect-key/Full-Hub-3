import Link from "next/link";
import { CalendarOff } from "lucide-react";

import { UserAvatar } from "@/components/shared/user-avatar";
import type { ResumoDaHome } from "@/lib/dados/home";
import { CORES_DE_PRESENCA, ROTULOS_DE_PRESENCA } from "@/lib/dominio/full-days";
import type { PresencaStatus } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

export function QuemEstaForaHoje({ pessoas }: { pessoas: ResumoDaHome["fora_hoje"] }) {
  if (!pessoas || pessoas.length === 0) return null;

  return (
    <section className="bg-surface-card rounded-card border p-4">
      <h2 className="text-text-secondary flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
        <CalendarOff aria-hidden className="size-4" />
        Quem está fora hoje
        <Link
          href="/painel/full-days"
          className="text-accent-strong ml-auto text-xs font-semibold tracking-normal normal-case hover:underline"
        >
          ver a matriz
        </Link>
      </h2>

      <ul className="mt-3 flex flex-col gap-2">
        {pessoas.map((pessoa) => {
          const estado = pessoa.estado as PresencaStatus;
          return (
            <li key={`${pessoa.nome}-${pessoa.estado}`} className="flex items-center gap-2">
              <UserAvatar name={pessoa.nome} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{pessoa.nome}</span>
              <span className="text-text-muted flex shrink-0 items-center gap-1 text-xs">
                <span
                  aria-hidden
                  className={cn("size-2 rounded-full", CORES_DE_PRESENCA[estado])}
                />
                {ROTULOS_DE_PRESENCA[estado]}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
