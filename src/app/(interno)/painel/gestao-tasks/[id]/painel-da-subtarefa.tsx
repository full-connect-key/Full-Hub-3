"use client";

import { OpcaoDePessoa } from "@/components/shared/opcao-de-pessoa";
import { AbrirAjuste } from "./abrir-ajuste";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ExternalLink,
  Link2,
  Loader2,
  Lock,
  Paperclip,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import type { JSONContent } from "@tiptap/react";

import { AvisoDeFeriado } from "@/components/shared/aviso-de-feriado";
import { EditorRico, VisualizadorRico } from "@/components/shared/editor-rico-tardio";
import { EnviarArquivos } from "@/components/shared/enviar-arquivos";
import { FaixaDeDisponibilidade } from "@/components/shared/faixa-de-disponibilidade";
import { SeletorDeResponsavel } from "@/components/shared/seletor-de-responsavel";
import { SeletorDeStatusDaSubtarefa } from "@/components/shared/seletor-de-status";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NomeEditavel } from "@/components/shared/nome-editavel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { chamarAcao } from "@/lib/acoes/cliente";
import { FAMILIAS } from "@/lib/dominio/arquivos";
import {
  fazASubtarefa,
  PRIORIDADES,
  ROTULOS_DE_PRIORIDADE,
} from "@/lib/dominio/tasks";
import {
  AJUDA_DE_TEMPO,
  formatarMinutos,
  tempoParaCampo,
} from "@/lib/dominio/tempo";
import { ROTULO_DA_APROVACAO } from "@/lib/tasks/state-machine";
import type { Pessoa, SubtarefaDetalhada } from "@/lib/dados/tasks";
import { HistoricoDeAprovacoes } from "@/components/shared/historico-de-aprovacoes";
import { comoHistorico, daSubtarefa } from "@/lib/aprovacoes/conteudo";
import type { EntregaDetalhada } from "@/lib/dados/tasks";
import type { SubtaskStatus } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

import {
  anexarEntrega,
  atualizarSubtarefa,
  comentarEntrega,
  mudarResponsavelExtra,
  buscarDisponibilidade,
  desvincularDependencia,
  moverSubtarefa,
  removerEntrega,
  vincularDependencia,
} from "../acoes-de-itens";

const SEM_VALOR = "__sem__";

