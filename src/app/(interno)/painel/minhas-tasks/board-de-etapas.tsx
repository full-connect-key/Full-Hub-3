"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronRight, Link2, Lock } from "lucide-react";
import { toast } from "sonner";

import { AcoesDaSubtarefa } from "@/components/shared/acoes-da-subtarefa";
import { Cronometro } from "@/components/shared/cronometro";
import { useCliqueNoCartao } from "@/components/shared/clique-no-cartao";
import { DateBadge } from "@/components/shared/date-badge";
import { PriorityBadge } from "@/components/shared/priority-badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { chamarAcao } from "@/lib/acoes/cliente";
import { COR_DA_PRIORIDADE, situacaoDoPrazo } from "@/lib/dominio/tasks";
import type { Prazos } from "@/lib/dados/minhas-tasks";
import { ROTULO_DA_APROVACAO } from "@/lib/tasks/state-machine";
import type { SubtaskStatus } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

import { moverSubtarefa } from "../gestao-tasks/acoes-de-itens";
import {
  STATUS_EM_ORDEM,
  recentesPrimeiro,
  type LinhaPessoal,
} from "./linhas";

const COLUNAS = STATUS_EM_ORDEM;

function Card({
  linha,
  prazos,
  usuarioId,
  souGestor,
  aoAbrir,
  arrastando,
}: {
  linha: LinhaPessoal;
  prazos: Prazos;
  usuarioId: string;
  souGestor: boolean;
  aoAbrir?: (taskId: string) => void;
  arrastando?: boolean;
}) {
  const sub = linha.subtarefa;
  const situacao = situacaoDoPrazo(
    sub.prazo,
    sub.status === "concluida",
    prazos.hoje,
    prazos.fimDaSemana,
    sub.data_inicio,
  );
  const cliqueNoCartao = useCliqueNoCartao(() => aoAbrir?.(linha.taskId));

  return (
    <article
      {...(aoAbrir ? cliqueNoCartao : {})}
      className={cn(
        "bg-card relative overflow-hidden rounded-lg border p-3 shadow-xs",
        situacao === "atrasada" && "border-destructive/40",
        arrastando && "opacity-60",
        aoAbrir && "hover:border-accent-strong/40 cursor-pointer transition-colors",
      )}
    >
      {/* Faixa de prioridade, como no board da demanda: dá para varrer a
          coluna sem ler os selos. */}
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 left-0 w-1",
          COR_DA_PRIORIDADE[sub.prioridade],
        )}
      />

      <div className="space-y-2 pl-2">
        {aoAbrir ? (
          <button
            type="button"
            onClick={() => aoAbrir(linha.taskId)}
            className="hover:text-accent-strong block max-w-full text-left text-sm leading-snug font-medium"
          >
            {sub.titulo}
          </button>
        ) : (
          <p className="text-sm leading-snug font-medium">{sub.titulo}</p>
        )}

        <p className="text-muted-foreground flex min-w-0 flex-nowrap items-center gap-1 overflow-hidden text-xs whitespace-nowrap">
          {linha.demanda.cliente ? (
            <>
              <span className="max-w-[45%] shrink-0 truncate">
                {linha.demanda.cliente}
              </span>
              <span aria-hidden>·</span>
            </>
          ) : null}
          <span className="truncate">{linha.demanda.titulo}</span>
          {sub.etapaDeCima ? (
            <>
              <ChevronRight aria-hidden className="size-3 shrink-0" />
              <span className="truncate">{sub.etapaDeCima}</span>
            </>
          ) : null}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <PriorityBadge priority={sub.prioridade} />

          {/* DateBadge é para prazo a vencer; etapa concluída mostra a data
              crua, senão o passado apareceria em vermelho como atraso. */}
          {sub.prazo ? (
            sub.status === "concluida" ? (
              <span className="text-muted-foreground text-xs tabular-nums">
                {format(parseISO(sub.prazo), "dd/MM/yy", { locale: ptBR })}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                {sub.data_inicio && sub.data_inicio < sub.prazo ? (
                  <span className="text-text-secondary text-xs whitespace-nowrap tabular-nums">
                    {format(parseISO(sub.data_inicio), "dd/MM", { locale: ptBR })}
                    {" →"}
                  </span>
                ) : null}
                <DateBadge date={sub.prazo} />
              </span>
            )
          ) : (
            <span className="text-muted-foreground text-xs">Sem prazo</span>
          )}

          {sub.requer_aprovacao ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="text-muted-foreground inline-flex">
                  <Lock className="size-3.5" aria-label="Exige aprovação" />
                </span>
              </TooltipTrigger>
              <TooltipContent>
                Exige aprovação{" "}
                {ROTULO_DA_APROVACAO[sub.tipo_aprovacao ?? "interna"]}
              </TooltipContent>
            </Tooltip>
          ) : null}

          {sub.dependenciasAbertas.length > 0 ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="text-warning inline-flex">
                  <Link2
                    className="size-3.5"
                    aria-label="Aguardando outra etapa"
                  />
                </span>
              </TooltipTrigger>
              <TooltipContent>
                Aguardando: {sub.dependenciasAbertas.join(", ")}
              </TooltipContent>
            </Tooltip>
          ) : null}
        </div>

        {/* O relógio e o botão ficam no card, como ficam na Lista: um board em
            que só dá para olhar obriga a trocar de visão para trabalhar.
            `onPointerDown` parado aqui é o que impede o arrasto de começar
            quando a pessoa queria só clicar em "Concluir". */}
        <div
          className="flex flex-wrap items-center justify-between gap-2"
          onPointerDown={(evento) => evento.stopPropagation()}
        >
          <Cronometro dados={sub} agoraDoServidor={prazos.agora} />
          <AcoesDaSubtarefa
            subtarefa={sub}
            usuarioId={usuarioId}
            souGestor={souGestor}
            rodadaPendenteId={
              sub.rodadas.find((r) => r.status === "pendente")?.id ?? null
            }
          />
        </div>
      </div>
    </article>
  );
}

