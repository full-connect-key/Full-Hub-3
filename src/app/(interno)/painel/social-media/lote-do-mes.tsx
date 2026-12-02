"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { chamarAcao } from "@/lib/acoes/cliente";
import type { PortaoDoMes } from "@/lib/dados/social-media";

import { pedirAvalDoMes } from "./acoes";
import { EnvioDoMes } from "./envio-do-mes";

/**
 * O MÊS INTEIRO DE UMA VEZ (pedido do usuário): pedir o aval interno de todos
 * os posts e enviar tudo ao cliente, sem abrir post por post. O envio segue o
 * fluxo do mês — num fluxo com a pauta aprovada antes (ex.: Mundo Verde), o
 * primeiro envio é a pauta e o seguinte, legenda e layout.
 */
export function LoteDoMes({
  taskId,
  portao,
}: {
  taskId: string;
  portao: PortaoDoMes | null;
}) {
  const router = useRouter();
  const [emAcao, iniciar] = useTransition();
  const [enviando, setEnviando] = useState(false);

  return (
    <div className="border-border bg-card space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={emAcao}
          onClick={() =>
            iniciar(async () => {
              const r = await chamarAcao(() => pedirAvalDoMes(taskId));
              if (r.ok) {
                toast.success(r.mensagem);
                router.refresh();
              }
            })
          }
        >
          <ShieldCheck aria-hidden className="size-4" />
          Pedir aval interno de todos
        </Button>
        {portao?.etapa ? (
          <Button size="sm" onClick={() => setEnviando((v) => !v)}>
            <Send aria-hidden className="size-4" />
            Enviar tudo ao cliente · {portao.etapa.titulo}
          </Button>
        ) : (
          <span className="text-text-secondary text-sm">
            Nada esperando envio ao cliente neste mês.
          </span>
        )}
      </div>
      {enviando && portao?.etapa ? (
        <EnvioDoMes taskId={taskId} portao={portao} />
      ) : null}
    </div>
  );
}
