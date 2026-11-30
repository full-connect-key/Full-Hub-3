"use client";

import { OpcaoDePessoa } from "@/components/shared/opcao-de-pessoa";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { PenLine } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { chamarEMostrar } from "@/lib/acoes/cliente";

import { definirRedatorDaConta } from "../acoes";

const SEM_REDATOR = "__sem_redator__";

/**
 * O REDATOR DA CONTA (0172). Quando o cliente pede ajuste de CONTEÚDO, a etapa
 * de ajuste nasce no nome desta pessoa. Trocar aqui vale para os próximos
 * pedidos; o ajuste que já nasceu se redistribui na própria etapa.
 */
export function RedatorDaConta({
  clienteId,
  redatorId,
  equipe,
  podeEditar,
}: {
  clienteId: string;
  redatorId: string | null;
  equipe: { id: string; nome: string; avatar_url?: string | null }[];
  podeEditar: boolean;
}) {
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();

  return (
    <section
      className="bg-surface-card rounded-card shadow-cartao flex flex-wrap items-center gap-4 border p-5"
      data-tour="cliente-redator"
    >
      <span className="bg-action-soft text-action flex size-10 shrink-0 items-center justify-center rounded-full">
        <PenLine aria-hidden className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-bold">Redator da conta</h2>
        <p className="text-text-muted text-sm">
          Quando o cliente pede ajuste de conteúdo, o ajuste volta para esta
          pessoa. Sem ninguém aqui, ele volta para quem entregou.
        </p>
      </div>
      {podeEditar ? (
        <Select
          value={redatorId ?? SEM_REDATOR}
          disabled={ocupado}
          onValueChange={(valor) =>
            iniciar(async () => {
              const r = await chamarEMostrar(() =>
                definirRedatorDaConta(
                  clienteId,
                  valor === SEM_REDATOR ? null : valor,
                ),
              );
              if (r.ok) router.refresh();
            })
          }
        >
          <SelectTrigger aria-label="Redator da conta" className="bg-card w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SEM_REDATOR}>Ninguém definido</SelectItem>
            {equipe.map((pessoa) => (
              <SelectItem key={pessoa.id} value={pessoa.id}>
                <OpcaoDePessoa pessoa={pessoa} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <p className="text-sm font-medium">
          {equipe.find((p) => p.id === redatorId)?.nome ?? "Ninguém definido"}
        </p>
      )}
    </section>
  );
}
