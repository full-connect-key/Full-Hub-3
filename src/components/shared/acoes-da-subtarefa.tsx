"use client";

import { concluirFaseDoMes } from "@/app/(interno)/painel/social-media/acoes";
import { usePodeEnviarAoCliente } from "@/components/shared/quem-envia-ao-cliente";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Loader2, Pause, Play } from "lucide-react";
import { toast } from "sonner";

import {
  BotaoDeDecisao,
  ConteudoDaDecisao,
} from "@/components/shared/botao-de-decisao";
import { DialogoDeTempo } from "@/components/shared/dialogo-de-tempo";
import { EnvioAoCliente } from "@/components/shared/envio-ao-cliente";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { chamarAcao } from "@/lib/acoes/cliente";
import { DECISAO_DA_ACAO, type Decisao } from "@/lib/aprovacoes/decisoes";
import { daSubtarefa } from "@/lib/aprovacoes/conteudo";
import {
  formatarMinutos,
  medidaSuspeita,
  minutosMedidos,
  HORAS_ATE_DESCONFIAR,
} from "@/lib/dominio/tempo";
import {
  acoesDaSubtarefa,
  DESTINO_DA_ACAO,
  type IdDeAcao,
} from "@/lib/tasks/state-machine";
import type {
  SubtaskStatus,
  TipoAprovacao,
} from "@/lib/supabase/database.types";

import {
  aprovarInterna,
  entregarPorFora,
  enviarConcluidaAoAtendimento,
  enviarParaAprovacao,
  enviarParaCliente,
  solicitarAjustesInterna,
} from "@/app/(interno)/painel/gestao-tasks/acoes-de-aprovacao";
import {
  moverSubtarefa,
  pausarCronometro,
} from "@/app/(interno)/painel/gestao-tasks/acoes-de-itens";

export type SubtarefaParaAcao = {
  id: string;
  task_id: string;
  titulo: string;
  status: SubtaskStatus;
  responsavel_id: string | null;
  requer_aprovacao: boolean;
  tipo_aprovacao: TipoAprovacao | null;
  estimativa_minutos: number | null;
  tempo_medido_segundos?: number;
  andando_desde?: string | null;
  dependenciasAbertas: string[];
  rodadaPendente: boolean;
  avalInterno: boolean;
  avalFinal: boolean;
  enviadaAoCliente: boolean;
  social_papel?: string | null;
};

