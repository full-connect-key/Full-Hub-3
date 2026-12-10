"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CornerDownRight,
  GripVertical,
  Layers,
  Link2,
  Loader2,
  Lock,
  Plus,
  Trash2,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";

import { AcoesDaSubtarefa } from "@/components/shared/acoes-da-subtarefa";
import { Cronometro } from "@/components/shared/cronometro";
import { DateBadge } from "@/components/shared/date-badge";
import { LinhaDeTrabalho } from "@/components/shared/linha-de-trabalho";
import {
  PRIORIDADES_DISPONIVEIS,
  PriorityBadge,
} from "@/components/shared/priority-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SeletorDeResponsavel } from "@/components/shared/seletor-de-responsavel";
import { UserAvatar, UserAvatarGroup } from "@/components/shared/user-avatar";
import { SeletorDeStatusDaSubtarefa } from "@/components/shared/seletor-de-status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { chamarAcao } from "@/lib/acoes/cliente";
import { emArvore, fazASubtarefa, folhas } from "@/lib/dominio/tasks";
import { formatarMinutos } from "@/lib/dominio/tempo";
import { ROTULO_DA_APROVACAO } from "@/lib/tasks/state-machine";
import type { Pessoa, SubtarefaDetalhada } from "@/lib/dados/tasks";
import type { SubtaskStatus } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

import {
  atualizarSubtarefa,
  criarSubtarefa,
  moverSubtarefa,
  mudarResponsavelExtra,
  removerSubtarefa,
  reordenarSubtarefas,
} from "../acoes-de-itens";
import { PainelDaSubtarefa } from "./painel-da-subtarefa";

