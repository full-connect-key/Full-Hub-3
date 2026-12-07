"use client";

import { PanelLeftClose } from "lucide-react";

import { ListaDoMenu } from "@/components/painel/lista-do-menu";
import { CartaoDaPessoa } from "@/components/painel/cartao-da-pessoa";
import { IconeDoFullHub, Logo } from "@/components/shared/logo";
import type { UserRole } from "@/lib/supabase/database.types";

export function MenuLateral({
  role,
  ehAtendimento,
  ehFinanceiro = false,
  nome,
  cargo,
  avatarUrl,
}: {
  role: UserRole;
  /** Repassado a `ListaDoMenu`: o item de Solicitações é do Atendimento. */
  ehAtendimento: boolean;
  ehFinanceiro?: boolean;
  nome: string;
  cargo: string | null;
  avatarUrl: string | null;
}) {
  function alternar() {
    const raiz = document.documentElement;
    const proximo =
      raiz.dataset.menu === "recolhido" ? "expandido" : "recolhido";
    raiz.dataset.menu = proximo;
    try {
      localStorage.setItem("full-hub:menu", proximo);
    } catch {
      // Navegador sem armazenamento (aba anônima, cookies bloqueados): o menu
      // funciona igual, só não lembra da escolha na próxima visita.
    }
  }

  return (
    <aside className="bg-surface-sidebar border-border recolhido:lg:w-[4.5rem] border-r hidden w-64 shrink-0 transition-[width] duration-200 lg:block">
      <div className="sticky top-0 flex h-dvh flex-col gap-6 py-4">
        <div className="recolhido:lg:justify-center flex items-center px-4">
          <IconeDoFullHub className="recolhido:lg:block hidden size-8" />
          <Logo tamanho="sm" className="recolhido:lg:hidden" />
        </div>

        <div className="flex-1 overflow-y-auto px-3">
          <ListaDoMenu
            role={role}
            ehAtendimento={ehAtendimento}
            ehFinanceiro={ehFinanceiro}
          />
        </div>

        <div className="space-y-2 px-3">
          <CartaoDaPessoa
            nome={nome}
            cargo={cargo}
            role={role}
            avatarUrl={avatarUrl}
          />

          <button
            type="button"
            onClick={alternar}
            className="text-text-muted hover:bg-surface-sidebar-2 hover:text-text-primary focus-visible:ring-accent-strong/60 recolhido:lg:justify-center flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
          >
            <PanelLeftClose
              aria-hidden
              className="recolhido:rotate-180 size-4 shrink-0 transition-transform"
            />
            <span className="recolhido:lg:hidden">Recolher menu</span>
            <span className="sr-only">Recolher ou expandir o menu</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
