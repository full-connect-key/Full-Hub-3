"use client";

import { BookOpen, ClipboardList } from "lucide-react";

import { BarraDeContexto } from "@/components/shared/barra-de-contexto";

export function BarraDaAcademy({
  atual,
  gestor,
}: {
  atual: "acervo" | "gestao";
  gestor: boolean;
}) {
  return (
    <BarraDeContexto
      rotuloAcessivel="Seções do Acervo"
      titulo="Acervo"
      atual={atual}
      secoes={
        gestor
          ? [
              { chave: "acervo" as const, rotulo: "Biblioteca", Icone: BookOpen },
              { chave: "gestao" as const, rotulo: "Acompanhamento", Icone: ClipboardList },
            ]
          : [{ chave: "acervo" as const, rotulo: "Biblioteca", Icone: BookOpen }]
      }
      limparAoSair={(destino) =>
        destino === "gestao" ? ["q", "filtro", "formato", "categoria"] : []
      }
    />
  );
}
