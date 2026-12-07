"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { CalendarRange, Loader2, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";

import { CalendarioRolavel } from "@/components/shared/calendario-rolavel";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { chamarAcao } from "@/lib/acoes/cliente";
import type { DescansoDoCiclo } from "@/lib/dados/full-days";
import {
  ROTULOS_DE_STATUS,
  ROTULOS_DE_TIPO,
  blocosDeAusencia,
  bloqueiosNoIntervalo,
  combinadosNoIntervalo,
  contarDiasDoPedido,
  diasJaCombinados,
  faixaDoBloco,
  motivoDoCombinado,
  rotuloDoDiaCombinado,
  motivoDoBloqueio,
  podeCancelar,
  rotuloDosDias,
} from "@/lib/dominio/full-days";
import type { HrRequest, HrTipo } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

import { cancelarSolicitacao, solicitar } from "./acoes";

export function Solicitar({
  solicitacoes,
  feriados,
  bloqueados,
  hojeISO,
  diasPorAno,
  descanso,
  minhaArea,
}: {
  solicitacoes: HrRequest[];
  feriados: { data: string; nome: string }[];
  bloqueados: Record<string, string[]>;
  hojeISO: string;
  /** O que o contrato dá por ano, restaurado a cada 12 meses de casa. */
  diasPorAno: number;
  /** O saldo já calculado pelo banco, ou null se a ficha não respondeu. */
  descanso: DescansoDoCiclo | null;
  minhaArea: string;
}) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();

  const [de, setDe] = useState<string | null>(null);
  const [ate, setAte] = useState<string | null>(null);
  const [tipo, setTipo] = useState<HrTipo>("ferias");
  const [motivo, setMotivo] = useState("");

  const feriadoDe = useMemo(
    () => new Map(feriados.map((f) => [f.data, f.nome])),
    [feriados],
  );

  const conjuntoDeFeriados = useMemo(
    () => new Set(feriados.map((f) => f.data)),
    [feriados],
  );

  const jaCombinados = useMemo(
    () => diasJaCombinados(solicitacoes),
    [solicitacoes],
  );

  const rotulosDosMeusDias = useMemo(() => {
    const mapa: Record<string, string> = {};
    for (const [dia, combinado] of Object.entries(jaCombinados)) {
      mapa[dia] = rotuloDoDiaCombinado(combinado);
    }
    return mapa;
  }, [jaCombinados]);

  const foraDaMinhaArea = useMemo(
    () => blocosDeAusencia(bloqueados, hojeISO, conjuntoDeFeriados),
    [bloqueados, hojeISO, conjuntoDeFeriados],
  );

  const inicioSel = de;
  const fimSel = ate;

  // A conta MUDA COM O TIPO: o day off é corrido, os outros dois contam dias
  // úteis. Trocar o tipo com um período já selecionado troca o número na hora,
  // que é onde a pessoa percebe a diferença sem ninguém precisar explicar.
  const diasSelecionados =
    inicioSel && fimSel
      ? contarDiasDoPedido(tipo, inicioSel, fimSel, conjuntoDeFeriados)
      : 0;

  const saldoNaoRespondeu = descanso === null;

  const concedidos = descanso?.diasConcedidos ?? diasPorAno;
  const usados = descanso?.diasUsados ?? 0;

  const saldo = descanso?.saldo ?? diasPorAno;
  const saldoDepois = tipo === "ferias" ? saldo - diasSelecionados : saldo;

  const excedeSaldo =
    tipo === "ferias" && !saldoNaoRespondeu && diasSelecionados > saldo;

  const voltamEm = descanso?.proximoEm
    ? format(parseISO(descanso.proximoEm), "dd/MM/yyyy")
    : null;
  const retroativo = Boolean(inicioSel && inicioSel < hojeISO);

  function recusaDoDia(dia: string): string | null {
    // O MEU PERÍODO VEM ANTES DO COLEGA, e é a mesma precedência da célula:
    // a dele é um combinado a fazer, o meu o envio não aceita de jeito
    // nenhum. Dizer a do colega primeiro mandaria a pessoa negociar um dia
    // que ela não poderia pedir nem com a área inteira livre.
    const meu = jaCombinados[dia];
    if (meu) return motivoDoCombinado([{ dia, combinado: meu }]);

    const fora = bloqueados[dia];
    if (fora?.length) {
      return `${fora.join(", ")} ${fora.length === 1 ? "está" : "estão"} fora neste dia, e ${
        fora.length === 1 ? "é" : "são"
      } da sua área.`;
    }
    if (dia < hojeISO && tipo !== "ausencia") {
      return `${ROTULOS_DE_TIPO[tipo]} se combina antes. Para registrar um dia que já passou, escolha Ausência pontual.`;
    }
    return null;
  }

  function recusaDoIntervalo(inicio: string, fim: string): string {
    const meus = combinadosNoIntervalo(inicio, fim, jaCombinados);
    if (meus.length > 0) return motivoDoCombinado(meus);

    return motivoDoBloqueio(
      bloqueiosNoIntervalo(inicio, fim, bloqueados),
      minhaArea,
    );
  }

  function limpar() {
    setDe(null);
    setAte(null);
    setMotivo("");
  }

  function enviar() {
    if (!inicioSel || !fimSel) return;
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        solicitar({ tipo, data_inicio: inicioSel, data_fim: fimSel, motivo }),
      );
      if (!resultado.ok) toast.error(resultado.error);
      else {
        toast.success(resultado.mensagem);
        limpar();
        router.refresh();
      }
    });
  }

  const podeEnviar =
    !enviando && Boolean(inicioSel) && diasSelecionados > 0 && !excedeSaldo;

  return (
    <div className="space-y-5">
      {tipo === "ferias" ? (
        <section className="bg-action-soft rounded-card flex flex-wrap items-center justify-between gap-6 border p-6">
          <div className="min-w-0 space-y-1.5">
            <p className="text-accent-strong text-xs font-semibold tracking-widest uppercase">
              Saldo de day off
            </p>
            <p className="text-text-primary text-[26px] leading-tight font-bold tracking-[-0.035em]">
              {saldoNaoRespondeu
                ? "Não foi possível ler o seu saldo agora"
                : `Você tem ${saldo} de ${concedidos} dias disponíveis`}
            </p>
            {saldoNaoRespondeu ? (
              <p className="text-warning text-sm">
                Pode escolher o período e enviar: a conferência do saldo
                acontece no envio. Se o número não voltar, avise a gestão.
              </p>
            ) : null}

            {!saldoNaoRespondeu && !voltamEm ? (
              <p className="text-accent-strong text-sm">
                Esta ficha ainda não tem data de entrada — peça à gestão para
                preencher, senão não há como dizer quando os dias voltam.
              </p>
            ) : null}

            {!saldoNaoRespondeu && voltamEm ? (
              <p className="text-accent-strong text-sm">
                O day off não acumula: os {concedidos} dias voltam inteiros em{" "}
                {voltamEm}, e o que sobrar até lá se perde.
              </p>
            ) : null}
          </div>

          {saldoNaoRespondeu ? null : (
            <div className="bg-surface-card shadow-cartao w-full max-w-xs shrink-0 rounded-xl p-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-text-secondary text-sm">Já usado</span>
                <span className="text-sm font-semibold tabular-nums">
                  {concedidos > 0 ? Math.round((usados / concedidos) * 100) : 0}
                  %
                </span>
              </div>
              <div className="bg-muted mt-2 h-1.5 w-full overflow-hidden rounded-full">
                <div
                  className="bg-action h-full rounded-full"
                  style={{
                    width: `${concedidos > 0 ? Math.min(100, Math.round((usados / concedidos) * 100)) : 0}%`,
                  }}
                />
              </div>
              <p className="text-text-muted mt-2 text-right text-xs tabular-nums">
                {usados} de {concedidos} {concedidos === 1 ? "dia" : "dias"}
              </p>
            </div>
          )}
        </section>
      ) : (
        <section className="bg-surface-card rounded-card shadow-cartao border p-5">
          <p className="text-text-secondary text-sm">
            <strong className="text-text-primary font-medium">
              {ROTULOS_DE_TIPO[tipo]}
            </strong>{" "}
            não desconta do seu saldo. Entra na matriz da equipe e no relatório.
          </p>
        </section>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_306px]">
        <div className="min-w-0 space-y-3">
          <p className="text-text-muted mb-3 text-xs">
            Clique na data inicial e depois na final — ou arraste de uma até a
            outra. Role para alcançar os outros meses: a seleção não se perde.
          </p>

          <div className="bg-surface-card rounded-card shadow-cartao border p-3">
            <CalendarioRolavel
              de={de}
              ate={ate}
              aoSelecionar={(novoDe, novoAte) => {
                setDe(novoDe);
                setAte(novoAte);
              }}
              hojeISO={hojeISO}
              feriados={feriadoDe}
              bloqueados={bloqueados}
              jaCombinados={rotulosDosMeusDias}
              recusaDoDia={recusaDoDia}
              recusaDoIntervalo={recusaDoIntervalo}
              aoRecusar={(frase) => toast.error(frase)}
            />
          </div>

          <ul className="text-text-secondary mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
            <li className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="bg-accent-strong size-3 rounded-sm"
              />
              Selecionado
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="bg-ferias-soft border-ferias size-3 rounded-sm border"
              />
              Você já tem período aqui
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="bg-warning-soft border-warning size-3 rounded-sm border"
              />
              Alguém da sua área está fora
            </li>
          </ul>
        </div>

        <aside className="order-first lg:order-none flex flex-col gap-2.5">
          <section className="bg-surface-card rounded-card shadow-cartao space-y-4 border p-5">
            <h2 className="text-base font-semibold">Configurar pedido</h2>

            <div className="space-y-2">
              <span className="text-text-muted text-xs font-semibold tracking-wider uppercase">
                Tipo de pedido
              </span>
              <div
                role="radiogroup"
                aria-label="Tipo de pedido"
                className="flex flex-col gap-2"
              >
                {(
                  [
                    [
                      "ferias",
                      saldoNaoRespondeu
                        ? "desconta do saldo"
                        : `desconta (${saldo}d livres)`,
                    ],
                    ["licenca", "não desconta"],
                    ["ausencia", "não desconta"],
                  ] as const
                ).map(([valor, nota]) => (
                  <button
                    key={valor}
                    type="button"
                    role="radio"
                    aria-checked={tipo === valor}
                    onClick={() => setTipo(valor)}
                    className={cn(
                      "rounded-xl border px-3 py-2.5 text-left transition-colors",
                      tipo === valor
                        ? "border-action bg-action-soft"
                        : "hover:bg-accent",
                    )}
                  >
                    <span
                      className={cn(
                        "block text-[13px]",
                        tipo === valor ? "font-bold" : "font-semibold",
                      )}
                    >
                      {ROTULOS_DE_TIPO[valor]}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 block text-[11px] font-semibold",
                        tipo === valor ? "text-action-text" : "text-text-muted",
                      )}
                    >
                      {nota}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <dl className="space-y-1.5 border-t pt-3 text-sm">
              <Campo
                rotulo="De"
                valor={
                  inicioSel ? format(parseISO(inicioSel), "dd/MM/yyyy") : "—"
                }
              />
              <Campo
                rotulo="Até"
                valor={fimSel ? format(parseISO(fimSel), "dd/MM/yyyy") : "—"}
              />
              <Campo
                rotulo={tipo === "ferias" ? "Dias corridos" : "Dias úteis"}
                valor={inicioSel ? String(diasSelecionados) : "—"}
                destaque
              />
              {tipo === "ferias" && !saldoNaoRespondeu ? (
                <Campo
                  rotulo="Saldo depois"
                  valor={`${saldoDepois} de ${concedidos}`}
                  destaque={saldoDepois < 0}
                />
              ) : null}
            </dl>

            {!inicioSel ? (
              <p className="text-text-muted text-xs">
                Nenhum período escolhido ainda. Use o calendário ao lado.
              </p>
            ) : null}

            {retroativo ? (
              <Aviso tom="atencao">
                Este período já começou. Registro do que passou é para ausência
                pontual — o sócio vai ver a data ao responder.
              </Aviso>
            ) : null}

            {excedeSaldo ? (
              <Aviso tom="erro">
                São {concedidos} dias de day off, contados corridos. Você já tem{" "}
                {usados} comprometidos, então sobram {saldo}. Escolha um período
                menor
                {voltamEm ? ` ou espere ${voltamEm}` : ""}.
              </Aviso>
            ) : null}

            <div className="space-y-2 border-t pt-3">
              <Label
                htmlFor="fd-motivo"
                className="text-text-secondary text-xs"
              >
                Observação (opcional)
              </Label>
              <Textarea
                id="fd-motivo"
                rows={3}
                value={motivo}
                onChange={(evento) => setMotivo(evento.target.value)}
                placeholder="Algo que o sócio deva saber sobre este período?"
              />
            </div>

            <div className="flex gap-2">
              {inicioSel ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={limpar}
                  disabled={enviando}
                >
                  <X aria-hidden />
                  Limpar
                </Button>
              ) : null}
              <Button
                className={cn(
                  "h-11 flex-1 rounded-full text-sm font-bold",
                  podeEnviar
                    ? "pilula-de-acao text-action-foreground hover:brightness-105"
                    : "bg-muted text-text-muted opacity-100 shadow-none",
                )}
                disabled={!podeEnviar}
                onClick={enviar}
              >
                {enviando ? <Loader2 className="animate-spin" /> : null}
                Enviar pedido
              </Button>
            </div>
          </section>

          {foraDaMinhaArea.length > 0 ? (
            <section className="bg-surface-card rounded-card shadow-cartao border p-4">
              <h2 className="text-text-secondary flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
                <TriangleAlert aria-hidden className="size-4" />
                Quem está fora
              </h2>
              <ul className="mt-3 space-y-2">
                {/* A CHAVE É PESSOA + INÍCIO, e não o nome: desde que a lista
                  passou a separar por bloco, a mesma pessoa pode ter dois
                  períodos à frente — dois day offs combinados, ou um
                  afastamento e uma ausência pontual. */}
                {foraDaMinhaArea.map((bloco) => (
                  <li
                    key={`${bloco.nome}-${bloco.inicio}`}
                    className="flex items-center gap-2"
                  >
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                      {bloco.nome}
                    </span>
                    <span className="bg-warning-soft text-warning shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums">
                      {faixaDoBloco(bloco, hojeISO)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-text-muted mt-3 text-xs">
                Da sua área, {minhaArea}, de hoje em diante. Os dias deles ficam
                em âmbar no calendário, e o pedido que passar por cima é
                recusado.
              </p>
            </section>
          ) : null}
        </aside>
      </div>

      <section className="space-y-2.5">
        <h2 className="text-text-secondary text-xs font-bold tracking-wider uppercase">
          Meus períodos
        </h2>

        {Object.keys(jaCombinados).length > 0 ? (
          <p className="text-text-muted text-xs">
            Os combinados e os que esperam resposta aparecem em roxo no
            calendário acima — não dá para pedir outro período por cima deles.
          </p>
        ) : null}

        {solicitacoes.length === 0 ? (
          <EmptyState
            icon={CalendarRange}
            title="Você ainda não pediu nada"
            description="Escolha um período no calendário acima e envie. Os sócios são avisados na hora."
            className="bg-card rounded-card shadow-cartao border-solid"
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {solicitacoes.map((pedido) => (
              <li
                key={pedido.id}
                className="bg-surface-card rounded-card shadow-cartao flex flex-wrap items-center gap-3 border p-3.5"
              >
                <Badge variant="outline">{ROTULOS_DE_TIPO[pedido.tipo]}</Badge>

                <span className="text-sm tabular-nums">
                  {format(parseISO(pedido.data_inicio), "dd/MM/yy")} a{" "}
                  {format(parseISO(pedido.data_fim), "dd/MM/yy")}
                </span>

                <span className="text-text-muted text-xs">
                  {rotuloDosDias(pedido.tipo, pedido.dias_uteis)}
                </span>

                <SeloDeStatus status={pedido.status} />

                <span className="text-text-muted ml-auto text-xs tabular-nums">
                  pedido em {format(parseISO(pedido.created_at), "dd/MM/yy")}
                </span>

                {podeCancelar(pedido, hojeISO) ? (
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="sm">
                        Cancelar
                      </Button>
                    }
                    title={
                      pedido.status === "pendente"
                        ? "Cancelar este pedido?"
                        : "Cancelar este período combinado?"
                    }
                    description={
                      pedido.status === "pendente"
                        ? "Ele sai da fila dos sócios e o saldo volta para você."
                        : "Os dias saem da matriz da equipe, o saldo volta para você, e os sócios são avisados."
                    }
                    confirmLabel="Cancelar período"
                    destructive
                    onConfirm={async () => {
                      const resultado = await chamarAcao(() =>
                        cancelarSolicitacao(pedido.id),
                      );
                      if (!resultado.ok) toast.error(resultado.error);
                      else {
                        toast.success(resultado.mensagem);
                        router.refresh();
                      }
                    }}
                  />
                ) : null}

                {pedido.status === "reprovada" && pedido.motivo_reprovacao ? (
                  <p className="text-text-secondary w-full text-sm">
                    Motivo: {pedido.motivo_reprovacao}
                  </p>
                ) : null}

                {pedido.status === "cancelada" && pedido.motivo_cancelamento ? (
                  <p className="bg-warning-soft text-warning w-full rounded-md p-2.5 text-xs">
                    Cancelado pela agência: {pedido.motivo_cancelamento}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Campo({
  rotulo,
  valor,
  destaque,
}: {
  rotulo: string;
  valor: string;
  destaque?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-text-muted text-xs">{rotulo}</dt>
      <dd className={cn("tabular-nums", destaque && "font-semibold")}>
        {valor}
      </dd>
    </div>
  );
}

function Aviso({
  tom,
  children,
}: {
  tom: "erro" | "atencao";
  children: React.ReactNode;
}) {
  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-md p-2.5 text-xs",
        tom === "erro"
          ? "bg-danger-soft text-danger"
          : "bg-warning-soft text-warning",
      )}
    >
      <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function SeloDeStatus({ status }: { status: HrRequest["status"] }) {
  const classe =
    status === "aprovada"
      ? "bg-success-soft text-success"
      : status === "reprovada"
        ? "bg-danger-soft text-danger"
        : status === "cancelada"
          ? "bg-neutral-soft text-muted-foreground"
          : "bg-warning-soft text-warning";

  return (
    <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium", classe)}>
      {ROTULOS_DE_STATUS[status]}
    </span>
  );
}