function CardArrastavel(props: {
  linha: LinhaPessoal;
  prazos: Prazos;
  usuarioId: string;
  souGestor: boolean;
  aoAbrir?: (taskId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: props.linha.subtarefa.id,
  });

  const { role: _papel, tabIndex: _parada, ...aria } = attributes;

  return (
    <div ref={setNodeRef} {...aria} {...listeners} className="touch-none">
      <Card {...props} arrastando={isDragging} />
    </div>
  );
}

/** As etapas da coluna juntas por demanda, na ordem em que a primeira aparece. */
function agruparPorDemanda(linhas: LinhaPessoal[]): LinhaPessoal[][] {
  const grupos = new Map<string, LinhaPessoal[]>();
  for (const linha of linhas) {
    const grupo = grupos.get(linha.taskId);
    if (grupo) grupo.push(linha);
    else grupos.set(linha.taskId, [linha]);
  }
  return [...grupos.values()];
}

function CartaoDaDemanda({
  linhas,
  aoAbrir,
}: {
  linhas: LinhaPessoal[];
  aoAbrir?: (taskId: string) => void;
}) {
  const { demanda, taskId } = linhas[0];
  return (
    <button
      type="button"
      onClick={() => aoAbrir?.(taskId)}
      className="bg-card hover:border-accent-strong w-full rounded-lg border p-3 text-left shadow-xs transition-colors"
    >
      <span className="block text-sm leading-snug font-medium">
        {demanda.titulo}
      </span>
      <span className="text-muted-foreground mt-1 block text-xs">
        {demanda.cliente ? `${demanda.cliente} · ` : ""}
        {linhas.length === 1 ? "1 etapa" : `${linhas.length} etapas`}
      </span>
    </button>
  );
}

