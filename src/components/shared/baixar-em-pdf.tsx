"use client";

import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";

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
