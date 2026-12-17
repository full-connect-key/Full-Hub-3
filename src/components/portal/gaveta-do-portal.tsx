"use client";

import { useState } from "react";
import { Menu } from "lucide-react";

import {
  CartaoDeQuemEntrou,
  ListaDaBarraDoPortal,
} from "@/components/portal/barra-lateral-do-portal";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function GavetaDoPortal({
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
  const [aberto, setAberto] = useState(false);

  return (
    <Sheet open={aberto} onOpenChange={setAberto}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Abrir as seções do portal"
        >
          <Menu aria-hidden className="size-5" />
        </Button>
      </SheetTrigger>

      <SheetContent
        side="left"
        className="bg-surface-sidebar flex w-72 flex-col justify-between border-none px-3 py-5"
      >
        <div>
          <SheetHeader className="px-3 pt-0 pb-6">
            <SheetTitle className="text-left">
              <Logo tamanho="sm" assinatura="nenhuma" />
            </SheetTitle>
            <SheetDescription className="sr-only">
              As seções do seu portal
            </SheetDescription>
          </SheetHeader>

          <ListaDaBarraDoPortal
            base={base}
            aprovacoesPendentes={aprovacoesPendentes}
            aoNavegar={() => setAberto(false)}
          />
        </div>

        <CartaoDeQuemEntrou
          nome={nome}
          nomeDaEmpresa={nomeDaEmpresa}
          avatarUrl={avatarUrl}
        />
      </SheetContent>
    </Sheet>
  );
}
