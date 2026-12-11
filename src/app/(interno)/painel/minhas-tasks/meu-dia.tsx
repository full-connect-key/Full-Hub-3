"use client";

import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CornerDownRight, Lock, PartyPopper } from "lucide-react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCliqueNoCartao } from "@/components/shared/clique-no-cartao";

import { AcoesDaSubtarefa } from "@/components/shared/acoes-da-subtarefa";
import { EmptyState } from "@/components/shared/empty-state";
import { UserAvatarGroup } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ROTULO_DA_APROVACAO } from "@/lib/tasks/state-machine";
import type { ItemDoDia } from "@/lib/dados/minhas-tasks";
import { textoDoIntervalo } from "@/components/shared/date-badge";
import { cn } from "@/lib/utils";

export function MeuDia({
  itens,
  primeiroNome,
  usuarioId,
  souGestor,
  estaSemana,
}: {
  itens: ItemDoDia[];
  primeiroNome: string;
  usuarioId: string;
  souGestor: boolean;
  /** Quantas vencem ainda nesta semana. Só a Home passa. */
  estaSemana?: number;
}) {
  const atrasadas = itens.filter((item) => item.atrasada).length;

  return (
    <section className="bg-card rounded-card shadow-cartao border">
      <header className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Meu dia</h2>
        {atrasadas > 0 ? (
          <Badge variant="destructive">
            {atrasadas} atrasada{atrasadas > 1 ? "s" : ""}
          </Badge>
        ) : null}
        <span className="text-muted-foreground ml-auto text-xs tabular-nums">
          {itens.length} entrega{itens.length === 1 ? "" : "s"}
        </span>
      </header>

      {itens.length === 0 ? (
        <div className="p-2">
          <EmptyState
            className="border-0 py-10"
            icon={PartyPopper}
            title={`Dia limpo, ${primeiroNome}`}
            description="Nada vence hoje e nada está atrasado no seu nome. Bom momento para adiantar o que vem pela frente."
          />
        </div>
      ) : (
        <ul className="divide-y">
          {itens.map((item) => (
            <LinhaDoDia key={item.chave} taskId={item.taskId}>
              <span
                aria-hidden
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  item.atrasada ? "bg-destructive" : "bg-warning",
                )}
              />

              <div className="min-w-48 flex-1">
                <div className="flex min-w-0 items-center gap-2">
                  <p className="text-muted-foreground min-w-0 truncate text-xs">
                    {item.tituloDaMae}
                  </p>
                  {item.outrosNaDemanda.length > 0 ? (
                    <UserAvatarGroup
                      max={3}
                      users={item.outrosNaDemanda.map((p) => ({ name: p.nome, src: p.avatar_url }))}
                    />
                  ) : null}
                </div>
                <p className="flex items-center gap-1.5 truncate text-sm">
                  <CornerDownRight aria-hidden className="text-muted-foreground size-3.5 shrink-0" />
                  <Link
                    href={hrefDaTask(item.taskId)}
                    className="truncate hover:underline"
                  >
                    {item.titulo}
                  </Link>
                  {item.requerAprovacao ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="text-muted-foreground inline-flex">
                          <Lock className="size-3.5" aria-label="Exige aprovação" />
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        Exige aprovação {ROTULO_DA_APROVACAO[item.tipoAprovacao ?? "interna"]}
                      </TooltipContent>
                    </Tooltip>
                  ) : null}
                </p>
              </div>

              {item.cliente ? (
                <Badge variant="outline" className="max-w-40 truncate">
                  {item.cliente}
                </Badge>
              ) : null}

              <span
                className={cn(
                  "text-xs tabular-nums",
                  item.atrasada ? "text-destructive font-medium" : "text-muted-foreground",
                )}
              >
                {item.atrasada && item.prazo
                  ? `venceu ${format(parseISO(item.prazo), "dd/MM/yy", { locale: ptBR })}`
                  : ((item.prazo
                      ? textoDoIntervalo(item.inicio, item.prazo)
                      : null) ?? "hoje")}
              </span>

              <AcoesDaSubtarefa
                subtarefa={{
                  id: item.id,
                  task_id: item.taskId,
                  titulo: item.titulo,
                  status: item.status,
                  responsavel_id: usuarioId,
                  requer_aprovacao: item.requerAprovacao,
                  tipo_aprovacao: item.tipoAprovacao,
                  estimativa_minutos: item.estimativaMinutos,
                  tempo_medido_segundos: item.tempoMedidoSegundos,
                  andando_desde: item.andandoDesde,
                  dependenciasAbertas: item.dependenciasAbertas,
                  social_papel: item.socialPapel,
                  rodadaPendente: false,
                  avalInterno: false,
                  avalFinal: false,
                  enviadaAoCliente: false,
                }}
                usuarioId={usuarioId}
                souGestor={souGestor}
              />
            </LinhaDoDia>
          ))}
        </ul>
      )}

      {estaSemana ? (
        <footer className="border-t px-4 py-2">
          <Link
            href="/painel/minhas-tasks?foco=semana"
            className="text-accent-strong text-xs hover:underline"
          >
            e mais {estaSemana} {estaSemana === 1 ? "etapa vence" : "etapas vencem"} até o fim da
            semana
          </Link>
        </footer>
      ) : null}
    </section>
  );
}

/** A demanda aberta no painel de Minhas Tasks — que todo perfil interno alcança. */
function hrefDaTask(taskId: string) {
  return `/painel/minhas-tasks?task=${taskId}`;
}

function LinhaDoDia({
  taskId,
  children,
}: {
  taskId: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const clique = useCliqueNoCartao(() => router.push(hrefDaTask(taskId)));

  return (
    <li
      {...clique}
      className="hover:bg-muted flex cursor-pointer flex-wrap items-center gap-3 px-4 py-2.5 transition-colors"
    >
      {children}
    </li>
  );
}
