"use client";

import { useState } from "react";
import Link from "next/link";
import { Repeat } from "lucide-react";

import { Badge } from "@/components/ui/badge";

import type { TaskCompleta } from "@/lib/dados/tasks";

import { BarraDoRascunho, EstadoDoSalvamentoNaTela, type EstadoDoSalvamento } from "./barra-do-rascunho";
import { TituloDaTask } from "./principal";

export function CabecalhoDaTask({
  task,
  podeEditar,
  temEtapas,
  contaTemVertente,
}: {
  task: TaskCompleta;
  podeEditar: boolean;
  temEtapas: boolean;
  contaTemVertente: boolean;
}) {
  const [estado, setEstado] = useState<EstadoDoSalvamento>("parado");
  const ehRascunho = task.publicada_em === null;

  return (
    <div className="space-y-3">
      {ehRascunho ? (
        <BarraDoRascunho
          taskId={task.id}
          temEtapas={temEtapas}
          faltaVertente={contaTemVertente && task.vertente_id === null}
          estado={estado}
        />
      ) : null}

      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <TituloDaTask task={task} podeEditar={podeEditar} aoSalvar={setEstado} />
        </div>
        {task.recurrence_id ? (
          <Badge variant="outline" className="shrink-0" asChild>
            <Link
              href={`/painel/gestao-tasks?aba=recorrencias&regra=${task.recurrence_id}`}
              title="Esta demanda nasceu de uma regra. Abrir a regra."
            >
              <Repeat aria-hidden className="size-3" />
              Recorrente
            </Link>
          </Badge>
        ) : null}
        {ehRascunho ? null : <EstadoDoSalvamentoNaTela estado={estado} />}
      </div>
    </div>
  );
}
