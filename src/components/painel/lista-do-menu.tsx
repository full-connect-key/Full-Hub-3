"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  SECTION_LABELS,
  SECTION_PILLS,
  getMenuForRole,
  type MenuItem,
} from "@/lib/auth/permissions";
import { ANCORA_DO_MENU, ANCORAS, ancora } from "@/lib/tour/ancoras";
import type { UserRole } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

/** /painel só fica ativo na própria Início; os demais valem para suas sub-rotas. */
function estaAtivo(pathname: string, item: MenuItem): boolean {
  if (item.href === "/painel") return pathname === "/painel";
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function ListaDoMenu({
  role,
  ehAtendimento,
  ehFinanceiro = false,
  aoNavegar,
}: {
  role: UserRole;
  ehAtendimento: boolean;
  ehFinanceiro?: boolean;
  /** Usado na gaveta do celular, para fechar ao escolher um item. */
  aoNavegar?: () => void;
}) {
  const pathname = usePathname();
  const secoes = getMenuForRole(role, { ehAtendimento, ehFinanceiro });

  return (
    <nav
      className="flex flex-col gap-6"
      aria-label="Módulos do painel"
      {...ancora(ANCORAS.menu)}
    >
      {secoes.map(({ section, items }) => {
        const pill = SECTION_PILLS[section];
        return (
          <div key={section} className="flex flex-col gap-0.5">
            <div className="recolhido:lg:hidden flex items-center gap-2 px-3 pb-1">
              {/* Fundo escuro nos dois temas: o token é o `on-dark`. */}
              <p className="text-text-muted text-[11px] font-semibold tracking-wider uppercase">
                {SECTION_LABELS[section]}
              </p>
              {pill ? (
                <span className="bg-accent text-accent-foreground rounded px-1.5 py-px text-[10px] font-semibold tracking-wide uppercase">
                  {pill}
                </span>
              ) : null}
            </div>

            {items.map((item) => {
              const ativo = estaAtivo(pathname, item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={aoNavegar}
                  title={item.label}
                  // A CHAVE É A ROTA e nunca o rótulo: rótulo é texto de tela
                  // e muda, e texto de tela não vira seletor. Item sem entrada
                  // em `ANCORA_DO_MENU` simplesmente não ganha atributo — e é
                  // a maioria deles.
                  data-tour={ANCORA_DO_MENU[item.href]}
                  aria-current={ativo ? "page" : undefined}
                  className={cn(
                    "relative flex items-center gap-3 rounded-md py-2 pr-3 pl-3 text-sm transition-colors",
                    "recolhido:lg:justify-center recolhido:lg:px-0",
                    "focus-visible:ring-accent-strong/60 focus-visible:ring-2 focus-visible:outline-none",
                    ativo
                      ? "bg-sidebar-ativo-fundo text-sidebar-ativo-texto font-semibold"
                      : "text-text-secondary hover:bg-surface-sidebar-2 hover:text-text-primary",
                  )}
                >
                  {ativo ? (
                    <span
                      aria-hidden
                      className="bg-sidebar-ativo-texto absolute top-1 bottom-1 left-0 w-[3px] rounded-r"
                    />
                  ) : null}
                  <item.icon aria-hidden className="size-4 shrink-0" />
                  <span className="recolhido:lg:hidden leading-tight text-balance">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
