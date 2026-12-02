"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Hand, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { chamarAcao } from "@/lib/acoes/cliente";
import { cn } from "@/lib/utils";

import { voltarACalcularStatus } from "./acoes";

export function MarcaDeStatusManual({
  taskId,
  className,
}: {
  taskId: string;
  className?: string;
}) {
  const router = useRouter();
  const [salvando, iniciar] = useTransition();

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          disabled={salvando}
          aria-label="Status marcado à mão. Clique para o Full Hub voltar a calculá-lo pelas etapas."
          // O CLIQUE NÃO SOBE, e é obrigatório nos dois chamadores: no board o
          // card inteiro abre a demanda e carrega os `listeners` do dnd-kit, e
          // na Lista a linha é um `<Link>`. Sem isto, devolver o volante abriria
          // a tela da demanda por cima — ou começaria um arrasto.
          onPointerDown={(evento) => evento.stopPropagation()}
          onClick={(evento) => {
            evento.preventDefault();
            evento.stopPropagation();
            iniciar(async () => {
              const resultado = await chamarAcao(() =>
                voltarACalcularStatus(taskId),
              );
              if (!resultado.ok) toast.error(resultado.error);
              else {
                toast.success(resultado.mensagem);
                router.refresh();
              }
            });
          }}
          className={cn(
            "text-text-muted hover:text-text-primary inline-flex shrink-0 items-center gap-1 rounded text-[11px] transition-colors",
            className,
          )}
        >
          {salvando ? (
            <Loader2 className="size-3 animate-spin" aria-hidden />
          ) : (
            <Hand className="size-3" aria-hidden />
          )}
          à mão
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        Este status foi marcado à mão, então o Full Hub parou de calculá-lo pelo
        andamento das etapas. Clique para ele voltar a acompanhar as etapas.
      </TooltipContent>
    </Tooltip>
  );
}
