"use client";

import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * BAIXAR O RELATÓRIO EM PDF — pedido do usuário.
 *
 * Abre a impressão do navegador, onde "Salvar como PDF" é o destino. O que
 * sai no papel é só o relatório: as regras de `@media print` em `globals.css`
 * escondem o resto da tela e mantêm as cores dos ladrilhos.
 */
export function BaixarEmPdf() {
  return (
    <Button
      type="button"
      variant="outline"
      className="print:hidden"
      onClick={() => window.print()}
    >
      <Download aria-hidden className="size-4" />
      Baixar em PDF
    </Button>
  );
}
