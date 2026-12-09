"use client";

import { useState, useTransition } from "react";
import { Check, Lock, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { chamarAcao } from "@/lib/acoes/cliente";
import {
  andamentoDoMes,
  bloqueioDaCaixinha,
  caixinhaSeMarcaAMao,
  etapaDaVezDoPost,
  rotuloDoEnvio,
  type CaixinhaDoPost,
  type EtapaDoMes,
} from "@/lib/dominio/posts";
import { ROTULOS_DE_SUBTAREFA } from "@/lib/tasks/state-machine";
import { cn } from "@/lib/utils";

import { marcarPostNaEtapa, pedirAvalInterno } from "./acoes";

export function CorrenteDoPost({
  etapas,
  caixinhas,
  postId,
  aprovacoesDoCliente,
  avalPedido = false,
}: {
  /** O aval interno desta versão já foi pedido (ou dado). */
  avalPedido?: boolean;
  etapas: EtapaDoMes[];
  caixinhas: CaixinhaDoPost[];
  postId: string;
  aprovacoesDoCliente: number;
  quemSou: string;
  ehGestao: boolean;
}) {
  const [pendente, comecarTransicao] = useTransition();
  const [mexendo, setMexendo] = useState<string | null>(null);

  const vez = etapaDaVezDoPost(etapas, caixinhas, postId);
  const { concluidas, total } = andamentoDoMes(etapas);
  const marcado = new Map(
    caixinhas.filter((c) => c.postId === postId).map((c) => [c.etapaId, c]),
  );

  function marcar(etapa: EtapaDoMes, concluido: boolean) {
    setMexendo(etapa.id);
    comecarTransicao(async () => {
      const r = await chamarAcao(() =>
        marcarPostNaEtapa(postId, etapa.id, concluido),
      );
      setMexendo(null);
      if (r.ok) toast.success(r.mensagem);
      else toast.error(r.error);
    });
  }

  // O OK NA FASE QUE É A ENTREGA (em alguns fluxos, o próprio Layout) — pedido
  // do usuário: "o designer não consegue dar ok no layout". A caixinha dela
  // não se marca à mão (fecha quando o post vai ao cliente), então o OK do
  // designer é o passo seguinte: pedir o aval interno. Aprovado, o post segue
  // para o cliente sozinho, e aí a fase fecha.
  function darOk(etapa: EtapaDoMes) {
    setMexendo(etapa.id);
    comecarTransicao(async () => {
      const r = await chamarAcao(() => pedirAvalInterno(postId));
      setMexendo(null);
      if (r.ok) toast.success("OK dado. O aval interno foi pedido.");
      else toast.error(r.error);
    });
  }

  if (etapas.length === 0) return null;

  return (
    <section className="space-y-2" aria-labelledby="corrente-titulo">
      <div className="flex items-baseline justify-between gap-2">
        <h3
          id="corrente-titulo"
          className="text-text-secondary text-[11px] font-bold tracking-wider uppercase"
        >
          Corrente do mês
        </h3>
        {/* O ANDAMENTO AQUI É DO MÊS, e o rótulo diz isso. Sem a palavra, "2 de
            5 fases" numa tela de um post lia como o andamento desta peça — e
            quem contasse as caixinhas marcadas acharia outro número. */}
        <span className="text-text-muted text-xs tabular-nums">
          {concluidas} de {total} fases do mês
        </span>
      </div>

      {/* CADA ELO É UM CARTÃO SOLTO COM A CAIXA À ESQUERDA, e a caixa ocupa o
          lugar do ladrilho de ícone de antes: ali ele era decoração que
          repetia o status, e aqui é a única coisa desta tela sobre a qual
          alguém decide. */}
      <ol className="space-y-2">
        {etapas.map((etapa) => {
          const caixinha = marcado.get(etapa.id);
          const feito = caixinha?.concluido ?? false;
          const bloqueio = bloqueioDaCaixinha(
            etapa,
            etapas,
            caixinhas,
            postId,
            aprovacoesDoCliente,
          );
          const aMao = caixinhaSeMarcaAMao(etapa);
          // Toda a equipe marca (0179); a ordem da corrente continua valendo.
          const podeMarcar = aMao && !bloqueio;
          const eADaVez = vez?.id === etapa.id;

          return (
            <li
              key={etapa.id}
              className={cn(
                "rounded-card shadow-cartao border px-3 py-2.5 transition-colors",
                feito
                  ? "border-border bg-muted"
                  : eADaVez
                    ? "border-accent-strong bg-blue-soft"
                    : "border-border bg-surface-card",
              )}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {podeMarcar ? (
                  /* Checkbox nativo, como no resto do produto: o Radix traria
                     uma dependência inteira para um controle que o navegador
                     já faz bem, e `accent-brand` já o pinta com a cor da
                     marca. */
                  <input
                    type="checkbox"
                    className="accent-brand size-4 shrink-0"
                    checked={feito}
                    disabled={pendente && mexendo === etapa.id}
                    onChange={(e) => marcar(etapa, e.target.checked)}
                    aria-label={
                      feito
                        ? `Desmarcar este post em ${etapa.titulo}`
                        : `Marcar este post em ${etapa.titulo}`
                    }
                  />
                ) : !aMao && !bloqueio && !feito ? (
                  /* A FASE DE ENTREGA TEM O OK DE QUEM PRODUZIU: marcar pede o
                     aval interno. Marcada, ela fica marcada — o aval já saiu. */
                  <input
                    type="checkbox"
                    className="accent-brand size-4 shrink-0"
                    checked={avalPedido}
                    disabled={avalPedido || (pendente && mexendo === etapa.id)}
                    onChange={() => darOk(etapa)}
                    aria-label={
                      avalPedido
                        ? `OK dado neste post em ${etapa.titulo}`
                        : `Dar OK neste post em ${etapa.titulo}`
                    }
                  />
                ) : (
                  /* SEM A CAIXA DESLIGADA, e isto é regra deste produto: uma
                     caixa cinza não diz por quê. O que entra é o estado — o
                     visto de quem já passou, o cadeado de quem não pode —, e a
                     razão vai escrita na linha de baixo. */
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded-md",
                      feito ? "bg-success-soft text-success" : "bg-muted text-text-muted",
                    )}
                    aria-hidden
                  >
                    {feito ? <Check className="size-3" /> : <Lock className="size-2.5" />}
                  </span>
                )}

                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-text-primary text-sm font-bold tracking-[-0.01em]">
                      {etapa.titulo}
                    </span>
                    {etapa.portao ? (
                      <span
                        className="bg-warning-soft text-warning inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
                        title="Esta conta pede o aval do cliente nesta etapa."
                      >
                        <UserCheck aria-hidden className="size-3 shrink-0" />
                        Cliente aprova
                      </span>
                    ) : null}
                  </span>
                  {/* QUEM ESTÁ COM A FASE E O ANDAMENTO DELA. O "12 de 18" é o
                      contexto que faltava: a minha caixinha é uma de dezoito, e
                      sem o total a pessoa não sabe se é a primeira ou a última
                      da fila da própria fase. */}
                  <span className="text-text-secondary block text-xs">
                    {etapa.responsavel ?? "sem dono"}
                    {etapa.total > 0 ? ` · ${etapa.feitos} de ${etapa.total}` : ""}
                  </span>
                </span>

                {/* O STATUS DA FASE É SELO E NUNCA SELETOR, e é honesto: ele é
                    do mês, calculado pelo trabalho das dezoito peças, e mexer
                    nele daqui mudaria a fase a partir de uma delas. */}
                <span className="text-text-secondary bg-muted rounded-lg px-2 py-1 text-xs">
                  {ROTULOS_DE_SUBTAREFA[etapa.status]}
                </span>
              </div>

              {caixinha?.observacao ? (
                <p className="text-warning bg-warning-soft rounded-card mt-1.5 ml-8 px-2 py-1.5 text-xs">
                  O cliente pediu: {caixinha.observacao}
                </p>
              ) : null}

              {/* A RAZÃO FICA ESCRITA, e não numa caixa desligada. Esta tela
                  aprendeu isso com o seletor de status da etapa de demanda:
                  quem recusa é o banco, e a recusa dele diz o caminho. */}
              {bloqueio ? (
                <p className="text-text-muted mt-1.5 ml-8 text-xs">{bloqueio}</p>
              ) : !aMao && !feito ? (
                <p className="text-text-muted mt-1.5 ml-8 text-xs">
                  {avalPedido
                    ? "OK dado: o aval interno foi pedido. Aprovado, o post vai ao cliente e esta fase fecha."
                    : "Marque quando terminar esta peça: o aval interno é pedido na hora e, aprovado, o post vai ao cliente."}
                </p>
              ) : etapa.portao && !feito ? (
                <p className="text-text-muted mt-1.5 ml-8 text-xs">
                  Marque quando terminar esta peça; quem fecha a fase com o
                  cliente é a ação {rotuloDoEnvio(etapa)}.
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