export function Subtarefas({
  taskId,
  subtarefas,
  equipe,
  podeGerenciar,
  souGestor,
  usuarioId,
  agoraDoServidor,
  feriados,
  feriadosDoCliente,
}: {
  taskId: string;
  subtarefas: SubtarefaDetalhada[];
  equipe: Pessoa[];
  /** Atendimento ou gestão: quem pode acrescentar e remover etapas. */
  podeGerenciar: boolean;
  souGestor: boolean;
  usuarioId: string;
  /** O instante medido no servidor, para o cronômetro começar de lá. */
  agoraDoServidor: number;
  feriados: Record<string, string>;
  feriadosDoCliente?: Record<string, string>;
}) {
  const router = useRouter();
  const [salvando, iniciar] = useTransition();
  const [novo, setNovo] = useState("");
  const [aberta, setAberta] = useState<string | null>(null);
  /** Em qual etapa o campo de nova sub-etapa está aberto. */
  const [aninhandoEm, setAninhandoEm] = useState<string | null>(null);
  const [novaFilha, setNovaFilha] = useState("");

  const [ordemLocal, setOrdemLocal] = useState<Record<string, string[]>>({});

  const [recolhidas, setRecolhidas] = useState<Set<string>>(new Set());
  function alternarTopico(id: string) {
    setRecolhidas((antes) => {
      const depois = new Set(antes);
      if (depois.has(id)) depois.delete(id);
      else depois.add(id);
      return depois;
    });
  }

  const sensores = useSensors(
    // Os MESMOS 6px do board, e o número não é estilo: a linha também ABRE o
    // modal no clique, então sem a distância um clique viraria arrasto.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const arvore = useMemo(() => {
    const bruta = emArvore(subtarefas);

    /** Reordena uma lista pela cópia local, mantendo quem ela não conhece. */
    function aplicar<T>(
      itens: T[],
      chave: string,
      id: (item: T) => string,
    ): T[] {
      const ordem = ordemLocal[chave];
      if (!ordem) return itens;
      const indice = new Map(ordem.map((cada, i) => [cada, i]));
      // `?? itens.length` põe no FIM o que a cópia local não conhece: a etapa
      // criada depois do arrasto e antes do refresh. Sem isso ela iria para o
      // topo, que é onde ninguém a pôs.
      return [...itens].sort(
        (a, b) =>
          (indice.get(id(a)) ?? itens.length) -
          (indice.get(id(b)) ?? itens.length),
      );
    }

    const raizes = aplicar(bruta, "raiz", (r) => r.etapa.id);
    return raizes.map(({ etapa, filhas }) => ({
      etapa,
      filhas: aplicar(filhas, etapa.id, (f) => f.id),
    }));
  }, [subtarefas, ordemLocal]);
  // O CONTADOR É DE FOLHAS. Contar a agrupadora faria "3 de 4" ficar parado
  // para sempre: ela só conclui depois das filhas, então a conta nunca fecha.
  const asFolhas = folhas(subtarefas);

  const workflowDecide = subtarefas.some((s) => s.tipo_aprovacao === "cliente");
  const ultimaFolha = (() => {
    const raizes = subtarefas
      .filter((s) => !s.parent_id)
      .sort((x, y) => x.ordem - y.ordem);
    let atual = raizes.at(-1) ?? null;
    while (atual) {
      const mae: string = atual.id;
      const filhas = subtarefas
        .filter((s) => s.parent_id === mae)
        .sort((x, y) => x.ordem - y.ordem);
      const ultima = filhas.at(-1);
      if (!ultima) break;
      atual = ultima;
    }
    return atual;
  })();
  const entregaId = workflowDecide ? null : (ultimaFolha?.id ?? null);
  const concluidas = asFolhas.filter((s) => s.status === "concluida").length;
  const emAberto = subtarefas.find((s) => s.id === aberta) ?? null;

  function trocarResponsavel(
    sub: SubtarefaDetalhada,
    responsavelId: string | null,
  ) {
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        atualizarSubtarefa(sub.id, taskId, { responsavel_id: responsavelId }),
      );
      if (!resultado.ok) toast.error(resultado.error);
      else router.refresh();
    });
  }

  function reordenar(chave: string, ids: string[], anterior: string[]) {
    setOrdemLocal((atual) => ({ ...atual, [chave]: ids }));
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        reordenarSubtarefas(taskId, ids),
      );
      if (!resultado.ok) {
        setOrdemLocal((atual) => ({ ...atual, [chave]: anterior }));
        toast.error(resultado.error);
      } else {
        router.refresh();
      }
    });
  }

  function aoSoltarNoNivel(evento: DragEndEvent) {
    const quem = String(evento.active.id);

    const raizes = arvore.map(({ etapa }) => etapa.id);
    if (raizes.includes(quem)) {
      aoSoltar("raiz", raizes, evento);
      return;
    }

    const mae = arvore.find(({ filhas }) => filhas.some((f) => f.id === quem));
    if (mae) {
      aoSoltar(
        mae.etapa.id,
        mae.filhas.map((f) => f.id),
        evento,
      );
    }
  }

  /** Traduz o soltar do dnd-kit na lista de ids na ordem nova. */
  function aoSoltar(chave: string, atuais: string[], evento: DragEndEvent) {
    const { active, over } = evento;
    if (!over || active.id === over.id) return;
    const de = atuais.indexOf(String(active.id));
    const para = atuais.indexOf(String(over.id));
    if (de < 0 || para < 0) return;
    const nova = [...atuais];
    nova.splice(para, 0, ...nova.splice(de, 1));
    reordenar(chave, nova, atuais);
  }

  function adicionar(titulo: string, parentId: string | null) {
    const limpo = titulo.trim();
    if (limpo.length === 0) return;
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        criarSubtarefa(taskId, { titulo: limpo, parent_id: parentId }),
      );
      // A recusa vem do banco por extenso — "a etapa exige aprovação e por
      // isso não pode virar agrupadora", "já é uma sub-etapa". É ela que
      // ensina a regra, e por isso vai inteira para a tela.
      if (!resultado.ok) toast.error(resultado.error);
      else {
        setNovo("");
        setNovaFilha("");
        setAninhandoEm(null);
        router.refresh();
      }
    });
  }

  function trocarStatus(sub: SubtarefaDetalhada, destino: SubtaskStatus) {
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        moverSubtarefa(sub.id, taskId, destino),
      );
      if (!resultado.ok) toast.error(resultado.error);
      else router.refresh();
    });
  }

  function remover(sub: SubtarefaDetalhada, quantasFilhas: number) {
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        removerSubtarefa(sub.id, taskId),
      );
      if (!resultado.ok) toast.error(resultado.error);
      else {
        if (quantasFilhas > 0) {
          toast.success(
            `"${sub.titulo}" saiu, e as ${quantasFilhas} sub-etapas dentro dela foram junto.`,
          );
        }
        router.refresh();
      }
    });
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-semibold">Subtarefas</h2>

        {/* A BARRA, e não só o número. "8 de 24" é uma conta que a pessoa
            faz; a barra é uma resposta que ela lê. As duas juntas porque a
            barra sozinha não diz quantas faltam. */}
        {asFolhas.length > 0 ? (
          <>
            <span className="text-text-secondary text-xs tabular-nums">
              {concluidas} de {asFolhas.length} concluída
              {asFolhas.length === 1 ? "" : "s"}
            </span>
            <span
              aria-hidden
              className="bg-neutral-soft h-1.5 w-24 overflow-hidden rounded-full"
            >
              <span
                className="bg-success block h-full rounded-full"
                style={{
                  width: `${Math.round((concluidas / asFolhas.length) * 100)}%`,
                }}
              />
            </span>
          </>
        ) : (
          <span className="text-text-muted text-xs">nenhuma etapa</span>
        )}
      </div>

      {subtarefas.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
          Esta demanda ainda não tem etapas. A subtarefa é a unidade de
          trabalho: é nela que entra o responsável, o prazo e a regra de
          aprovação.
        </p>
      ) : (
        <DndContext sensors={sensores} onDragEnd={aoSoltarNoNivel}>
          <SortableContext
            items={arvore.map(({ etapa }) => etapa.id)}
            strategy={verticalListSortingStrategy}
          >
            <ul className="bg-card divide-y rounded-lg border">
              {arvore.map(({ etapa, filhas }) => (
                <ItemArrastavel
                  key={etapa.id}
                  id={etapa.id}
                  podeArrastar={podeGerenciar && arvore.length > 1}
                >
                  {(alca) => (
                    <>
                      <Linha
                        sub={etapa}
                        alca={
                          filhas.length > 0 ? (
                            <>
                              {alca}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  alternarTopico(etapa.id);
                                }}
                                aria-expanded={!recolhidas.has(etapa.id)}
                                aria-label={
                                  recolhidas.has(etapa.id)
                                    ? `Mostrar as ${filhas.length} sub-etapas de ${etapa.titulo}`
                                    : `Recolher as sub-etapas de ${etapa.titulo}`
                                }
                                className="text-text-secondary hover:bg-muted hover:text-text-primary focus-visible:ring-ring -ml-1 inline-flex size-6 shrink-0 items-center justify-center rounded focus-visible:ring-2 focus-visible:outline-none"
                              >
                                <ChevronDown
                                  aria-hidden
                                  className={cn(
                                    "size-4 transition-transform",
                                    recolhidas.has(etapa.id) && "-rotate-90",
                                  )}
                                />
                              </button>
                            </>
                          ) : (
                            alca
                          )
                        }
                        equipe={equipe}
                        aoMudarResponsavel={(quem) =>
                          trocarResponsavel(etapa, quem)
                        }
                        filhas={filhas.length}
                        somaDasFilhas={
                          filhas.length > 0
                            ? {
                                real: somar(filhas, "tempo_real_minutos"),
                                estimado: somar(filhas, "estimativa_minutos"),
                                concluidas: filhas.filter(
                                  (f) => f.status === "concluida",
                                ).length,
                              }
                            : null
                        }
                        podeGerenciar={podeGerenciar}
                        souGestor={souGestor}
                        usuarioId={usuarioId}
                        agoraDoServidor={agoraDoServidor}
                        entregaDaDemanda={entregaId === etapa.id}
                        aoAbrir={() => setAberta(etapa.id)}
                        aoMudarStatus={(destino) =>
                          trocarStatus(etapa, destino)
                        }
                        aoAninhar={() => {
                          setAninhandoEm(
                            aninhandoEm === etapa.id ? null : etapa.id,
                          );
                          setNovaFilha("");
                        }}
                        aoRemover={() => remover(etapa, filhas.length)}
                      />

                      {filhas.length > 0 && !recolhidas.has(etapa.id) ? (
                        <SortableContext
                          items={filhas.map((f) => f.id)}
                          strategy={verticalListSortingStrategy}
                        >
                          <ul className="border-t">
                            {filhas.map((filha) => (
                              <ItemArrastavel
                                key={filha.id}
                                id={filha.id}
                                podeArrastar={
                                  podeGerenciar && filhas.length > 1
                                }
                                className="border-b last:border-b-0"
                              >
                                {(alcaDaFilha) => {
                                  const netas = subtarefas
                                    .filter((s) => s.parent_id === filha.id)
                                    .sort((x, y) => x.ordem - y.ordem);
                                  return (
                                    <>
                                      <Linha
                                        sub={filha}
                                        alca={alcaDaFilha}
                                        equipe={equipe}
                                        aoMudarResponsavel={(quem) =>
                                          trocarResponsavel(filha, quem)
                                        }
                                        aninhada
                                        filhas={netas.length}
                                        somaDasFilhas={null}
                                        podeGerenciar={podeGerenciar}
                                        souGestor={souGestor}
                                        usuarioId={usuarioId}
                                        agoraDoServidor={agoraDoServidor}
                                        entregaDaDemanda={entregaId === filha.id}
                                        aoAbrir={() => setAberta(filha.id)}
                                        aoMudarStatus={(destino) =>
                                          trocarStatus(filha, destino)
                                        }
                                        aoAninhar={() => {
                                          setAninhandoEm(
                                            aninhandoEm === filha.id
                                              ? null
                                              : filha.id,
                                          );
                                          setNovaFilha("");
                                        }}
                                        aoRemover={() =>
                                          remover(filha, netas.length)
                                        }
                                      />

                                      {netas.length > 0 ? (
                                        <ul className="border-t pl-6">
                                          {netas.map((neta) => (
                                            <li
                                              key={neta.id}
                                              className="border-b last:border-b-0"
                                            >
                                              <Linha
                                                sub={neta}
                                                alca={null}
                                                equipe={equipe}
                                                aoMudarResponsavel={(quem) =>
                                                  trocarResponsavel(neta, quem)
                                                }
                                                aninhada
                                                filhas={0}
                                                somaDasFilhas={null}
                                                podeGerenciar={podeGerenciar}
                                                souGestor={souGestor}
                                                usuarioId={usuarioId}
                                                agoraDoServidor={agoraDoServidor}
                                                entregaDaDemanda={entregaId === neta.id}
                                                aoAbrir={() => setAberta(neta.id)}
                                                aoMudarStatus={(destino) =>
                                                  trocarStatus(neta, destino)
                                                }
                                                aoAninhar={null}
                                                aoRemover={() => remover(neta, 0)}
                                              />
                                            </li>
                                          ))}
                                        </ul>
                                      ) : null}

                                      {aninhandoEm === filha.id ? (
                                        <form
                                          className="bg-muted flex gap-2 border-t p-3 pl-16"
                                          onSubmit={(evento) => {
                                            evento.preventDefault();
                                            adicionar(novaFilha, filha.id);
                                          }}
                                        >
                                          <Input
                                            autoFocus
                                            value={novaFilha}
                                            onChange={(evento) =>
                                              setNovaFilha(evento.target.value)
                                            }
                                            placeholder={`Sub-etapa dentro de "${filha.titulo}"`}
                                            aria-label={`Título da nova sub-etapa de ${filha.titulo}`}
                                          />
                                          <Button
                                            type="submit"
                                            variant="outline"
                                            disabled={
                                              salvando || novaFilha.trim() === ""
                                            }
                                          >
                                            <Plus aria-hidden />
                                            Adicionar
                                          </Button>
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            onClick={() => setAninhandoEm(null)}
                                          >
                                            Cancelar
                                          </Button>
                                        </form>
                                      ) : null}
                                    </>
                                  );
                                }}
                              </ItemArrastavel>
                            ))}
                          </ul>
                        </SortableContext>
                      ) : null}

                      {aninhandoEm === etapa.id ? (
                        <form
                          className="bg-muted flex gap-2 border-t p-3 pl-10"
                          onSubmit={(evento) => {
                            evento.preventDefault();
                            adicionar(novaFilha, etapa.id);
                          }}
                        >
                          <Input
                            autoFocus
                            value={novaFilha}
                            onChange={(evento) =>
                              setNovaFilha(evento.target.value)
                            }
                            placeholder={`Sub-etapa dentro de "${etapa.titulo}"`}
                            aria-label={`Título da nova sub-etapa de ${etapa.titulo}`}
                          />
                          <Button
                            type="submit"
                            variant="outline"
                            disabled={salvando || novaFilha.trim() === ""}
                          >
                            {salvando ? (
                              <Loader2 className="animate-spin" />
                            ) : (
                              <Plus aria-hidden />
                            )}
                            Adicionar
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setAninhandoEm(null)}
                          >
                            Cancelar
                          </Button>
                        </form>
                      ) : null}
                    </>
                  )}
                </ItemArrastavel>
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      {asFolhas.length > 0 ? (
        <p className="text-muted-foreground text-xs">
          Tempo somado: {formatarMinutos(somar(asFolhas, "tempo_real_minutos"))}{" "}
          realizado de {formatarMinutos(somar(asFolhas, "estimativa_minutos"))}{" "}
          estimado.
        </p>
      ) : null}

      {podeGerenciar ? (
        <form
          className="flex gap-2"
          onSubmit={(evento) => {
            evento.preventDefault();
            adicionar(novo, null);
          }}
        >
          <Input
            value={novo}
            onChange={(evento) => setNovo(evento.target.value)}
            placeholder="Nova subtarefa"
            aria-label="Título da nova subtarefa"
          />
          <Button
            type="submit"
            variant="outline"
            disabled={salvando || novo.trim() === ""}
          >
            {salvando ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Plus aria-hidden />
            )}
            Adicionar
          </Button>
        </form>
      ) : null}

      {emAberto ? (
        <PainelDaSubtarefa
          subtarefa={emAberto}
          taskId={taskId}
          equipe={equipe}
          irmas={subtarefas}
          podeGerenciar={podeGerenciar}
          usuarioId={usuarioId}
          feriados={feriados}
          feriadosDoCliente={feriadosDoCliente}
          aoFechar={() => setAberta(null)}
        />
      ) : null}
    </section>
  );
}