export function AcoesDaSubtarefa({
  subtarefa,
  usuarioId,
  souGestor,
  souDaEquipe,
  podeEnviarAoCliente,
  entregaDaDemanda,
  rodadaPendenteId,
  tamanho = "sm",
  aoMudar,
}: {
  subtarefa: SubtarefaParaAcao;
  usuarioId: string;
  souGestor: boolean;
  /** `is_atendimento()` perguntado ao banco pela tela (Atendimento ou gestão). */
  podeEnviarAoCliente?: boolean;
  /** Esta é a etapa de entrega da demanda (só a tela da demanda sabe). */
  entregaDaDemanda?: boolean;
  souDaEquipe?: boolean;
  /** A rodada que espera decisão, para aprovar ou pedir ajustes. */
  rodadaPendenteId?: string | null;
  tamanho?: "sm" | "default";
  aoMudar?: () => void;
}) {
  const router = useRouter();
  const [executando, iniciar] = useTransition();

  // O medido é calculado no CLIQUE, não no render: ler `Date.now()` durante
  // o render faria o HTML do servidor divergir do que o navegador monta. Num
  // manipulador de evento não há esse risco — e é o instante certo, porque é
  // quando a contagem para.
  const [pedindoTempo, setPedindoTempo] = useState(false);
  const [medido, setMedido] = useState<number | null>(null);
  const [pedindoMotivo, setPedindoMotivo] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [confirmando, setConfirmando] = useState<null | "enviar_aprovacao">(
    null,
  );
  // O ENVIO AO CLIENTE SAIU DO DIÁLOGO DE CONFIRMAÇÃO (0128), e é por isso que
  // `confirmando` ficou com um valor só: aquele diálogo pergunta "tem
  // certeza?", e este pede três coisas — o responsável, a mensagem, e mostra
  // a empresa. Dois diálogos para a mesma ação seriam dois lugares a divergir.
  const [enviandoAoCliente, setEnviandoAoCliente] = useState(false);

  const daPagina = usePodeEnviarAoCliente();
  const acoes = acoesDaSubtarefa({
    status: subtarefa.status,
    requerAprovacao: subtarefa.requer_aprovacao,
    tipoAprovacao: subtarefa.tipo_aprovacao,
    souOResponsavel: subtarefa.responsavel_id === usuarioId,
    souGestor,
    souDaEquipe,
    podeEnviarAoCliente: podeEnviarAoCliente ?? daPagina ?? undefined,
    entregaDaDemanda,
    dependenciasAbertas: subtarefa.dependenciasAbertas,
    rodadaPendente: subtarefa.rodadaPendente,
    avalInterno: subtarefa.avalInterno,
    avalFinal: subtarefa.avalFinal,
    enviadaAoCliente: subtarefa.enviadaAoCliente,
    faseDeSocial: Boolean(subtarefa.social_papel),
    faseDeEntrega: subtarefa.social_papel === "entrega",
  });

  if (acoes.length === 0) return null;

  const soAtalho = acoes.every((a) => !a.principal);
  const principal = soAtalho
    ? null
    : (acoes.find((a) => a.principal) ?? acoes[0]);
  const secundarias = acoes.filter((a) => a !== principal);

  function terminar(resultado: {
    ok: boolean;
    mensagem?: string;
    error?: string;
  }) {
    if (!resultado.ok) {
      toast.error(resultado.error ?? "Não foi possível.");
      return false;
    }
    toast.success(resultado.mensagem ?? "Pronto.");
    aoMudar?.();
    router.refresh();
    return true;
  }

  function mover(destino: SubtaskStatus, minutos?: number | null) {
    iniciar(async () => {
      terminar(
        await chamarAcao(() =>
          moverSubtarefa(subtarefa.id, subtarefa.task_id, destino, minutos),
        ),
      );
    });
  }

  function executar(id: IdDeAcao) {
    switch (id) {
      case "concluir": {
        // NA FASE DO MÊS, CONCLUIR MARCA AS CAIXINHAS DE TODOS OS POSTS, e a
        // fase fecha sozinha pelo gatilho das caixinhas.
        if (subtarefa.social_papel) {
          void (async () => {
            const r = await chamarAcao(() => concluirFaseDoMes(subtarefa.id));
            if (r.ok) {
              toast.success(r.mensagem);
              aoMudar?.();
              router.refresh();
            }
          })();
          return;
        }
        const doRelogio = medidoAteAgora(subtarefa);
        setMedido(doRelogio > 0 ? doRelogio : null);
        setPedindoTempo(true);
        return;
      }
      case "enviar_aprovacao":
        setConfirmando("enviar_aprovacao");
        return;
      case "enviar_cliente":
        setEnviandoAoCliente(true);
        return;
      case "entregar_por_fora":
        if (
          !window.confirm(
            "Entregar por fora do portal? A etapa deixa de pedir a aprovação do cliente e é concluída.",
          )
        )
          return;
        iniciar(async () => {
          terminar(await chamarAcao(() => entregarPorFora(subtarefa.id)));
        });
        return;
      case "enviar_ao_atendimento":
        iniciar(async () => {
          terminar(
            await chamarAcao(() => enviarConcluidaAoAtendimento(subtarefa.id)),
          );
        });
        return;
      case "solicitar_ajustes":
        setMotivo("");
        setPedindoMotivo(true);
        return;
      case "aprovar":
        if (!rodadaPendenteId) {
          toast.error(
            "Esta rodada não está mais esperando decisão. Atualize a tela.",
          );
          return;
        }
        iniciar(async () => {
          const aprovou = terminar(
            await chamarAcao(() => aprovarInterna(rodadaPendenteId)),
          );
          // O AVAL DA GESTÃO JÁ ABRE O ENVIO. Sem isto o material ficava
          // parado entre os dois cliques: aprovado por dentro, e ninguém
          // lembrava do "Enviar ao cliente" (relato do usuário).
          if (
            aprovou &&
            (souGestor || (podeEnviarAoCliente ?? daPagina) === true) &&
            subtarefa.tipo_aprovacao === "cliente"
          ) {
            setEnviandoAoCliente(true);
          }
        });
        return;
      default: {
        const destino = DESTINO_DA_ACAO[id];
        if (destino) mover(destino);
      }
    }
  }

  return (
    <>
      <div className="flex items-center gap-1">
        {/* PAUSAR SÓ O TEMPO (0210): a etapa continua em andamento. Pausado é
            "em andamento sem relógio correndo". */}
        {subtarefa.status === "em_andamento" &&
        subtarefa.andando_desde !== undefined ? (
          <Button
            variant="outline"
            size={tamanho === "default" ? "default" : "sm"}
            disabled={executando}
            title={
              subtarefa.andando_desde
                ? "Pausar o cronômetro"
                : "Retomar o cronômetro"
            }
            onClick={async () => {
              const pausar = !!subtarefa.andando_desde;
              const r = await chamarAcao(() =>
                pausarCronometro(subtarefa.id, pausar),
              );
              if (r.ok) {
                toast.success(r.mensagem);
                aoMudar?.();
                router.refresh();
              }
            }}
          >
            {subtarefa.andando_desde ? (
              <Pause aria-hidden className="size-4" />
            ) : (
              <Play aria-hidden className="size-4" />
            )}
            {subtarefa.andando_desde ? "Pausar" : "Retomar"}
          </Button>
        ) : null}
        {principal ? (
          <BotaoComMotivo
            rotulo={principal.rotulo}
            decisao={DECISAO_DA_ACAO[principal.id]}
            desabilitado={principal.desabilitada || executando}
            motivo={principal.motivo}
            carregando={executando}
            tamanho={tamanho}
            aoClicar={() => executar(principal.id)}
          />
        ) : null}

        {secundarias.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Mais ações"
              >
                <ChevronDown aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {secundarias.map((acao) => {
                const decisao = DECISAO_DA_ACAO[acao.id];
                return (
                  <DropdownMenuItem
                    key={acao.id}
                    disabled={acao.desabilitada || executando}
                    onSelect={() => executar(acao.id)}
                  >
                    {decisao ? (
                      <ConteudoDaDecisao
                        decisao={decisao}
                        rotulo={acao.rotulo}
                      />
                    ) : (
                      acao.rotulo
                    )}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      <DialogoDeTempo
        aberto={pedindoTempo}
        aoFechar={() => setPedindoTempo(false)}
        titulo={`Concluir "${subtarefa.titulo}"`}
        sugestao={medido ?? subtarefa.estimativa_minutos}
        origemDaSugestao={origemDoNumero(medido, subtarefa.estimativa_minutos)}
        alerta={
          medidaSuspeita(medido)
            ? `O relógio contou mais de ${HORAS_ATE_DESCONFIAR}h nesta etapa. Se a subtarefa ficou em andamento de um dia para o outro, o número inclui esse tempo — corrija antes de confirmar.`
            : undefined
        }
        aoConcluir={async (minutos) => {
          const resultado = await chamarAcao(() =>
            moverSubtarefa(
              subtarefa.id,
              subtarefa.task_id,
              "concluida",
              minutos,
            ),
          );
          return terminar(resultado);
        }}
      />

      {/* Pedir ajustes sem dizer o que ajustar não ajuda ninguém — e o banco
          recusa a rodada sem comentário, então o campo é obrigatório aqui. */}
      <Dialog
        open={pedindoMotivo}
        onOpenChange={(aberto) => !aberto && setPedindoMotivo(false)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>O que precisa ser ajustado?</DialogTitle>
            <DialogDescription>
              O texto vai para quem produziu, junto com a rodada. É o que ele
              vai ler para saber o que refazer.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            autoFocus
            rows={4}
            value={motivo}
            onChange={(evento) => setMotivo(evento.target.value)}
            placeholder="Trocar a cor do fundo para o azul da marca."
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPedindoMotivo(false)}>
              Cancelar
            </Button>
            <BotaoDeDecisao
              decisao="ajustar"
              rotulo="Enviar pedido"
              carregando={executando}
              disabled={motivo.trim().length === 0}
              onClick={() => {
                if (!rodadaPendenteId) return;
                iniciar(async () => {
                  const ok = terminar(
                    await chamarAcao(() =>
                      solicitarAjustesInterna(rodadaPendenteId, motivo),
                    ),
                  );
                  if (ok) setPedindoMotivo(false);
                });
              }}
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmando !== null}
        onOpenChange={(aberto) => !aberto && setConfirmando(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pedir aval interno</DialogTitle>
            <DialogDescription>
              Abre uma rodada de aval interno. Enquanto ela estiver aberta, a
              subtarefa fica esperando a decisão.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-between">
            <Button
              variant="ghost"
              disabled={executando}
              onClick={() =>
                iniciar(async () => {
                  const ok = terminar(
                    await chamarAcao(() =>
                      enviarParaAprovacao(subtarefa.id, { semArquivo: true }),
                    ),
                  );
                  if (ok) setConfirmando(null);
                })
              }
            >
              Esta etapa não gera arquivo
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setConfirmando(null)}>
                Cancelar
              </Button>
              <Button
                disabled={executando}
                onClick={() =>
                  iniciar(async () => {
                    const ok = terminar(
                      await chamarAcao(() => enviarParaAprovacao(subtarefa.id)),
                    );
                    if (ok) setConfirmando(null);
                  })
                }
              >
                {executando ? <Loader2 className="animate-spin" /> : null}
                Enviar
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EnvioAoCliente
        conteudo={daSubtarefa(subtarefa.id)}
        aberto={enviandoAoCliente}
        aoFechar={() => setEnviandoAoCliente(false)}
        oQueE="A entrega"
        aoEnviar={async (escolhido) =>
          terminar(
            await chamarAcao(() => enviarParaCliente(subtarefa.id, escolhido)),
          )
        }
        aoEntregarPorFora={async () =>
          terminar(await chamarAcao(() => entregarPorFora(subtarefa.id)))
        }
      />
    </>
  );
}

function BotaoComMotivo({
  rotulo,
  decisao,
  motivo,
  desabilitado,
  carregando,
  tamanho,
  aoClicar,
}: {
  rotulo: string;
  decisao?: Decisao;
  motivo?: string;
  desabilitado: boolean;
  carregando: boolean;
  tamanho: "sm" | "default";
  aoClicar: () => void;
}) {
  const botao = decisao ? (
    // O RÓTULO VEM DA MÁQUINA DE ESTADOS e não do mapa, embora hoje os dois
    // digam a mesma palavra — e eles dizem porque a máquina LÊ o mapa desde
    // esta entrega. Passá-lo aqui mantém o botão dizendo o que a máquina
    // decidiu, que é quem sabe qual ação esta pessoa tem neste estado.
    <BotaoDeDecisao
      decisao={decisao}
      rotulo={rotulo}
      size={tamanho}
      carregando={carregando}
      disabled={desabilitado}
      onClick={aoClicar}
    />
  ) : (
    <Button size={tamanho} disabled={desabilitado} onClick={aoClicar}>
      {carregando ? <Loader2 className="animate-spin" /> : null}
      {rotulo}
    </Button>
  );

  if (!motivo) return botao;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">{botao}</span>
      </TooltipTrigger>
      <TooltipContent>{motivo}</TooltipContent>
    </Tooltip>
  );
}

function medidoAteAgora(subtarefa: SubtarefaParaAcao): number {
  return minutosMedidos(
    {
      tempo_medido_segundos: subtarefa.tempo_medido_segundos ?? 0,
      andando_desde: subtarefa.andando_desde ?? null,
    },
    Date.now(),
  );
}

function origemDoNumero(
  medido: number | null,
  estimativa: number | null,
): string | undefined {
  if (medido !== null) {
    const comparacao =
      estimativa !== null
        ? ` A estimativa era ${formatarMinutos(estimativa)}.`
        : "";
    return `Medido pelo cronômetro, que corre enquanto a etapa está em andamento.${comparacao}`;
  }
  if (estimativa !== null)
    return "Sugerido pela estimativa da subtarefa — o cronômetro não contou nada nesta etapa.";
  return undefined;
}
