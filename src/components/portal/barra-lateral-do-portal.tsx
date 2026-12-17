"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { UserAvatar } from "@/components/shared/user-avatar";
import { Logo } from "@/components/shared/logo";
import { navegacaoComBase } from "@/lib/navegacao-do-portal";
import { cn } from "@/lib/utils";

export function ListaDaBarraDoPortal({
  base = "/portal",
  aprovacoesPendentes = 0,
  aoNavegar,
}: {
  base?: string;
  aprovacoesPendentes?: number;
  /** Fecha a gaveta no celular. No desktop não existe o que fechar. */
  aoNavegar?: () => void;
}) {
  const pathname = usePathname();
  const itens = navegacaoComBase(base).filter((item) => !item.foraDaBarra);

  return (
    <nav aria-label="Seções do portal">
      <p className="text-text-muted px-3 pb-2 text-[11px] font-semibold tracking-wider uppercase">
        Portal do cliente
      </p>

      <ul className="flex flex-col gap-0.5">
        {itens.map((item) => {
          // O Início casa por igualdade e os outros por prefixo: com
          // `startsWith`, `/portal` casaria com toda rota do portal e ele
          // ficaria aceso em todas as telas.
          const ativo =
            item.href === base
              ? pathname === base
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

          const selo =
            item.href === `${base}/aprovacoes` && aprovacoesPendentes > 0
              ? aprovacoesPendentes
              : null;

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={aoNavegar}
                aria-current={ativo ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-3 rounded-md py-2 pr-3 pl-3 text-sm transition-colors",
                  ativo
                    ? "bg-sidebar-ativo-fundo text-sidebar-ativo-texto font-semibold"
                    : "text-text-secondary hover:bg-neutral-soft hover:text-foreground",
                )}
              >
                {ativo ? (
                  <span
                    aria-hidden
                    className="bg-sidebar-ativo-texto absolute top-1 bottom-1 left-0 w-[3px] rounded-r"
                  />
                ) : null}
                <item.icon aria-hidden className="size-[18px] shrink-0" />
                <span className="leading-tight">{item.label}</span>

                {selo ? (
                  <span className="bg-danger-soft text-danger ml-auto min-w-5 rounded-full px-1.5 py-px text-center text-[11px] font-bold tabular-nums">
                    {selo}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function CartaoDeQuemEntrou({
  nome,
  nomeDaEmpresa,
  avatarUrl = null,
}: {
  nome: string;
  nomeDaEmpresa: string | null;
  avatarUrl?: string | null;
}) {
  return (
    <div className="border-border flex items-center gap-2.5 border-t px-3 pt-3">
      <UserAvatar name={nome} src={avatarUrl} size="sm" tooltip={false} />
      <div className="min-w-0">
        <p className="text-foreground truncate text-sm font-semibold">{nome}</p>
        {nomeDaEmpresa ? (
          <p className="text-text-muted truncate text-xs">{nomeDaEmpresa}</p>
        ) : null}
      </div>
    </div>
  );
}

/** A barra fixa de 244px. Abaixo de `lg` ela não é desenhada — lá é a gaveta. */
export function BarraLateralDoPortal({
  base = "/portal",
  nome,
  nomeDaEmpresa,
  avatarUrl = null,
  aprovacoesPendentes = 0,
}: {
  base?: string;
  nome: string;
  nomeDaEmpresa: string | null;
  avatarUrl?: string | null;
  aprovacoesPendentes?: number;
}) {
  return (
    <aside className="bg-surface-sidebar border-border hidden w-[244px] shrink-0 flex-col justify-between border-r px-3 py-5 lg:flex">
      <div>
        <div className="mb-6 px-3">
          <Logo tamanho="sm" assinatura="nenhuma" />
        </div>
        <ListaDaBarraDoPortal
          base={base}
          aprovacoesPendentes={aprovacoesPendentes}
        />
      </div>
      <CartaoDeQuemEntrou
        nome={nome}
        nomeDaEmpresa={nomeDaEmpresa}
        avatarUrl={avatarUrl}
      />
    </aside>
  );
}