function ItemArrastavel({
  id,
  podeArrastar,
  className,
  children,
}: {
  id: string;
  podeArrastar: boolean;
  className?: string;
  /** Recebe a alça já pronta, para a linha desenhá-la no lugar dela. */
  children: (alca: React.ReactNode) => React.ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !podeArrastar });

  const alca = podeArrastar ? (
    <button
      type="button"
      // `cursor-grab` e não `cursor-move`: o primeiro diz "isto se pega", que é
      // o gesto; o segundo é o cursor de janela.
      className="text-muted-foreground/50 hover:text-text-secondary -ml-1 cursor-grab touch-none rounded p-0.5 focus-visible:ring-1 focus-visible:outline-none active:cursor-grabbing"
      aria-label="Arrastar para reordenar"
      {...attributes}
      {...listeners}
    >
      <GripVertical aria-hidden className="size-4" />
    </button>
  ) : null;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      // `relative z-10` só enquanto arrasta: sem isso a linha em movimento
      // passa POR BAIXO das vizinhas, porque todas são irmãs no fluxo e a
      // ordem de pintura é a do DOM.
      className={cn(
        className,
        isDragging && "bg-card relative z-10 shadow-cartao",
      )}
    >
      {children(alca)}
    </li>
  );
}

function Linha({
  sub,
  alca,
  equipe,
  aoMudarResponsavel,
  aninhada = false,
  filhas,
  somaDasFilhas,
  podeGerenciar,
  souGestor,
  usuarioId,
  agoraDoServidor,
  entregaDaDemanda = false,
  aoAbrir,
  aoMudarStatus,
  aoAninhar,
  aoRemover,
}: {
  sub: SubtarefaDetalhada;
  /** A alça de arrastar, já pronta — null para quem não pode reordenar. */
  alca: React.ReactNode;
  equipe: Pessoa[];
  aoMudarResponsavel: (responsavelId: string | null) => void;
  aninhada?: boolean;
  filhas: number;
  somaDasFilhas: {
    real: number | null;
    estimado: number | null;
    concluidas: number;
  } | null;
  podeGerenciar: boolean;
  souGestor: boolean;
  usuarioId: string;
  agoraDoServidor: number;
  /** Esta é a etapa de entrega da demanda: a única com o atalho de envio. */
  entregaDaDemanda?: boolean;
  aoAbrir: () => void;
  aoMudarStatus: (destino: SubtaskStatus) => void;
  /** Null na sub-etapa: o terceiro nível é o último. */
  aoAninhar: (() => void) | null;
  aoRemover: () => void;
}) {
  const agrupadora = somaDasFilhas !== null;

  const seletorDeStatus =
    agrupadora ? (
      <SeletorDeStatusDaSubtarefa
        status={sub.status}
        podeEditar={false}
        aoMudar={() => {}}
        compacto
      />
    ) : (
      <SeletorDeStatusDaSubtarefa
        status={sub.status}
        podeEditar={podeGerenciar || fazASubtarefa(sub, usuarioId)}
        aoMudar={aoMudarStatus}
        compacto
      />
    );

  return (
    <LinhaDeTrabalho
      className={cn("p-3", aninhada && "pl-10")}
      antes={
        <>
          {alca}
          {aninhada ? (
            <CornerDownRight
              className="text-muted-foreground/50 size-4 shrink-0"
              aria-hidden
            />
          ) : null}
        </>
      }
      status={seletorDeStatus}
      nome={
        /* O `truncate` vai no BOTÃO, não num `<span>` dentro dele: num
           elemento inline as três propriedades não recortam nada, então o
           título era cortado sem reticências. */
        <button
          type="button"
          className="hover:text-accent-strong block max-w-full truncate text-left text-sm font-medium"
          onClick={aoAbrir}
        >
          {sub.titulo}
        </button>
      }
      /* A AGRUPADORA NÃO TEM PRIORIDADE NEM PRAZO, e a ausência é a regra da
         0022: no instante em que ela ganha a primeira filha, o responsável, o
         prazo e o relógio passam a ser de cada uma delas. O que ela tem a
         dizer sobre tempo é a soma, e ela vai nos extras. */
      prioridade={
        agrupadora ? null : podeGerenciar || fazASubtarefa(sub, usuarioId) ? (
          <PrioridadeNoClique sub={sub} />
        ) : (
          <PriorityBadge priority={sub.prioridade} />
        )
      }
      vencimento={
        agrupadora ||
        !sub.prazo ? null /* DateBadge é para prazo a vencer. Etapa concluída
             mostra a data crua, senão o passado apareceria em vermelho como
             se fosse atraso. */ : sub.status === "concluida" ? (
          <span className="text-muted-foreground text-xs tabular-nums">
            {format(parseISO(sub.prazo), "dd/MM/yy", { locale: ptBR })}
          </span>
        ) : (
          // O INÍCIO VAI JUNTO (pedido do usuário): a etapa de dois dias
          // aparecia só com o prazo, como se fosse para fazer só no último.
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
      }
      extras={
        <>
          {agrupadora ? (
            <>
              {/* O que a agrupadora tem a dizer: quantas etapas ela junta, e a
                  soma do tempo delas. */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="text-text-secondary inline-flex cursor-help items-center gap-1 text-xs">
                    <Layers className="size-3.5" aria-hidden />
                    <span className="tabular-nums">
                      {somaDasFilhas.concluidas}/{filhas}
                    </span>
                  </span>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  Esta etapa agrupa {filhas} sub-etapa{filhas === 1 ? "" : "s"}{" "}
                  — o responsável, o prazo e o tempo são de cada uma delas. O
                  status daqui é calculado pelo andamento das filhas.
                </TooltipContent>
              </Tooltip>

              <span className="text-muted-foreground text-xs tabular-nums">
                {formatarMinutos(somaDasFilhas.real)} de{" "}
                {formatarMinutos(somaDasFilhas.estimado)}
              </span>
            </>
          ) : (
            <>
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

              <SeletorDeResponsavel
                valor={sub.responsavel_id}
                atual={sub.responsavel}
                equipe={equipe}
                aoMudar={aoMudarResponsavel}
                podeEditar={podeGerenciar}
                compacto
              />

              {sub.outrosResponsaveis.length > 0 ? (
                <UserAvatarGroup
                  users={sub.outrosResponsaveis.map((p) => ({
                    name: p.nome,
                    src: p.avatar_url,
                  }))}
                  max={2}
                  size="sm"
                />
              ) : null}

              {podeGerenciar && sub.responsavel_id ? (
                <MaisResponsaveis sub={sub} equipe={equipe} />
              ) : null}

              {/* O relógio à vista. Um cronômetro que ninguém vê é um número
                  que aparece pronto no diálogo de conclusão, sem a pessoa ter
                  como saber de onde veio — e sem reparar que esqueceu a etapa
                  em andamento de um dia para o outro. */}
              <Cronometro dados={sub} agoraDoServidor={agoraDoServidor} />

              <AcoesDaSubtarefa
                subtarefa={sub}
                usuarioId={usuarioId}
                souGestor={souGestor}
                podeEnviarAoCliente={podeGerenciar}
                entregaDaDemanda={entregaDaDemanda}
                rodadaPendenteId={
                  sub.rodadas.find((r) => r.status === "pendente")?.id ?? null
                }
              />
            </>
          )}

          {podeGerenciar && aoAninhar ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={`Adicionar sub-etapa em ${sub.titulo}`}
                  onClick={aoAninhar}
                >
                  <CornerDownRight aria-hidden />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Desdobrar em sub-etapas</TooltipContent>
            </Tooltip>
          ) : null}

          {podeGerenciar ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={`Remover ${sub.titulo}`}
              onClick={aoRemover}
            >
              <Trash2 aria-hidden />
            </Button>
          ) : null}
        </>
      }
    />
  );
}

