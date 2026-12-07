"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Repeat, Trash2, Workflow } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chamarAcao } from "@/lib/acoes/cliente";
import type { TaskCompleta } from "@/lib/dados/tasks";

import { descartarRascunho, excluirTask } from "../acoes";
import { salvarTaskComoTipo } from "../workflows/acoes";

export function AcoesDaTask({
  task,
  podeExcluir,
  podeConfigurarRecorrencia,
}: {
  task: TaskCompleta;
  podeExcluir: boolean;
  podeConfigurarRecorrencia: boolean;
}) {
  const router = useRouter();
  const [salvando, iniciar] = useTransition();
  const [nomeDoFluxo, setNomeDoFluxo] = useState("");

  const ehRascunho = task.publicada_em === null;

  const mostraRecorrencia =
    podeConfigurarRecorrencia && !ehRascunho && task.recurrence_id === null;

  // Quem criou o rascunho descarta o próprio rascunho, mesmo sem ser gestão:
  // é dele, e ninguém mais o vê.
  if (!podeExcluir && !ehRascunho && !mostraRecorrencia) return null;

  return (
    <section className="space-y-4 border-t pt-6">
      {task.subtarefas.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={nomeDoFluxo}
            onChange={(evento) => setNomeDoFluxo(evento.target.value)}
            placeholder="Nome do novo workflow"
            aria-label="Nome do workflow a criar a partir desta task"
            className="max-w-xs"
          />
          <Button
            variant="outline"
            size="sm"
            disabled={salvando || nomeDoFluxo.trim().length < 2}
            onClick={() =>
              iniciar(async () => {
                const resultado = await chamarAcao(() =>
                  salvarTaskComoTipo(task.id, nomeDoFluxo, null),
                );
                if (!resultado.ok) toast.error(resultado.error);
                else {
                  toast.success(resultado.mensagem);
                  setNomeDoFluxo("");
                }
              })
            }
          >
            <Workflow aria-hidden />
            Salvar as subtarefas como workflow
          </Button>
        </div>
      ) : null}

      {mostraRecorrencia ? (
        <div>
          <Button variant="outline" size="sm" asChild>
            <Link
              href={`/painel/gestao-tasks?aba=recorrencias&regra=nova&deTask=${task.id}`}
            >
              <Repeat aria-hidden />
              Transformar em recorrente
            </Link>
          </Button>
          <p className="text-text-muted mt-1 text-xs">
            Abre a configuração com o título, o cliente, a pasta e as etapas
            desta demanda. Você escolhe a cadência antes de salvar — nada é
            gerado até lá.
          </p>
        </div>
      ) : null}

      {!podeExcluir && !ehRascunho ? null : ehRascunho ? (
        <ConfirmDialog
          title="Descartar este rascunho?"
          description="Ele some com o que você escreveu até agora. Ninguém chegou a vê-lo."
          confirmLabel="Descartar"
          destructive
          onConfirm={async () => {
            const resultado = await chamarAcao(() => descartarRascunho(task.id));
            if (!resultado.ok) toast.error(resultado.error);
            else {
              toast.success(resultado.mensagem);
              router.push("/painel/gestao-tasks");
            }
          }}
          trigger={
            <Button variant="ghost" size="sm" className="text-destructive" disabled={salvando}>
              <Trash2 aria-hidden />
              Descartar rascunho
            </Button>
          }
        />
      ) : (
        <ConfirmDialog
          title={task.social_do_mes ? "Excluir este mês de social?" : "Excluir esta task?"}
          description={
            task.social_do_mes
              ? "Os posts do mês somem junto — as artes, as versões, os comentários e o registro de cada aprovação, inclusive das peças que o cliente já aprovou. Não dá para desfazer. Para tirar o mês da navegação sem apagar nada, arquive-o no Social Media."
              : "A demanda, as subtarefas, as rodadas de aprovação e o histórico somem junto. Não dá para desfazer."
          }
          confirmLabel="Excluir"
          destructive
          onConfirm={async () => {
            const resultado = await chamarAcao(() => excluirTask(task.id));
            if (!resultado.ok) toast.error(resultado.error);
            else {
              toast.success("Task excluída.");
              router.push("/painel/gestao-tasks");
            }
          }}
          trigger={
            <Button variant="ghost" size="sm" className="text-destructive" disabled={salvando}>
              <Trash2 aria-hidden />
              Excluir task
            </Button>
          }
        />
      )}
    </section>
  );
}