export function PainelDaSubtarefa({
  subtarefa,
  taskId,
  equipe,
  irmas,
  podeGerenciar,
  usuarioId,
  feriados,
  feriadosDoCliente,
  aoFechar,
}: {
  subtarefa: SubtarefaDetalhada;
  taskId: string;
  equipe: Pessoa[];
  /** As outras subtarefas da mesma Task, para montar dependência. */
  irmas: SubtarefaDetalhada[];
  podeGerenciar: boolean;
  usuarioId: string;
  /** Os feriados, data → nome: o aviso dos dois campos de data. */
  feriados: Record<string, string>;
  /** Os feriados da conta desta demanda, quando ela tem uma. */
  feriadosDoCliente?: Record<string, string>;
  aoFechar: () => void;
}) {
  const router = useRouter();
  const [salvando, iniciar] = useTransition();
  const [link, setLink] = useState("");
  const [notaDoLink, setNotaDoLink] = useState("");

  const souOResponsavel = fazASubtarefa(subtarefa, usuarioId);
  const podeMexer = podeGerenciar || souOResponsavel;

  async function trocarAprovacao(valor: string) {
    const resultado = await chamarAcao(() =>
      atualizarSubtarefa(subtarefa.id, taskId, {
        requer_aprovacao: valor !== "nenhuma",
        tipo_aprovacao: valor === "nenhuma" ? null : valor,
      }),
    );
    if (!resultado.ok) {
      toast.error(resultado.error);
      return;
    }
    toast.success(
      valor === "cliente"
        ? "Esta etapa agora vai ao cliente: envie para aprovação quando a entrega estiver pronta."
        : "Aprovação da etapa atualizada.",
    );
    router.refresh();
  }

  function trocarStatus(destino: SubtaskStatus) {
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        moverSubtarefa(subtarefa.id, taskId, destino),
      );
      if (!resultado.ok) toast.error(resultado.error);
      else router.refresh();
    });
  }

  type Rascunho = {
    responsavel_id?: string | null;
    prioridade?: string;
    data_inicio?: string;
    prazo?: string;
    estimativa?: string;
  };
  const [rascunho, setRascunho] = useState<Rascunho>({});

  const briefing = useRef<{ json: JSONContent; texto: string } | null>(null);
  const [briefingMexido, setBriefingMexido] = useState(false);

  const mexidos = Object.keys(rascunho).length + (briefingMexido ? 1 : 0);

  function mexer(campos: Rascunho) {
    setRascunho((atual) => ({ ...atual, ...campos }));
  }

  function descartar() {
    setRascunho({});
    setBriefingMexido(false);
    briefing.current = null;
  }

  function oficializar() {
    if (mexidos === 0) return;
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        atualizarSubtarefa(subtarefa.id, taskId, {
          ...rascunho,
          ...(briefingMexido && briefing.current
            ? {
                descricao_rica: briefing.current.json,
                // O TEXTO VAZIO VIRA NULO, e o rico não: um documento do
                // TipTap sem nada dentro ainda é um parágrafo vazio, e
                // guardá-lo é guardar o formato do nada. O que decide se há
                // briefing é o texto.
                descricao_texto: briefing.current.texto.trim() || null,
              }
            : {}),
        }),
      );
      if (!resultado.ok) {
        // O RASCUNHO FICA NA TELA quando o banco recusa, e é a regra desta
        // casa: o valor que falhou continua à vista para ser corrigido, em vez
        // de a tela voltar ao antigo e a pessoa redigitar o que ela já havia
        // escrito. É a decisão de `NomeEditavel`.
        toast.error(resultado.error);
        return;
      }
      descartar();
      toast.success(resultado.mensagem);
      router.refresh();
    });
  }

  /** O valor que o campo mostra: o rascunho quando há, o do banco quando não. */
  const valor = {
    responsavel_id:
      rascunho.responsavel_id !== undefined
        ? rascunho.responsavel_id
        : subtarefa.responsavel_id,
    prioridade: rascunho.prioridade ?? subtarefa.prioridade,
    data_inicio: rascunho.data_inicio ?? subtarefa.data_inicio ?? "",
    prazo: rascunho.prazo ?? subtarefa.prazo ?? "",
    estimativa:
      rascunho.estimativa ?? tempoParaCampo(subtarefa.estimativa_minutos),
  };

  const quemVaiReceber =
    valor.responsavel_id === null || valor.responsavel_id === undefined
      ? null
      : (equipe.find((pessoa) => pessoa.id === valor.responsavel_id) ??
        (subtarefa.responsavel?.id === valor.responsavel_id
          ? subtarefa.responsavel
          : null));

  function mudarExtra(usuarioId: string, entra: boolean) {
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        mudarResponsavelExtra(subtarefa.id, taskId, usuarioId, entra),
      );
      if (!resultado.ok) toast.error(resultado.error);
      else router.refresh();
    });
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent
        className="max-h-[85vh] gap-0 overflow-y-auto p-0 sm:max-w-3xl"
        onOpenAutoFocus={(evento) => {
          evento.preventDefault();
          (evento.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        <DialogHeader className="px-4 pt-4 pr-12">
          <DialogTitle className="sr-only">
            {subtarefa.titulo || "Etapa sem nome"}
          </DialogTitle>
          <NomeEditavel
            valor={subtarefa.titulo}
            podeEditar={podeMexer}
            rotulo="Nome da etapa"
            placeholder="Nome da etapa"
            className="text-lg font-semibold md:text-lg"
            comoTexto={(texto) => (
              <p className="px-2 py-1 text-lg font-semibold text-balance">
                {texto}
              </p>
            )}
            aoGravar={async (novo) => {
              const resultado = await chamarAcao(() =>
                atualizarSubtarefa(subtarefa.id, taskId, { titulo: novo }),
              );
              if (!resultado.ok) {
                toast.error(resultado.error);
                return resultado.error;
              }
              router.refresh();
              return null;
            }}
          />
          <DialogDescription className="flex flex-wrap items-center gap-2 px-2">
            {/* O SELO É O SELETOR, como na linha do detalhe da Task. Era um
                selo morto com um botão "Iniciar" logo abaixo dizendo a mesma
                coisa por outro caminho — dois controles para um andamento só,
                um deles ocupando uma linha inteira do painel. */}
            <SeletorDeStatusDaSubtarefa
              status={subtarefa.status}
              podeEditar={podeMexer}
              aoMudar={trocarStatus}
              compacto
            />
            {/* A APROVAÇÃO SE ESCOLHE AQUI. A etapa criada pelo campo "Nova
                subtarefa" nasce sem aprovação, e não havia onde ligá-la: os
                arquivos da entrega ficavam só para baixar, sem caminho até o
                cliente. `atualizarSubtarefa` grava o par desde sempre. */}
            {podeGerenciar ? (
              <Select
                value={
                  subtarefa.requer_aprovacao
                    ? (subtarefa.tipo_aprovacao ?? "interna")
                    : "nenhuma"
                }
                onValueChange={trocarAprovacao}
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Aprovação desta etapa"
                  className="bg-card w-auto"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nenhuma">Sem aprovação</SelectItem>
                  <SelectItem value="interna">Aprovação interna</SelectItem>
                  <SelectItem value="cliente">Aprovação do cliente</SelectItem>
                </SelectContent>
              </Select>
            ) : subtarefa.requer_aprovacao ? (
              <Badge variant="outline" className="gap-1">
                <Lock className="size-3" aria-hidden />
                Requer aprovação:{" "}
                {ROTULO_DA_APROVACAO[subtarefa.tipo_aprovacao ?? "interna"]}
              </Badge>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 px-4 pb-6">
          {/* O PEDIDO DE AJUSTE VIRA UMA V2 — só aparece na etapa que está em
              ajustes, e para quem tria (Atendimento ou gestão). */}
          {subtarefa.status === "em_ajustes" && podeGerenciar ? (
            <AbrirAjuste
              subtaskId={subtarefa.id}
              equipe={equipe}
              responsavelAtual={subtarefa.responsavel_id}
              aoAbrir={aoFechar}
            />
          ) : null}

          {subtarefa.dependenciasAbertas.length > 0 ? (
            <p className="bg-warning-soft text-warning border-transparent rounded-md border px-3 py-2 text-sm">
              Aguardando: {subtarefa.dependenciasAbertas.join(", ")}. Enquanto
              isso, ela não inicia.
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Responsável">
              <SeletorDeResponsavel
                valor={valor.responsavel_id}
                /* Como na linha: `equipe` é quem está ativo, e quem responde
                   por esta etapa pode não estar nela. */
                atual={subtarefa.responsavel}
                equipe={equipe}
                aoMudar={(quem) => mexer({ responsavel_id: quem })}
                podeEditar={podeGerenciar}
              />

              {subtarefa.outrosResponsaveis.length > 0 ? (
                <ul className="mt-2 space-y-1.5">
                  {subtarefa.outrosResponsaveis.map((pessoa) => (
                    <li
                      key={pessoa.id}
                      className="flex items-center gap-2 text-sm"
                    >
                      <UserAvatar
                        name={pessoa.nome}
                        src={pessoa.avatar_url}
                        size="sm"
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {pessoa.nome}
                      </span>
                      {podeGerenciar ? (
                        <button
                          type="button"
                          onClick={() => mudarExtra(pessoa.id, false)}
                          className="text-text-muted hover:text-danger shrink-0 transition-colors"
                          aria-label={`Tirar ${pessoa.nome} desta etapa`}
                        >
                          <X aria-hidden className="size-4" />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}

              {podeGerenciar && subtarefa.responsavel_id ? (
                <Select
                  value={SEM_VALOR}
                  onValueChange={(valor) => mudarExtra(valor, true)}
                >
                  <SelectTrigger
                    aria-label="Acrescentar outra pessoa a esta etapa"
                    className="mt-2 w-full"
                  >
                    <span className="text-text-muted inline-flex items-center gap-1.5 text-sm">
                      <Plus aria-hidden className="size-4" />
                      Mais alguém nesta etapa
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {equipe
                      .filter(
                        (pessoa) =>
                          pessoa.id !== subtarefa.responsavel_id &&
                          !subtarefa.outrosResponsaveis.some(
                            (o) => o.id === pessoa.id,
                          ),
                      )
                      .map((pessoa) => (
                        <SelectItem key={pessoa.id} value={pessoa.id}>
                          <OpcaoDePessoa pessoa={pessoa} />
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              ) : null}
            </Campo>

            <Campo rotulo="Prioridade">
              {podeGerenciar ? (
                <Select
                  value={valor.prioridade}
                  onValueChange={(escolhida) =>
                    mexer({ prioridade: escolhida })
                  }
                >
                  <SelectTrigger aria-label="Prioridade" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORIDADES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {ROTULOS_DE_PRIORIDADE[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="text-sm">
                  {ROTULOS_DE_PRIORIDADE[subtarefa.prioridade]}
                </span>
              )}
            </Campo>

            <Campo rotulo="Início">
              {podeGerenciar ? (
                /* CONTROLADO e não `defaultValue`: com o rascunho, Descartar
                   precisa devolver o campo ao valor do banco — e um input
                   não controlado ficaria mostrando o que a pessoa digitou
                   depois de a tela já ter desistido dele. */
                <>
                  <Input
                    type="date"
                    aria-label="Data de início da etapa"
                    value={valor.data_inicio}
                    onChange={(evento) =>
                      mexer({ data_inicio: evento.target.value })
                    }
                  />
                  <AvisoDeFeriado
                    data={valor.data_inicio}
                    feriados={feriados}
                    feriadosDoCliente={feriadosDoCliente}
                  />
                </>
              ) : (
                <span className="text-sm">
                  {subtarefa.data_inicio
                    ? format(parseISO(subtarefa.data_inicio), "dd/MM/yyyy", {
                        locale: ptBR,
                      })
                    : "—"}
                </span>
              )}
            </Campo>

            <Campo rotulo="Prazo">
              {podeGerenciar ? (
                <>
                  <Input
                    type="date"
                    aria-label="Prazo da etapa"
                    value={valor.prazo}
                    onChange={(evento) => mexer({ prazo: evento.target.value })}
                  />
                  <AvisoDeFeriado
                    data={valor.prazo}
                    feriados={feriados}
                    feriadosDoCliente={feriadosDoCliente}
                  />
                </>
              ) : (
                <span className="text-sm">
                  {subtarefa.prazo
                    ? format(parseISO(subtarefa.prazo), "dd/MM/yyyy", {
                        locale: ptBR,
                      })
                    : "—"}
                </span>
              )}
            </Campo>
          </div>

          {podeGerenciar && quemVaiReceber ? (
            <FaixaDeDisponibilidade
              userId={quemVaiReceber.id}
              nome={quemVaiReceber.nome}
              /* ELA MOSTRA O RASCUNHO, e não o que está no banco: quem
                 acabou de escrever uma data no campo ao lado precisa ver a
                 faixa pintada nela, senão as duas metades da mesma decisão
                 discordariam a dois centímetros de distância. */
              inicio={valor.data_inicio || null}
              fim={valor.prazo || null}
              aoEscolher={(de: string, ate: string | null) =>
                mexer({ data_inicio: de, prazo: ate ?? de })
              }
              rotuloDoClique="Clique num dia para abrir o período e noutro para fechar. O Salvar grava."
              buscar={buscarDisponibilidade}
            />
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Estimativa">
              {podeMexer ? (
                <Input
                  value={valor.estimativa}
                  placeholder="2h30"
                  // O rotulo do Campo e texto solto, nao um <label for>: sem isto o
                  // unico nome do campo seria o title, que so existe para quem
                  // tem mouse e paira sobre ele.
                  aria-label="Estimativa"
                  title={AJUDA_DE_TEMPO}
                  onChange={(evento) =>
                    mexer({ estimativa: evento.target.value })
                  }
                />
              ) : (
                <span className="text-sm">
                  {formatarMinutos(subtarefa.estimativa_minutos)}
                </span>
              )}
            </Campo>
          </div>

          {subtarefa.tempo_real_minutos !== null ? (
            <p className="text-muted-foreground text-xs">
              Tempo real registrado:{" "}
              {formatarMinutos(subtarefa.tempo_real_minutos)}.
            </p>
          ) : null}

          <Separator />

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Briefing</h3>
            {podeMexer ? (
              <EditorRico
                conteudo={
                  (subtarefa.descricao_rica as JSONContent | null) ?? null
                }
                placeholder="O que precisa ser feito nesta etapa…"
                onChange={(dados) => {
                  briefing.current = dados;
                  if (!briefingMexido) setBriefingMexido(true);
                }}
              />
            ) : subtarefa.descricao_rica ? (
              <div className="bg-card rounded-lg border p-4">
                <VisualizadorRico
                  conteudo={subtarefa.descricao_rica as JSONContent}
                />
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">Sem briefing.</p>
            )}
          </section>

          {podeGerenciar ? (
            <div
              className={cn(
                "flex flex-wrap items-center justify-end gap-2",
                mexidos > 0 &&
                  "bg-card sticky bottom-0 -mx-4 border-t px-4 py-3",
              )}
            >
              {mexidos > 0 ? (
                <p className="text-warning mr-auto text-xs">
                  {mexidos} alteraç{mexidos === 1 ? "ão" : "ões"} por salvar.
                </p>
              ) : null}
              {mexidos > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={salvando}
                  onClick={descartar}
                >
                  Descartar
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                disabled={salvando || mexidos === 0}
                onClick={oficializar}
              >
                {salvando ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : null}
                Salvar
              </Button>
            </div>
          ) : null}

          <Separator />

          {/* Dependências ---------------------------------------------- */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Depende de</h3>
            {subtarefa.dependeDe.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Nada. Ela pode começar quando quiserem.
              </p>
            ) : (
              <ul className="space-y-1">
                {subtarefa.dependeDe.map((dep) => (
                  <li key={dep.id} className="flex items-center gap-2 text-sm">
                    <Link2
                      className="text-muted-foreground size-3.5"
                      aria-hidden
                    />
                    <span
                      className={
                        dep.status === "concluida"
                          ? "text-muted-foreground"
                          : ""
                      }
                    >
                      {dep.titulo}
                    </span>
                    <StatusBadge status={dep.status} />
                    {podeGerenciar ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        aria-label={`Desvincular ${dep.titulo}`}
                        onClick={() =>
                          iniciar(async () => {
                            const r = await chamarAcao(() =>
                              desvincularDependencia(
                                taskId,
                                subtarefa.id,
                                dep.id,
                              ),
                            );
                            if (!r.ok) toast.error(r.error);
                            else router.refresh();
                          })
                        }
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {podeGerenciar ? (
              <Select
                value={SEM_VALOR}
                onValueChange={(valor) =>
                  iniciar(async () => {
                    const r = await chamarAcao(() =>
                      vincularDependencia(taskId, subtarefa.id, valor),
                    );
                    if (!r.ok) toast.error(r.error);
                    else router.refresh();
                  })
                }
              >
                <SelectTrigger
                  className="w-full"
                  aria-label="Adicionar dependência"
                >
                  <SelectValue placeholder="Adicionar dependência…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_VALOR} disabled>
                    Adicionar dependência…
                  </SelectItem>
                  {irmas
                    .filter(
                      (i) =>
                        i.id !== subtarefa.id &&
                        !subtarefa.dependeDe.some((d) => d.id === i.id),
                    )
                    .map((i) => (
                      <SelectItem key={i.id} value={i.id}>
                        {i.titulo}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            ) : null}
          </section>

          <Separator />

          {/* Entregas -------------------------------------------------- */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Entregas</h3>
            {subtarefa.entregas.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Nada anexado ainda. É o que quem aprova vai olhar.
              </p>
            ) : (
              <ul className="space-y-1">
                {subtarefa.entregas.map((entrega) => (
                  <li key={entrega.id} className="space-y-1 text-sm">
                    <div className="flex items-center gap-2">
                      <Paperclip
                        className="text-muted-foreground size-3.5 shrink-0"
                        aria-hidden
                      />
                      {entrega.assinado ? (
                        <a
                          href={entrega.assinado}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:text-accent-strong min-w-0 flex-1 truncate underline-offset-2 hover:underline"
                        >
                          {entrega.nome ?? entrega.url}
                        </a>
                      ) : (
                        <span className="text-muted-foreground min-w-0 flex-1 truncate">
                          {entrega.nome ?? entrega.url}
                        </span>
                      )}
                      <ExternalLink
                        className="text-muted-foreground size-3 shrink-0"
                        aria-hidden
                      />
                      {podeMexer && entrega.approval_round_id === null ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          aria-label="Remover entrega"
                          onClick={() =>
                            iniciar(async () => {
                              const r = await chamarAcao(() =>
                                removerEntrega(entrega.id, taskId),
                              );
                              if (!r.ok) toast.error(r.error);
                              else router.refresh();
                            })
                          }
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      ) : null}
                    </div>

                    <ObservacaoDaEntrega
                      entrega={entrega}
                      taskId={taskId}
                      podeMexer={podeMexer}
                    />
                  </li>
                ))}
              </ul>
            )}

            {podeMexer ? (
              <div className="space-y-2">
                <EnviarArquivos
                  bucket="task-arquivos"
                  caminho={(arquivo, i) =>
                    `entregas/${subtarefa.id}/${Date.now()}-${i}-${arquivo.name}`
                  }
                  familias={FAMILIAS}
                  varios
                  rotulo="Anexar arquivos"
                  rotuloDoCampo="Arquivos da entrega"
                  desabilitado={salvando}
                  onPronto={(arquivos) => {
                    iniciar(async () => {
                      for (const arquivo of arquivos) {
                        const r = await chamarAcao(() =>
                          anexarEntrega(taskId, subtarefa.id, {
                            tipo: "arquivo",
                            url: arquivo.url,
                            nome: arquivo.nome,
                          }),
                        );
                        if (!r.ok) {
                          toast.error(r.error);
                          return;
                        }
                      }
                      router.refresh();
                    });
                  }}
                />

                <form
                  className="space-y-2"
                  onSubmit={(evento) => {
                    evento.preventDefault();
                    if (!link.trim()) return;
                    iniciar(async () => {
                      const r = await chamarAcao(() =>
                        anexarEntrega(taskId, subtarefa.id, {
                          tipo: "link",
                          url: link,
                          observacao: notaDoLink,
                        }),
                      );
                      if (!r.ok) toast.error(r.error);
                      else {
                        setLink("");
                        setNotaDoLink("");
                        router.refresh();
                      }
                    });
                  }}
                >
                  <Input
                    value={link}
                    onChange={(evento) => setLink(evento.target.value)}
                    placeholder="https://…"
                    aria-label="Link da entrega"
                  />
                  <Input
                    value={notaDoLink}
                    onChange={(evento) => setNotaDoLink(evento.target.value)}
                    placeholder="O que é este link? (opcional)"
                    aria-label="O que é este link"
                  />
                  <div className="flex justify-end">
                    <Button type="submit" variant="outline" disabled={salvando}>
                      {salvando ? <Loader2 className="animate-spin" /> : null}
                      Anexar
                    </Button>
                  </div>
                </form>
              </div>
            ) : null}
          </section>

          <Separator />

          {/* Rodadas de aprovação -------------------------------------- */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Rodadas de aprovação</h3>
            <HistoricoDeAprovacoes
              conteudo={daSubtarefa(subtarefa.id)}
              rodadas={comoHistorico(subtarefa.rodadas)}
              vazio={
                subtarefa.requer_aprovacao
                  ? "Nenhuma rodada ainda."
                  : "Esta subtarefa não passa por aprovação."
              }
            />
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Campo({
  rotulo,
  children,
}: {
  rotulo: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-muted-foreground text-xs">{rotulo}</Label>
      {children}
    </div>
  );
}

function ObservacaoDaEntrega({
  entrega,
  taskId,
  podeMexer,
}: {
  entrega: EntregaDetalhada;
  taskId: string;
  podeMexer: boolean;
}) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(entrega.observacao ?? "");
  const [salvando, iniciar] = useTransition();

  if (!editando) {
    if (entrega.observacao) {
      return (
        <p className="text-muted-foreground ps-5.5 text-xs">
          {entrega.observacao}
          {podeMexer ? (
            <button
              type="button"
              onClick={() => {
                setTexto(entrega.observacao ?? "");
                setEditando(true);
              }}
              className="hover:text-accent-strong ms-1.5 underline underline-offset-2"
            >
              editar
            </button>
          ) : null}
        </p>
      );
    }

    if (!podeMexer) return null;

    return (
      <button
        type="button"
        onClick={() => setEditando(true)}
        className="text-muted-foreground hover:text-accent-strong ps-5.5 text-xs underline underline-offset-2"
      >
        Dizer o que é este arquivo
      </button>
    );
  }

  return (
    <div className="ps-5.5 space-y-1.5">
      <Textarea
        value={texto}
        onChange={(evento) => setTexto(evento.target.value)}
        rows={2}
        placeholder="É este o arquivo certo? O que vai junto?"
        aria-label={`O que é ${entrega.nome ?? entrega.url}`}
        autoFocus
      />
      <p className="text-muted-foreground text-xs">
        É uma nota sobre o arquivo, para quem for olhar aqui dentro. O que você
        quiser dizer ao cliente vai no envio da aprovação.
      </p>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={salvando}
          onClick={() =>
            iniciar(async () => {
              const r = await chamarAcao(() =>
                comentarEntrega(entrega.id, taskId, texto),
              );
              if (!r.ok) toast.error(r.error);
              else {
                setEditando(false);
                router.refresh();
              }
            })
          }
        >
          {salvando ? <Loader2 className="animate-spin" /> : null}
          Salvar
        </Button>
        {/* CANCELAR DEVOLVE O TEXTO GRAVADO, e não o que está digitado: sem
            isso, reabrir o campo traria de volta o rascunho que a pessoa acabou
            de descartar. */}
        <Button
          size="sm"
          variant="ghost"
          disabled={salvando}
          onClick={() => {
            setTexto(entrega.observacao ?? "");
            setEditando(false);
          }}
        >
          Cancelar
        </Button>
      </div>
    </div>
  );
}