function somar(
  subtarefas: SubtarefaDetalhada[],
  campo: "tempo_real_minutos" | "estimativa_minutos",
): number | null {
  const valores = subtarefas
    .map((s) => s[campo])
    .filter((v): v is number => v !== null);
  return valores.length === 0
    ? null
    : valores.reduce((total, v) => total + v, 0);
}

function MaisResponsaveis({
  sub,
  equipe,
}: {
  sub: SubtarefaDetalhada;
  equipe: Pessoa[];
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const dentro = new Set(sub.outrosResponsaveis.map((p) => p.id));

  function mudar(usuarioId: string) {
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        mudarResponsavelExtra(sub.id, sub.task_id, usuarioId, !dentro.has(usuarioId)),
      );
      if (!resultado.ok) toast.error(resultado.error);
      else router.refresh();
    });
  }

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={pendente}
              aria-label={`Mais responsáveis em ${sub.titulo}`}
            >
              <Plus aria-hidden />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Mais um responsável nesta etapa</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="max-h-72 overflow-y-auto">
        {equipe
          .filter((pessoa) => pessoa.id !== sub.responsavel_id)
          .map((pessoa) => (
            <DropdownMenuItem
              key={pessoa.id}
              // Não fecha a cada clique: dá para marcar duas pessoas seguidas.
              onSelect={(e) => {
                e.preventDefault();
                mudar(pessoa.id);
              }}
            >
              <UserAvatar name={pessoa.nome} src={pessoa.avatar_url} size="xs" tooltip={false} />
              <span className="flex-1">{pessoa.nome}</span>
              {dentro.has(pessoa.id) ? (
                <span className="text-action text-xs font-bold">na etapa</span>
              ) : null}
            </DropdownMenuItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PrioridadeNoClique({ sub }: { sub: SubtarefaDetalhada }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();

  function mudar(prioridade: SubtarefaDetalhada["prioridade"]) {
    if (prioridade === sub.prioridade) return;
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        atualizarSubtarefa(sub.id, sub.task_id, { prioridade }),
      );
      if (!resultado.ok) toast.error(resultado.error);
      else router.refresh();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={pendente}
        aria-label="Mudar a prioridade"
        className="cursor-pointer rounded-md"
      >
        <PriorityBadge priority={sub.prioridade} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {PRIORIDADES_DISPONIVEIS.map((p) => (
          <DropdownMenuItem key={p} onSelect={() => mudar(p)}>
            <PriorityBadge priority={p} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
