import type { Metadata } from "next";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertTriangle, CalendarOff, CheckCircle2, ChevronLeft, ChevronRight, Clock, Hourglass, Inbox } from "lucide-react";

import { CartaoDeNumero } from "@/components/shared/cartao-de-numero";
import { PageHeader } from "@/components/shared/page-header";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { horasEMinutos, taxaNoPrazo } from "@/lib/dominio/metricas";
import { hojeNaAgencia } from "@/lib/dominio/datas";
import {
  lerSemana,
  resumoDaAgencia,
  somarDias,
  type EsperandoCliente,
  type ItemDoResumo,
} from "@/lib/reports/weekly";

export const metadata: Metadata = { title: "Resumo da Agência" };

export default async function PaginaDoResumoDaAgencia({
  searchParams,
}: PageProps<"/painel/resumo-agencia">) {
  await exigirAcessoARota("/painel/resumo-agencia");
  const parametros = await searchParams;

  // HOJE VEM DO SERVIDOR e desce pronto, como em Minhas Tasks e no Full Days.
  // "Atrasada" é medida contra ele; se o navegador noutro fuso recalculasse,
  // a lista teria um item a mais ou a menos que o número acima dela.
  const hoje = hojeNaAgencia();
  const semana = lerSemana(parametros.semana, hoje);

  const resumo = await resumoDaAgencia(semana, hoje);
  const taxa = taxaNoPrazo(resumo.numeros.no_prazo, resumo.numeros.fora_do_prazo);
  const estaSemana = semana === lerSemana(hoje, hoje);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resumo da Agência"
        actions={
          <div className="flex items-center gap-1">
            <Link
              href={`/painel/resumo-agencia?semana=${somarDias(semana, -7)}`}
              aria-label="Semana anterior"
              className="border-input bg-card hover:bg-muted rounded-lg border p-2"
            >
              <ChevronLeft aria-hidden className="size-4" />
            </Link>
            <span className="px-2 text-sm font-medium">
              {format(parseISO(resumo.de), "d 'de' MMM", { locale: ptBR })} —{" "}
              {format(parseISO(resumo.ate), "d 'de' MMM", { locale: ptBR })}
            </span>
            <Link
              href={`/painel/resumo-agencia?semana=${somarDias(semana, 7)}`}
              aria-label="Semana seguinte"
              className="border-input bg-card hover:bg-muted rounded-lg border p-2"
            >
              <ChevronRight aria-hidden className="size-4" />
            </Link>
            {/* "ESTA SEMANA" SOME QUANDO JÁ SE ESTÁ NELA, como o botão "Hoje"
                do calendário do Full Days: um botão que não faz nada é pior
                que um botão a menos. */}
            {estaSemana ? null : (
              <Link
                href="/painel/resumo-agencia"
                className="border-input bg-card hover:bg-muted ml-1 rounded-lg border px-3 py-2 text-sm"
              >
                Esta semana
              </Link>
            )}
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoDeNumero
          rotulo="Entregues na semana"
          valor={resumo.numeros.concluidas}
          apoio="etapas concluídas"
          tom={resumo.numeros.concluidas > 0 ? "bom" : "neutro"}
        />
        <CartaoDeNumero
          rotulo="Abertas na semana"
          valor={resumo.numeros.criadas}
          apoio="etapas novas"
        />
        <CartaoDeNumero
          rotulo="Entrega no prazo"
          valor={taxa === null ? "—" : `${taxa}%`}
          apoio={taxa === null ? "nenhuma tinha prazo" : "das que tinham prazo"}
          tom={taxa === null ? "neutro" : taxa >= 80 ? "bom" : taxa >= 60 ? "atencao" : "alerta"}
        />
        <CartaoDeNumero
          rotulo="Tempo lançado"
          valor={horasEMinutos(resumo.numeros.minutos_reais)}
          apoio="nas etapas concluídas"
        />
      </div>

      <Bloco
        icone={CheckCircle2}
        titulo="O que saiu"
        vazio="Nenhuma etapa foi concluída nesta semana."
        sobraram={resumo.sobraram.entregues}
        itens={resumo.entregues}
      />

      <Bloco
        icone={AlertTriangle}
        titulo="O que ficou para trás"
        /* A FRASE DIZ "HOJE" porque o número é o estado de agora e não um
           evento da semana escolhida: sem ela, quem abre a semana passada
           acharia que aquelas etapas venceram naquela semana. */
        descricao="Etapas em aberto que já passaram do prazo — medido hoje, não dentro da semana."
        vazio="Nada em aberto passou do prazo. É a resposta boa."
        tom="atencao"
        sobraram={resumo.sobraram.atrasadas}
        itens={resumo.atrasadas}
      />

      <EsperandoOCliente itens={resumo.esperandoCliente} />

      <Bloco
        icone={Clock}
        titulo="O que vence na próxima semana"
        descricao={`${format(parseISO(resumo.proximaDe), "d 'de' MMMM", { locale: ptBR })} a ${format(parseISO(resumo.proximaAte), "d 'de' MMMM", { locale: ptBR })}.`}
        vazio="Nenhuma etapa vence na próxima semana."
        sobraram={resumo.sobraram.proximaSemana}
        itens={resumo.proximaSemana}
      />

      <section className="bg-surface-card rounded-card border p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Inbox aria-hidden className="size-4" />O que os clientes pediram
        </h2>
        {resumo.pedidos.porClassificacao.length === 0 ? (
          <p className="text-text-muted mt-1 text-sm">
            Nenhum pedido novo pelo Portal nesta semana.
          </p>
        ) : (
          <>
            <p className="text-text-muted mt-1 text-sm">
              {[
                ...(resumo.pedidos.desfecho.viraramDemanda > 0
                  ? [
                      resumo.pedidos.desfecho.viraramDemanda === 1
                        ? "1 virou demanda"
                        : `${resumo.pedidos.desfecho.viraramDemanda} viraram demanda`,
                    ]
                  : []),
                ...(resumo.pedidos.desfecho.esperando > 0
                  ? [`${resumo.pedidos.desfecho.esperando} esperando`]
                  : []),
                ...(resumo.pedidos.desfecho.recusados > 0
                  ? [
                      resumo.pedidos.desfecho.recusados === 1
                        ? "1 recusado"
                        : `${resumo.pedidos.desfecho.recusados} recusados`,
                    ]
                  : []),
              ].join(" · ")}
            </p>
            <p className="text-text-muted mt-0.5 text-xs">
              {resumo.pedidos.porClassificacao
                .map((c) => `${c.quantos} ${c.rotulo}`)
                .join(" · ")}
            </p>
          </>
        )}

        {resumo.pedidos.lista.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {resumo.pedidos.lista.map((pedido) => (
              <li key={pedido.id}>
                <Link
                  href={pedido.link}
                  className="hover:bg-accent -mx-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 rounded-lg px-2 py-1.5 text-sm transition-colors"
                >
                  <span className="min-w-48 flex-1">
                    <span className="text-text-muted block truncate text-xs">
                      {[pedido.cliente, pedido.vertente].filter(Boolean).join(" · ")}
                    </span>
                    <span className="font-medium">{pedido.titulo}</span>
                  </span>
                  <span className="flex shrink-0 flex-wrap items-baseline gap-2">
                    <span
                      className={
                        pedido.classificacao.classificado
                          ? "bg-neutral-soft text-neutral rounded-full px-2 py-0.5 text-[11px] font-medium"
                          : "bg-warning-soft text-warning rounded-full px-2 py-0.5 text-[11px] font-medium"
                      }
                    >
                      {pedido.classificacao.rotulo}
                    </span>
                    {pedido.desfecho !== "esperando" ? (
                      <span
                        className={
                          pedido.desfecho === "virou_demanda"
                            ? "bg-success-soft text-success rounded-full px-2 py-0.5 text-[11px] font-medium"
                            : "bg-danger-soft text-danger rounded-full px-2 py-0.5 text-[11px] font-medium"
                        }
                      >
                        {pedido.desfecho === "virou_demanda"
                          ? "Virou demanda"
                          : "Recusado"}
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
            {resumo.pedidos.sobraram > 0 ? (
              <li className="text-text-muted text-xs">
                e mais {resumo.pedidos.sobraram} nesta semana.
              </li>
            ) : null}
          </ul>
        ) : null}
      </section>

      {resumo.foraNaProxima.length > 0 ? (
        <section className="bg-surface-card rounded-card border p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <CalendarOff aria-hidden className="size-4" />
            Quem não estará na próxima semana
          </h2>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {resumo.foraNaProxima.map((pessoa) => (
              <li key={pessoa.nome} className="flex items-baseline gap-2">
                <span>{pessoa.nome}</span>
                <span className="text-text-muted text-xs tabular-nums">
                  {pessoa.dias} {pessoa.dias === 1 ? "dia" : "dias"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Bloco({
  icone: Icone,
  titulo,
  descricao,
  vazio,
  itens,
  sobraram,
  tom,
}: {
  icone: typeof CheckCircle2;
  titulo: string;
  descricao?: string;
  vazio: string;
  itens: ItemDoResumo[];
  sobraram: number;
  tom?: "atencao";
}) {
  return (
    <section
      className={
        tom === "atencao" && itens.length > 0
          ? "bg-warning-soft rounded-card border p-4"
          : "bg-surface-card rounded-card border p-4"
      }
    >
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Icone aria-hidden className="size-4" />
        {titulo}
        <span className="text-text-muted ml-auto text-xs tabular-nums">
          {itens.length + sobraram}
        </span>
      </h2>
      {descricao ? <p className="text-text-secondary mt-1 text-sm">{descricao}</p> : null}

      {itens.length === 0 ? (
        <p className="text-text-muted mt-3 text-sm">{vazio}</p>
      ) : (
        <>
          <ul className="mt-3 divide-y">
            {itens.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.link}
                  className="hover:text-accent-strong flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm"
                >
                  <span className="min-w-48 flex-1">
                    {item.contexto ? (
                      <span className="text-text-muted block truncate text-xs">
                        {item.contexto}
                      </span>
                    ) : null}
                    {item.titulo}
                  </span>
                  {item.pessoa ? (
                    <span className="text-text-secondary text-xs">{item.pessoa}</span>
                  ) : (
                    /* ETAPA SEM DONO APARECE DIZENDO ISSO, e não como espaço
                       em branco: ela não está no "Minhas Tasks" de ninguém,
                       que é o pior tipo de trabalho — o que existe e ninguém
                       sabe que é seu. */
                    <span className="text-warning text-xs">sem responsável</span>
                  )}
                  {item.data ? (
                    <span className="text-text-muted w-20 text-right text-xs tabular-nums">
                      {format(parseISO(item.data.slice(0, 10)), "dd/MM", { locale: ptBR })}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
          {sobraram > 0 ? (
            <p className="text-text-muted mt-2 text-xs">
              e mais {sobraram} — a lista mostra as primeiras para caber numa leitura.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

function EsperandoOCliente({ itens }: { itens: EsperandoCliente[] }) {
  return (
    <section className="bg-surface-card rounded-card border p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Hourglass aria-hidden className="size-4" />
        Esperando o cliente
        <span className="text-text-muted ml-auto text-xs tabular-nums">{itens.length}</span>
      </h2>

      {itens.length === 0 ? (
        <p className="text-text-muted mt-3 text-sm">Nada esperando decisão de cliente.</p>
      ) : (
        <ul className="mt-3 divide-y">
          {itens.map((item) => (
            <li key={item.id}>
              <Link
                href={item.link}
                className="hover:text-accent-strong flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm"
              >
                <span className="min-w-48 flex-1">
                  {item.cliente ? (
                    <span className="text-text-muted block truncate text-xs">{item.cliente}</span>
                  ) : null}
                  {item.titulo}
                </span>
                <span
                  className={
                    item.desdeEmDias >= 7
                      ? "text-warning text-xs font-medium tabular-nums"
                      : "text-text-muted text-xs tabular-nums"
                  }
                >
                  {item.desdeEmDias === 0
                    ? "enviado hoje"
                    : `há ${item.desdeEmDias} ${item.desdeEmDias === 1 ? "dia" : "dias"}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