function Coluna({
  titulo,
  status,
  linhas,
  prazos,
  usuarioId,
  souGestor,
  aoAbrir,
}: {
  titulo: string;
  status: SubtaskStatus;
  linhas: LinhaPessoal[];
  prazos: Prazos;
  usuarioId: string;
  souGestor: boolean;
  aoAbrir?: (taskId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <section
      ref={setNodeRef}
      className={cn(
        "bg-card flex min-w-0 flex-col rounded-xl border transition-colors",
        isOver && "border-accent-strong bg-accent",
      )}
    >
      <header className="flex items-center justify-between gap-2 border-b px-3 py-2.5">
        <h3 className="text-sm font-medium">{titulo}</h3>
        <span className="text-muted-foreground text-xs tabular-nums">
          {linhas.length}
        </span>
      </header>

      <div className="flex max-h-[calc(100dvh-20rem)] flex-col gap-2 overflow-y-auto p-2">
        {linhas.length === 0 ? (
          <p className="text-muted-foreground px-1 py-6 text-center text-xs">
            Nada aqui.
          </p>
        ) : (
          agruparPorDemanda(linhas).map((grupo) => (
            <CartaoDaDemanda
              key={grupo[0].taskId}
              linhas={grupo}
              aoAbrir={aoAbrir}
            />
          ))
        )}
      </div>
    </section>
  );
}

export function BoardDeEtapas({
  linhas,
  prazos,
  usuarioId,
  souGestor,
  aoAbrir,
}: {
  linhas: LinhaPessoal[];
  prazos: Prazos;
  usuarioId: string;
  souGestor: boolean;
  aoAbrir?: (taskId: string) => void;
}) {
  const router = useRouter();
  const [arrastando, setArrastando] = useState<string | null>(null);
  // Cópia local para a atualização otimista: o card muda de coluna na hora, e
  // volta sozinho se o banco recusar.
  const [otimistas, setOtimistas] = useState<Record<string, SubtaskStatus>>({});

  const sensores = useSensors(
    // Só começa a arrastar depois de 6px, senão um clique no título viraria um
    // arrasto acidental.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const comStatusAtual = useMemo(
    () =>
      linhas.map((linha) => {
        const otimista = otimistas[linha.subtarefa.id];
        if (!otimista) return linha;
        return {
          ...linha,
          subtarefa: { ...linha.subtarefa, status: otimista },
        };
      }),
    [linhas, otimistas],
  );

  const porColuna = useMemo(() => {
    const mapa = new Map<SubtaskStatus, LinhaPessoal[]>();
    for (const { status } of COLUNAS) {
      mapa.set(
        status,
        recentesPrimeiro(
          status,
          comStatusAtual.filter((linha) => linha.subtarefa.status === status),
        ),
      );
    }
    return mapa;
  }, [comStatusAtual]);

  const arrastada =
    comStatusAtual.find((l) => l.subtarefa.id === arrastando) ?? null;

  function aoComecar(evento: DragStartEvent) {
    setArrastando(String(evento.active.id));
  }

  async function aoSoltar(evento: DragEndEvent) {
    setArrastando(null);
    const id = String(evento.active.id);
    const destino = evento.over
      ? (String(evento.over.id) as SubtaskStatus)
      : null;
    if (!destino) return;

    const original = linhas.find((l) => l.subtarefa.id === id);
    if (!original) return;

    const anterior = otimistas[id] ?? original.subtarefa.status;
    if (anterior === destino) return;

    setOtimistas((atual) => ({ ...atual, [id]: destino }));

    const resultado = await chamarAcao(() =>
      moverSubtarefa(id, original.taskId, destino),
    );

    if (!resultado.ok) {
      // Rollback, e a mensagem do banco inteira: é ela que diz o caminho
      // quando a transição não é possível a partir daqui.
      setOtimistas((atual) => ({ ...atual, [id]: anterior }));
      toast.error(resultado.error);
      return;
    }
    router.refresh();
  }

  return (
    <DndContext sensors={sensores} onDragStart={aoComecar} onDragEnd={aoSoltar}>
      <div className="grid grid-cols-2 gap-3 pb-2 sm:grid-cols-3 2xl:grid-cols-6">
        {COLUNAS.map(({ status, titulo }) => (
          <Coluna
            key={status}
            status={status}
            titulo={titulo}
            linhas={porColuna.get(status) ?? []}
            prazos={prazos}
            usuarioId={usuarioId}
            souGestor={souGestor}
            aoAbrir={aoAbrir}
          />
        ))}
      </div>

      <DragOverlay>
        {arrastada ? (
          <Card
            linha={arrastada}
            prazos={prazos}
            usuarioId={usuarioId}
            souGestor={souGestor}
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
