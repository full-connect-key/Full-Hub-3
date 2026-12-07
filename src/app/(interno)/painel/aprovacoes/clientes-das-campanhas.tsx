import Link from "next/link";

import { cn } from "@/lib/utils";

export function ClientesDasCampanhas({
  clientes,
  total,
  escolhido,
}: {
  clientes: { id: string; nome: string; quantas: number }[];
  /** O total da agência, para a linha "Todas". */
  total: number;
  escolhido: string | null;
}) {
  const classe = (ativo: boolean) =>
    cn(
      "flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm whitespace-nowrap transition-colors lg:whitespace-normal",
      ativo
        ? "bg-action-soft text-action-text font-semibold"
        : "text-text-secondary hover:bg-muted",
    );

  return (
    <nav
      aria-label="Campanhas por cliente"
      className="-mx-1 overflow-x-auto px-1 lg:mx-0 lg:px-0"
    >
      <ul className="flex min-w-max gap-1 lg:block lg:min-w-0 lg:space-y-0.5">
        <li>
          <Link
            href="/painel/aprovacoes"
            className={classe(escolhido === null)}
          >
            <span>Todas</span>
            <span className="text-text-muted tabular-nums">{total}</span>
          </Link>
        </li>

        {clientes.map((c) => (
          <li key={c.id}>
            <Link
              href={`/painel/aprovacoes?cliente=${c.id}`}
              className={classe(escolhido === c.id)}
              aria-current={escolhido === c.id ? "page" : undefined}
            >
              <span className="truncate">{c.nome}</span>
              <span className="text-text-muted tabular-nums">{c.quantas}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
