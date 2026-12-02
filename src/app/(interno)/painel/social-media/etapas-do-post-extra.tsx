"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { SeletorDeStatusDaSubtarefa } from "@/components/shared/seletor-de-status";
import { chamarAcao } from "@/lib/acoes/cliente";
import type { EtapaDoPostExtra } from "@/lib/dados/social-media";

import { moverSubtarefa } from "../gestao-tasks/acoes-de-itens";

/**
 * A CORRENTE DO POST EXTRA (0212, pedido do usuário): o post avulso mostra as
 * etapas dele como o post do mês mostra as do mês — quem faz, até quando e em
 * que pé está —, e o status de cada uma muda aqui mesmo.
 */
export function EtapasDoPostExtra({ etapas }: { etapas: EtapaDoPostExtra[] }) {
  const router = useRouter();
  const feitas = etapas.filter((e) => e.status === "concluida").length;

  return (
    <section className="space-y-2" aria-labelledby="etapas-extra-titulo">
      <div className="flex items-baseline justify-between gap-2">
        <h3
          id="etapas-extra-titulo"
          className="text-text-secondary text-[11px] font-bold tracking-wider uppercase"
        >
          Corrente deste post
        </h3>
        <span className="text-text-muted text-xs tabular-nums">
          {feitas} de {etapas.length}
        </span>
      </div>
      <ol className="space-y-2">
        {etapas.map((etapa) => (
          <li
            key={etapa.id}
            className="bg-card flex items-center gap-3 rounded-lg border px-3 py-2"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{etapa.titulo}</span>
              <span className="text-text-muted block text-xs">
                {etapa.responsavel ?? "Sem pessoa"}
                {etapa.prazo
                  ? ` · até ${etapa.prazo.slice(8, 10)}/${etapa.prazo.slice(5, 7)}`
                  : ""}
              </span>
            </span>
            <SeletorDeStatusDaSubtarefa
              status={etapa.status}
              podeEditar
              compacto
              aoMudar={async (destino) => {
                const r = await chamarAcao(() =>
                  moverSubtarefa(etapa.id, etapa.taskId, destino),
                );
                if (r.ok) {
                  toast.success(r.mensagem);
                  router.refresh();
                }
              }}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
