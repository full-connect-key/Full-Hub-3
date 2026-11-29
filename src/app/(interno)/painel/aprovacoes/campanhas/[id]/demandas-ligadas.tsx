"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Link2, Unlink } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { chamarEMostrar } from "@/lib/acoes/cliente";
import type { DemandaLigada } from "@/lib/dados/campanhas";

import { atualizarTask } from "../../../gestao-tasks/acoes";

/**
 * AS DEMANDAS LIGADAS À CAMPANHA (0166). Pedido do usuário: *"um botão
 * permitindo linkar a task na campanha, e ela já vai automaticamente"*.
 *
 * Ligar é gravar `tasks.campanha_id`; a demanda continua sendo o que era, com
 * as etapas dela — só passa a aparecer aqui e na campanha do portal.
 */
export function DemandasLigadas({
  campanhaId,
  ligadas,
  disponiveis,
  podeEditar,
}: {
  campanhaId: string;
  ligadas: DemandaLigada[];
  disponiveis: { id: string; titulo: string }[];
  podeEditar: boolean;
}) {
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();
  const [escolhida, setEscolhida] = useState("");

  function gravar(taskId: string, destino: string | null) {
    iniciar(async () => {
      const r = await chamarEMostrar(() =>
        atualizarTask(taskId, { campanha_id: destino }),
      );
      if (r.ok) {
        setEscolhida("");
        router.refresh();
      }
    });
  }

  if (ligadas.length === 0 && (!podeEditar || disponiveis.length === 0)) {
    return null;
  }

  return (
    <section className="bg-surface-card rounded-card shadow-cartao space-y-4 border p-5">
      <div>
        <h2 className="text-base font-bold">Demandas ligadas a esta campanha</h2>
        <p className="text-text-muted text-sm">
          Trabalhos abertos fora da campanha que fazem parte dela.
        </p>
      </div>

      {ligadas.length > 0 ? (
        <ul className="divide-y">
          {ligadas.map((demanda) => (
            <li key={demanda.id} className="flex items-center gap-3 py-2">
              <Link
                href={`/painel/gestao-tasks/${demanda.id}`}
                className="text-accent-strong min-w-0 flex-1 truncate font-medium hover:underline"
              >
                {demanda.titulo}
              </Link>
              {podeEditar ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={ocupado}
                  onClick={() => gravar(demanda.id, null)}
                >
                  <Unlink aria-hidden className="size-4" />
                  Tirar da campanha
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {podeEditar && disponiveis.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={escolhida} onValueChange={setEscolhida}>
            <SelectTrigger
              aria-label="Demanda para ligar à campanha"
              className="bg-card w-full sm:w-96"
            >
              <SelectValue placeholder="Escolha uma demanda desta conta" />
            </SelectTrigger>
            <SelectContent>
              {disponiveis.map((demanda) => (
                <SelectItem key={demanda.id} value={demanda.id}>
                  {demanda.titulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            disabled={ocupado || !escolhida}
            onClick={() => gravar(escolhida, campanhaId)}
          >
            <Link2 aria-hidden className="size-4" />
            Ligar à campanha
          </Button>
        </div>
      ) : null}
    </section>
  );
}
