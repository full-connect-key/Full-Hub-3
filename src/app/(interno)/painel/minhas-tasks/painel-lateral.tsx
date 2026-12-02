"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { chamarAcao } from "@/lib/acoes/cliente";

import { Comentarios } from "../gestao-tasks/[id]/comentarios";
import { PropriedadesDaTask } from "../gestao-tasks/[id]/propriedades";
import { PrincipalDaTask, TituloDaTask } from "../gestao-tasks/[id]/principal";
import { Referencias } from "../gestao-tasks/[id]/referencias";
import { Subtarefas } from "../gestao-tasks/[id]/subtarefas";
import { carregarDetalheDaTask, type DetalheParaOPainel } from "./acoes";

export function PainelLateralDaTask({
  taskId,
  destino,
  aoFechar,
}: {
  taskId: string | null;
  destino: { href: string; rotulo: string; titulo: string } | null;
  aoFechar: () => void;
}) {
  // Guarda o detalhe junto do id de quem ele é: assim "está carregando" é
  // deduzido (o painel aponta para uma task cujo detalhe ainda não chegou), e
  // não precisa de um setState dentro do efeito só para ligar o spinner.
  const [carregado, setCarregado] = useState<{ id: string; dados: DetalheParaOPainel } | null>(
    null,
  );

  const detalhe = carregado && carregado.id === taskId ? carregado.dados : null;
  const carregando = taskId !== null && detalhe === null;

  useEffect(() => {
    if (!taskId) return;

    let cancelado = false;
    void chamarAcao(() => carregarDetalheDaTask(taskId)).then((resultado) => {
      if (cancelado) return;
      if (!resultado.ok) {
        toast.error(resultado.error);
        aoFechar();
        return;
      }
      if (resultado.dados) setCarregado({ id: taskId, dados: resultado.dados });
    });

    return () => {
      cancelado = true;
    };
  }, [taskId, aoFechar]);

  return (
    <Sheet
      open={taskId !== null}
      onOpenChange={(aberto) => {
        if (!aberto) aoFechar();
      }}
    >
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto p-0 sm:max-w-3xl"
        aria-describedby={undefined}
      >
        {carregando || !detalhe ? (
          <div className="flex min-h-64 items-center justify-center">
            <Loader2 aria-hidden className="text-muted-foreground size-5 animate-spin" />
            <span className="sr-only">Carregando a task…</span>
          </div>
        ) : (
          <>
            <SheetHeader className="border-b">
              <div className="flex flex-wrap items-center gap-2 pe-7">
                <StatusBadge status={detalhe.task.status} />
                {!detalhe.podeGerenciar ? (
                  <span className="text-muted-foreground text-xs">
                    Você vê a demanda inteira; edita as subtarefas que são suas.
                  </span>
                ) : null}
                {destino ? (
                  <Button asChild variant="outline" size="sm" className="ml-auto">
                    <Link href={destino.href} title={destino.titulo}>
                      {destino.rotulo}
                      <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                ) : null}

                {detalhe.souGestor ? (
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className={destino ? undefined : "ml-auto"}
                  >
                    <Link href={`/painel/gestao-tasks/${detalhe.task.id}`}>
                      Abrir em página inteira
                      <ExternalLink aria-hidden />
                    </Link>
                  </Button>
                ) : null}
              </div>
              <SheetTitle className="sr-only">{detalhe.task.titulo}</SheetTitle>
              <SheetDescription className="sr-only">
                Detalhe da task, com briefing, subtarefas, referências e comentários.
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-8 p-4 sm:p-6">
              <TituloDaTask task={detalhe.task} podeEditar={detalhe.podeGerenciar} />

              <PropriedadesDaTask
                task={detalhe.task}
                clientes={detalhe.clientes}
                tipos={detalhe.tipos}
                vertentes={detalhe.vertentes}
                podeEditar={detalhe.podeGerenciar}
                driveLigado={detalhe.driveLigado}
              />

              <PrincipalDaTask task={detalhe.task} podeEditar={detalhe.podeGerenciar} />

              <Subtarefas
                taskId={detalhe.task.id}
                subtarefas={detalhe.task.subtarefas}
                equipe={detalhe.equipe}
                podeGerenciar={detalhe.podeGerenciar}
                souGestor={detalhe.souGestor}
                usuarioId={detalhe.usuarioId}
                agoraDoServidor={detalhe.agora}
                feriados={detalhe.feriados}
                feriadosDoCliente={detalhe.feriadosDoCliente}
              />

              <Referencias
                taskId={detalhe.task.id}
                referencias={detalhe.task.referencias}
                urls={detalhe.urls}
                podeEditar={detalhe.podeGerenciar}
              />

              <Comentarios
                taskId={detalhe.task.id}
                comentarios={detalhe.task.comentarios}
                usuarioId={detalhe.usuarioId}
                podeModerar={detalhe.souGestor}
              />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
