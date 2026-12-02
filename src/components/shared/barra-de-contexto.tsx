"use client";

import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { usePathname, useSearchParams } from "next/navigation";
import type { LucideIcon } from "lucide-react";

import { ANCORAS, ancora, type Ancora } from "@/lib/tour/ancoras";
import { cn } from "@/lib/utils";

export type SecaoDoModulo<C extends string = string> = {
  chave: C;
  rotulo: string;
  Icone: LucideIcon;
  contagem?: number;
  /** O que o selo diz para quem usa leitor de tela. */
  rotuloDaContagem?: string;
  ancora?: Ancora;
};

export function BarraDeContexto<C extends string>({
  rotuloAcessivel,
  titulo,
  parametro = "aba",
  atual,
  secoes,
  limparAoSair,
  acoes,
}: {
  /** "Seções de Gestão de Tasks" — o que o leitor de tela anuncia. */
  rotuloAcessivel: string;
  /** O `<h1>` do MÓDULO, visível, acima do seletor de seções. */
  titulo?: string;
  /** A chave na URL. Quase sempre `aba`; Minhas Tasks usa `visao`. */
  parametro?: string;
  atual: C;
  secoes: SecaoDoModulo<C>[];
  /** Parâmetros que não fazem sentido na seção de destino. */
  limparAoSair?: (destino: C) => string[];
  /** O que fica à direita da barra — "Nova task", "Modelo do termo". */
  acoes?: React.ReactNode;
}) {
  const caminho = usePathname();
  const parametros = useSearchParams();

  const temBarra = secoes.length > 1 || Boolean(acoes);
  if (!temBarra && !titulo) return null;

  function href(destino: C) {
    const busca = new URLSearchParams(parametros.toString());
    busca.set(parametro, destino);
    for (const chave of limparAoSair?.(destino) ?? []) busca.delete(chave);
    return `${caminho}?${busca.toString()}`;
  }

  return (
    <>
      {titulo ? <PageHeader title={titulo} className="mb-4" /> : null}

      {temBarra ? (
        <div className="bg-surface-page sticky top-16 z-20 flex flex-wrap items-center gap-3 py-2">
          {secoes.length > 1 ? (
            <nav
              aria-label={rotuloAcessivel}
              className="min-w-0 overflow-x-auto"
              {...ancora(ANCORAS.secoesDoModulo)}
            >
              <ul className="bg-muted inline-flex min-w-max gap-1 rounded-xl p-1">
                {secoes.map(
                  ({ chave, rotulo, Icone, contagem, rotuloDaContagem, ancora }) => {
                    const ativo = chave === atual;
                    return (
                      <li key={chave}>
                        <Link
                          href={href(chave)}
                          aria-current={ativo ? "page" : undefined}
                          data-tour={ancora}
                          className={cn(
                            "flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm whitespace-nowrap transition-colors",
                            ativo
                              ? "bg-surface-card text-text-primary font-medium shadow-sm"
                              : "text-text-secondary hover:text-text-primary",
                          )}
                        >
                          <Icone aria-hidden className="size-4" />
                          {rotulo}
                          {contagem && contagem > 0 ? (
                            <span
                              className="bg-warning-soft text-warning rounded-full px-1.5 py-0.5 text-xs font-medium tabular-nums"
                              aria-label={rotuloDaContagem}
                            >
                              {contagem}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    );
                  },
                )}
              </ul>
            </nav>
          ) : null}

          {acoes ? (
            <div
              className="ml-auto flex items-center gap-2"
              {...ancora(ANCORAS.acoesDoModulo)}
            >
              {acoes}
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
