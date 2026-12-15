"use client";

import { ClipboardPen, ListChecks, Users } from "lucide-react";

import { BarraDeContexto } from "@/components/shared/barra-de-contexto";

import type { Secao } from "./vocabulario";

export function AbasDeMinhasTasks({ ativa }: { ativa: Secao }) {
  return (
    <BarraDeContexto<Secao>
      rotuloAcessivel="Seções de Minhas Tasks"
      atual={ativa}
      secoes={[
        { chave: "minhas", rotulo: "O meu dia", Icone: ListChecks },
        { chave: "equipe", rotulo: "Da equipe", Icone: Users },
        { chave: "tarefas", rotulo: "Tarefas", Icone: ClipboardPen },
      ]}
      limparAoSair={(destino) =>
        destino === "minhas" ? ["pessoa"] : ["visao", "foco"]
      }
    />
  );
}
