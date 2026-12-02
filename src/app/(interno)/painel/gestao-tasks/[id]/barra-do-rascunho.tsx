"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Rocket, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { chamarAcao } from "@/lib/acoes/cliente";

import { publicarTask } from "../acoes";

export type EstadoDoSalvamento = "parado" | "salvando" | "salvo" | { erro: string };

export function BarraDoRascunho({
  taskId,
  temEtapas,
  faltaVertente,
  estado,
}: {
  taskId: string;
  temEtapas: boolean;
  faltaVertente: boolean;
  estado: EstadoDoSalvamento;
}) {
  const router = useRouter();
  const [publicando, iniciar] = useTransition();

  function publicar() {
    iniciar(async () => {
      const resultado = await chamarAcao(() => publicarTask(taskId));
      if (!resultado.ok) toast.error(resultado.error);
      else {
        toast.success(resultado.mensagem);
        router.refresh();
      }
    });
  }

  // A ORDEM É A DO ESTRAGO: etapa primeiro, porque sem ela ninguém é
  // responsável por nada; a vertente é classificação, e dá para acertar
  // depois sem o trabalho ficar parado.
  const avisos = [
    temEtapas
      ? null
      : {
          titulo: "Esta task não tem subtarefas",
          consequencia: "Ninguém vai ser responsável por nada.",
        },
    faltaVertente
      ? {
          titulo: "Esta task não tem vertente",
          consequencia: "Ela não vai aparecer nos recortes por vertente desta conta.",
        }
      : null,
  ].filter((a): a is { titulo: string; consequencia: string } => a !== null);

  return (
    <div className="bg-warning-soft flex flex-wrap items-center gap-3 rounded-card border px-4 py-3">
      <Badge variant="outline" className="shrink-0 uppercase">
        Rascunho
      </Badge>

      <p className="text-text-secondary min-w-0 flex-1 text-sm">
        Só você enxerga esta demanda. Ninguém é avisado enquanto ela for um rascunho.
      </p>

      <EstadoDoSalvamentoNaTela estado={estado} />

      {avisos.length === 0 ? (
        <Button onClick={publicar} disabled={publicando} className="shrink-0">
          {publicando ? <Loader2 className="animate-spin" /> : <Rocket aria-hidden />}
          Criar task
        </Button>
      ) : (
        <ConfirmDialog
          trigger={
            <Button disabled={publicando} className="shrink-0">
              {publicando ? <Loader2 className="animate-spin" /> : <Rocket aria-hidden />}
              Criar task
            </Button>
          }
          title={avisos.length === 1 ? avisos[0].titulo : "Dois campos ficaram em branco"}
          description={`${avisos.map((a) => a.consequencia).join(" ")} Criar assim mesmo?`}
          confirmLabel="Criar assim mesmo"
          onConfirm={async () => publicar()}
        />
      )}
    </div>
  );
}

export function EstadoDoSalvamentoNaTela({ estado }: { estado: EstadoDoSalvamento }) {
  if (estado === "parado") return null;

  if (estado === "salvando") {
    return (
      <span className="text-text-muted inline-flex shrink-0 items-center gap-1.5 text-xs">
        <Loader2 aria-hidden className="size-3 animate-spin" />
        Salvando…
      </span>
    );
  }

  if (estado === "salvo") {
    return (
      <span className="text-success inline-flex shrink-0 items-center gap-1.5 text-xs">
        <Check aria-hidden className="size-3" />
        Salvo
      </span>
    );
  }

  return (
    <span className="text-danger inline-flex shrink-0 items-center gap-1.5 text-xs">
      <TriangleAlert aria-hidden className="size-3" />
      {estado.erro}
    </span>
  );
}
