"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { chamarAcao } from "@/lib/acoes/cliente";
import type { TarefaRegistrada } from "@/lib/dados/tarefas-registradas";
import { formatarMinutos, interpretarTempo } from "@/lib/dominio/tempo";
import { cn } from "@/lib/utils";

import {
  manterComoRegistro,
  registrarTarefa,
  transformarEmTask,
} from "./acoes-de-tarefas";

const ROTULO: Record<TarefaRegistrada["situacao"], string> = {
  esperando: "Esperando avaliação",
  virou_task: "Virou task",
  so_registro: "Só registro",
};

const TOM: Record<TarefaRegistrada["situacao"], string> = {
  esperando: "bg-warning-soft text-warning",
  virou_task: "bg-action-soft text-action-text",
  so_registro: "bg-neutral-soft text-text-secondary",
};

export function Tarefas({
  tarefas,
  clientes,
  hoje,
  avalio,
}: {
  tarefas: TarefaRegistrada[];
  clientes: { id: string; nome_empresa: string }[];
  hoje: string;
  /** Atendimento ou gestão: vê as de todos e decide. */
  avalio: boolean;
}) {
  const router = useRouter();
  const [executando, iniciar] = useTransition();

  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [clienteId, setClienteId] = useState("");
  const [feitoEm, setFeitoEm] = useState(hoje);
  const [tempo, setTempo] = useState("");

  function registrar() {
    const minutos = tempo.trim() ? interpretarTempo(tempo) : null;
    if (tempo.trim() && !minutos) {
      toast.error("Não entendi o tempo. Escreva como 1h30 ou 45min.");
      return;
    }
    iniciar(async () => {
      const r = await chamarAcao(() =>
        registrarTarefa({
          titulo,
          descricao,
          clienteId: clienteId || null,
          feitoEm,
          minutos: minutos ?? null,
        }),
      );
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(r.mensagem);
      setTitulo("");
      setDescricao("");
      setTempo("");
      router.refresh();
    });
  }

  function soRegistro(id: string) {
    iniciar(async () => {
      const r = await chamarAcao(() => manterComoRegistro(id, ""));
      if (!r.ok) toast.error(r.error);
      else {
        toast.success(r.mensagem);
        router.refresh();
      }
    });
  }

  function virarTask(id: string) {
    iniciar(async () => {
      const r = await chamarAcao(() => transformarEmTask(id));
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(r.mensagem);
      if (r.dados) router.push(`/painel/gestao-tasks/${r.dados}`);
      else router.refresh();
    });
  }

  const esperando = tarefas.filter((t) => t.situacao === "esperando");
  const avaliadas = tarefas.filter((t) => t.situacao !== "esperando");

  return (
    <div className="space-y-6">
      <section className="bg-surface-card rounded-card shadow-cartao space-y-3 border p-4">
        <div>
          <h2 className="text-base font-semibold">Registrar uma tarefa</h2>
          <p className="text-text-muted text-sm">
            Fez algo que não estava em nenhuma task? Registre aqui. O
            Atendimento avalia se vira task ou fica só como registro.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="tarefa-titulo">O que foi feito</Label>
            <Input
              id="tarefa-titulo"
              value={titulo}
              maxLength={200}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ajuste no banner do site, pedido por telefone"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tarefa-cliente">Cliente (se houver)</Label>
            <select
              id="tarefa-cliente"
              value={clienteId}
              onChange={(e) => setClienteId(e.target.value)}
              className="border-input bg-card h-9 w-full rounded-md border px-3 text-sm"
            >
              <option value="">Sem cliente</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome_empresa}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="tarefa-dia">Dia</Label>
              <Input
                id="tarefa-dia"
                type="date"
                value={feitoEm}
                max={hoje}
                onChange={(e) => setFeitoEm(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tarefa-tempo">Tempo gasto</Label>
              <Input
                id="tarefa-tempo"
                value={tempo}
                onChange={(e) => setTempo(e.target.value)}
                placeholder="1h30"
              />
            </div>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="tarefa-descricao">Detalhes (opcional)</Label>
            <Textarea
              id="tarefa-descricao"
              rows={3}
              maxLength={4000}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Quem pediu, por onde, e o que foi entregue."
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            disabled={executando || titulo.trim().length < 3 || !feitoEm}
            onClick={registrar}
          >
            Registrar
          </Button>
        </div>
      </section>

      <Grupo
        titulo={avalio ? "Esperando a sua avaliação" : "Esperando avaliação"}
        vazio={
          avalio
            ? "Nenhuma tarefa esperando avaliação."
            : "Nenhuma tarefa sua esperando avaliação."
        }
        tarefas={esperando}
        avalio={avalio}
        executando={executando}
        aoManter={soRegistro}
        aoVirar={virarTask}
      />

      {avaliadas.length > 0 ? (
        <Grupo
          titulo="Já avaliadas"
          vazio=""
          tarefas={avaliadas}
          avalio={false}
          executando={executando}
          aoManter={soRegistro}
          aoVirar={virarTask}
        />
      ) : null}
    </div>
  );
}

function Grupo({
  titulo,
  vazio,
  tarefas,
  avalio,
  executando,
  aoManter,
  aoVirar,
}: {
  titulo: string;
  vazio: string;
  tarefas: TarefaRegistrada[];
  avalio: boolean;
  executando: boolean;
  aoManter: (id: string) => void;
  aoVirar: (id: string) => void;
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-text-secondary text-xs font-semibold tracking-wide uppercase">
        {titulo} · {tarefas.length}
      </h2>
      {tarefas.length === 0 ? (
        <p className="text-text-muted text-sm">{vazio}</p>
      ) : (
        <ul className="bg-surface-card rounded-card shadow-cartao divide-y border">
          {tarefas.map((t) => (
            <li key={t.id} className="space-y-1.5 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-text-primary min-w-0 flex-1 text-sm font-semibold">
                  {t.titulo}
                </p>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-medium",
                    TOM[t.situacao],
                  )}
                >
                  {ROTULO[t.situacao]}
                </span>
              </div>
              <p className="text-text-muted text-xs">
                {t.minha ? "Você" : t.autor}
                {t.cliente ? ` · ${t.cliente}` : ""} ·{" "}
                {format(parseISO(t.feitoEm), "dd/MM/yy", { locale: ptBR })}
                {t.minutos ? ` · ${formatarMinutos(t.minutos)}` : ""}
              </p>
              {t.descricao ? (
                <p className="text-text-secondary text-sm break-words whitespace-pre-wrap">
                  {t.descricao}
                </p>
              ) : null}
              {t.nota ? (
                <p className="text-text-secondary text-xs">Nota: {t.nota}</p>
              ) : null}
              {t.taskId ? (
                <Link
                  href={`/painel/gestao-tasks/${t.taskId}`}
                  className="text-accent-strong text-xs font-semibold hover:underline"
                >
                  Abrir a task →
                </Link>
              ) : null}
              {avalio && t.situacao === "esperando" ? (
                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={executando}
                    onClick={() => aoManter(t.id)}
                  >
                    Fica só como registro
                  </Button>
                  <Button
                    size="sm"
                    disabled={executando}
                    onClick={() => aoVirar(t.id)}
                  >
                    Virar task
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
