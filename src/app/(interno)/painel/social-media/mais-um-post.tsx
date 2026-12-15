"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { chamarAcao } from "@/lib/acoes/cliente";

import { adicionarPostAoMes } from "./acoes";

/** Acrescenta um post à demanda do mês aberto. */
export function MaisUmPost({ taskId }: { taskId: string }) {
  const router = useRouter();
  const [emAcao, iniciar] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={emAcao}
      title="Mais um post do planejamento do mês: entra na mesma pauta, aval e envio dos outros."
      onClick={() =>
        iniciar(async () => {
          const r = await chamarAcao(() => adicionarPostAoMes(taskId));
          if (r.ok) {
            toast.success(r.mensagem);
            router.refresh();
          } else toast.error(r.error);
        })
      }
    >
      <Plus aria-hidden />
      Adicionar post ao mês
    </Button>
  );
}
