"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FolderOpen, LayoutGrid } from "lucide-react";

import {
  ROTULO_DA_SECAO,
  SECOES_DA_BIBLIOTECA,
  type SecaoDaBiblioteca,
} from "@/lib/dominio/biblioteca-de-marca";
import { cn } from "@/lib/utils";

const ICONE_DA_SECAO = {
  materiais: LayoutGrid,
  marca: FolderOpen,
} as const satisfies Record<SecaoDaBiblioteca, unknown>;

export function SecoesDaBiblioteca({ atual }: { atual: SecaoDaBiblioteca }) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();

  function ir(secao: SecaoDaBiblioteca) {
    const novos = new URLSearchParams();
    // A EMPRESA SOBREVIVE e o resto não: ela diz de QUEM é a biblioteca, e as
    // duas seções respondem pela mesma conta. Perdê-la na troca devolveria
    // quem responde por duas contas para a escolha de empresa.
    const empresa = params.get("empresa");
    if (empresa) novos.set("empresa", empresa);
    if (secao !== "materiais") novos.set("secao", secao);

    const consulta = novos.toString();
    router.replace(consulta ? `${caminho}?${consulta}` : caminho, {
      scroll: false,
    });
  }

  return (
    <nav aria-label="Seções da biblioteca">
      <ul className="flex flex-wrap gap-2">
        {SECOES_DA_BIBLIOTECA.map((secao) => {
          const Icone = ICONE_DA_SECAO[secao];
          const ativo = secao === atual;
          return (
            <li key={secao}>
              <button
                type="button"
                onClick={() => ir(secao)}
                aria-current={ativo ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-9 items-center gap-2 rounded-full border border-input bg-card px-3.5 text-sm transition-colors",
                  ativo
                    ? "border-accent-strong bg-accent text-accent-foreground font-medium"
                    : "hover:bg-accent",
                )}
              >
                <Icone aria-hidden className="size-4" />
                {ROTULO_DA_SECAO[secao]}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
