"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ChevronDown, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export function GrupoDobravel({
  chave,
  titulo,
  contagem,
  caixa,
  icone: Icone,
  parametro = "fechados",
  extra,
  children,
}: {
  /** Identifica o grupo na URL. É o valor do status, não o rótulo. */
  chave: string;
  titulo: string;
  contagem: number;
  caixa?: string;
  icone?: LucideIcon;
  /** O nome do parâmetro, para duas listas na mesma tela não se misturarem. */
  parametro?: string;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const parametros = useSearchParams();

  // A VÍRGULA SEPARA, ENTÃO A CHAVE É ESCAPADA. Aqui ela é o valor de um
  // status na maioria dos casos, mas na Gestão de Tasks dá para agrupar por
  // cliente — e "Mundo Verde, Matriz" partiria a lista em dois grupos que
  // não existem.
  const fechados = (parametros.get(parametro) ?? "")
    .split(",")
    .filter(Boolean)
    .map(decodeURIComponent);
  const fechado = fechados.includes(chave);
  const idDoConteudo = `grupo-${parametro}-${chave}`;

  function alternar() {
    const proximos = new URLSearchParams(parametros.toString());
    const lista = fechado
      ? fechados.filter((c) => c !== chave)
      : [...fechados, chave];
    if (lista.length === 0) proximos.delete(parametro);
    else proximos.set(parametro, lista.map(encodeURIComponent).join(","));
    // `scroll: false` porque dobrar um grupo no meio da página e ser jogado
    // para o topo é perder o lugar onde a pessoa estava lendo.
    router.replace(`${pathname}?${proximos.toString()}`, { scroll: false });
  }

  return (
    <section className="space-y-2">
      <h2>
        <button
          type="button"
          onClick={alternar}
          aria-expanded={!fechado}
          aria-controls={idDoConteudo}
          className={cn(
            // `group` É O CONTRATO da pílula cheia: o hover dela é
            // `group-hover:`, porque o alvo do clique é o botão inteiro — a
            // seta e a contagem incluídas — e um `hover:` na pílula só
            // acenderia com o ponteiro exatamente em cima dela.
            "group flex items-center gap-2 text-left",
            caixa
              ? "w-fit"
              : "text-text-primary hover:text-accent-strong w-full text-sm font-semibold transition-colors",
          )}
        >
          <ChevronDown
            aria-hidden
            className={cn(
              "text-text-muted size-4 shrink-0 transition-transform",
              fechado && "-rotate-90",
            )}
          />
          {caixa ? (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold tracking-wide uppercase transition-colors",
                caixa,
              )}
            >
              {Icone ? (
                <Icone aria-hidden className="size-3.5 shrink-0" />
              ) : null}
              {titulo}
            </span>
          ) : (
            titulo
          )}
          <span className="text-text-muted font-normal tabular-nums">
            {contagem}
          </span>
          {extra}
        </button>
      </h2>

      {/* O conteúdo SAI DA ÁRVORE quando fechado, em vez de ficar escondido
          por CSS: um `hidden` deixaria os botões de ação de cada etapa
          alcançáveis pelo Tab dentro de um grupo que a pessoa fechou. */}
      {fechado ? null : <div id={idDoConteudo}>{children}</div>}
    </section>
  );
}
