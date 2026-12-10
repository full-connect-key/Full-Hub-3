"use client";

import { NovoPost } from "./novo-post";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Archive,
  BarChart3,
  CalendarPlus,
  CalendarRange,
  CheckCircle2,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

import { EmptyState } from "@/components/shared/empty-state";
import { LogoDaConta } from "@/components/shared/logo-da-conta";
import { Button } from "@/components/ui/button";
import {
  porContaEAno,
  tomDoBullet,
  type MesNaArvore,
} from "@/lib/dominio/posts";
import type {
  ExtraSemMes,
  MesDeSocial,
  SituacaoDoMes,
} from "@/lib/dados/social-media";
import { cn } from "@/lib/utils";

const SITUACOES: { chave: SituacaoDoMes; rotulo: string }[] = [
  { chave: "producao", rotulo: "Em produção" },
  { chave: "concluidos", rotulo: "Concluídos" },
  { chave: "arquivados", rotulo: "Arquivados" },
  { chave: "todos", rotulo: "Todos" },
];

const MESES_NA_FAIXA = 4;

export function IndiceDoSocial({
  meses,
  situacao,
  contaFixada,
  podeAbrirMes,
  extras = [],
  clientes,
  equipe,
  logos,
  relatorios,
}: {
  clientes: { id: string; nome_empresa: string }[];
  /** Posts extras de contas sem mês aberto (o post da Full, por exemplo). */
  extras?: ExtraSemMes[];
  equipe: { id: string; nome: string; avatar_url?: string | null }[];
  meses: MesDeSocial[];
  situacao: SituacaoDoMes;
  /** Quando a URL traz `?cliente=`, o índice mostra só ela — e todos os meses. */
  contaFixada: string | null;
  podeAbrirMes: boolean;
  logos: Record<string, string | null>;
  relatorios: Record<string, boolean>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const parametros = useSearchParams();

  const contas = porContaEAno(meses);
  const comBloco = new Set(contas.map((c) => c.clienteId));
  const extrasSemBloco = extras.filter((e) => !comBloco.has(e.clienteId));

  function trocarSituacao(nova: SituacaoDoMes) {
    const proximos = new URLSearchParams(parametros.toString());
    if (nova === "producao") proximos.delete("situacao");
    else proximos.set("situacao", nova);
    router.replace(`${pathname}?${proximos.toString()}`, { scroll: false });
  }

  function limparConta() {
    const proximos = new URLSearchParams(parametros.toString());
    proximos.delete("cliente");
    router.replace(`${pathname}?${proximos.toString()}`, { scroll: false });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {/* O FILTRO É BOTÃO E NÃO LINK, como o seletor de visão: com `<Link>`
            cada troca viraria uma entrada no histórico, e quem voltasse de um
            mês percorreria os quatro recortes antes de sair da tela. */}
        <nav aria-label="Situação dos meses">
          <ul className="bg-muted inline-flex flex-wrap gap-1 rounded-xl p-1">
            {SITUACOES.map((s) => (
              <li key={s.chave}>
                <Button
                  variant={situacao === s.chave ? "default" : "ghost"}
                  size="sm"
                  aria-pressed={situacao === s.chave}
                  onClick={() => trocarSituacao(s.chave)}
                >
                  {s.rotulo}
                </Button>
              </li>
            ))}
          </ul>
        </nav>

        {/* A CONTA FIXADA SE DESFAZ NA PRÓPRIA TELA, e não só pelo botão de
            voltar: quem chegou aqui por "Todos os meses" de uma conta está a
            um clique de querer as outras, e mandá-lo ao histórico para isso é
            a tela escondendo o caminho de volta. */}
        {contaFixada ? (
          <Button variant="outline" size="sm" onClick={limparConta}>
            Ver todas as contas
          </Button>
        ) : null}

        <span className="grow" />

        {/* O POST EXTRA, fora do mês (pedido do usuário). */}
        {podeAbrirMes ? <NovoPost clientes={clientes} equipe={equipe} /> : null}
        {podeAbrirMes ? (
          <Button variant="outline" asChild>
            <Link href="/painel/social-media/abrir">
              <CalendarPlus aria-hidden className="size-4" />
              Abrir o mês
            </Link>
          </Button>
        ) : null}
      </div>

      {/* CONTA COM POST EXTRA E SEM MÊS ABERTO: aparece como as outras
          contas, com o mês e quantos posts (pedido do usuário). */}
      {extrasSemBloco.length > 0 ? (
        <ul className="space-y-3">
          {[...new Set(extrasSemBloco.map((e) => e.clienteId))].map((id) => {
            const daConta = extras.filter((e) => e.clienteId === id);
            return (
              <li
                key={id}
                className="bg-surface-card rounded-card shadow-cartao space-y-3 border p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <LogoDaConta
                    nome={daConta[0].cliente}
                    src={logos[id] ?? null}
                  />
                  <h2 className="text-text-primary text-base font-semibold">
                    {daConta[0].cliente}
                  </h2>
                  <span className="text-text-muted text-xs">
                    {daConta.length === 1 ? "1 mês" : `${daConta.length} meses`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {daConta.map((e) => (
                    <Link
                      key={e.mes}
                      href={`/painel/social-media?mes=${e.mes}&cliente=${id}`}
                      className="bg-card hover:border-accent-strong w-60 rounded-xl border p-3 transition-colors"
                    >
                      <span className="block text-sm font-semibold capitalize">
                        {format(parseISO(`${e.mes}-01`), "MMMM yyyy", {
                          locale: ptBR,
                        })}
                      </span>
                      <span className="text-text-muted block text-xs">
                        {e.quantos === 1 ? "1 post" : `${e.quantos} posts`}
                      </span>
                    </Link>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {contas.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title="Nenhum mês neste recorte"
          description={
            situacao === "producao"
              ? "Todo mês de social desta agência já foi concluído ou arquivado. Abra o próximo no botão acima."
              : "Troque o recorte acima para encontrar o mês."
          }
        />
      ) : (
        <ul className="space-y-3">
          {contas.map((conta) => {
            const todos = conta.anos.flatMap((a) => a.meses);
            const naFaixa = contaFixada
              ? todos
              : todos.slice(0, MESES_NA_FAIXA);
            const sobram = todos.length - naFaixa.length;

            return (
              <li
                key={conta.clienteId}
                className="bg-surface-card rounded-card shadow-cartao space-y-3 border p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <LogoDaConta
                    nome={conta.cliente}
                    src={logos[conta.clienteId] ?? null}
                  />
                  <h2 className="text-text-primary text-base font-semibold">
                    {conta.cliente}
                  </h2>
                  <span className="text-text-muted text-xs">
                    {conta.meses === 1 ? "1 mês" : `${conta.meses} meses`}
                  </span>

                  <span className="grow" />

                  {conta.esperandoCliente > 0 ? (
                    <span className="bg-warning-soft text-warning rounded-full px-2.5 py-1 text-xs font-semibold">
                      {conta.esperandoCliente}{" "}
                      {conta.esperandoCliente === 1 ? "peça" : "peças"} com o
                      cliente
                    </span>
                  ) : null}

                  {sobram > 0 ? (
                    <Link
                      href={`?aba=social&situacao=todos&cliente=${conta.clienteId}`}
                      className="text-accent-strong text-xs font-semibold hover:underline"
                      scroll={false}
                    >
                      Todos os meses →
                    </Link>
                  ) : null}
                </div>

                <ul className="grid grid-cols-[repeat(auto-fill,minmax(0,250px))] gap-2.5">
                  {naFaixa.map((m) => (
                    <li key={m.taskId}>
                      <CartaoDoMes
                        mes={m}
                        clienteId={conta.clienteId}
                        vertentesDaConta={todos
                          .map((x) => x.vertente?.nome)
                          .filter((n): n is string => !!n)}
                        temRelatorio={
                          relatorios[
                            `${conta.clienteId}|${m.mes.slice(0, 7)}`
                          ] === true
                        }
                      />
                    </li>
                  ))}
                  {/* O MÊS QUE SÓ TEM POST EXTRA fica no bloco da conta, junto
                      dos outros meses (pedido do usuário). */}
                  {extras
                    .filter((e) => e.clienteId === conta.clienteId)
                    .map((e) => (
                      <li key={`extra-${e.mes}`}>
                        <Link
                          href={`/painel/social-media?mes=${e.mes}&cliente=${conta.clienteId}`}
                          className="bg-surface-card hover:bg-muted block h-full space-y-2 rounded-xl border p-3 transition-colors"
                        >
                          <span className="text-text-primary block text-sm font-semibold capitalize">
                            {format(parseISO(`${e.mes}-01`), "MMMM yyyy", {
                              locale: ptBR,
                            })}
                          </span>
                          <span className="text-text-secondary block text-[11px]">
                            {e.quantos === 1
                              ? "1 post extra"
                              : `${e.quantos} posts extras`}
                          </span>
                        </Link>
                      </li>
                    ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}

      {situacao !== "arquivados" && contas.length > 0 ? (
        <p className="text-text-muted text-xs">
          Um mês concluído sai desta lista depois de 12 meses e passa a aparecer
          em Arquivados. Nada dele é apagado.
        </p>
      ) : null}
    </div>
  );
}

function CartaoDoMes({
  mes,
  clienteId,
  temRelatorio,
  vertentesDaConta,
}: {
  mes: MesNaArvore;
  clienteId: string;
  temRelatorio: boolean;
  vertentesDaConta: string[];
}) {
  const fracao = mes.pecas === 0 ? null : mes.aprovadas / mes.pecas;

  // O TOM É O ESTADO, e a ordem das perguntas é a da urgência: peça esperando
  // o cliente ganha de tudo (é o que cobra), depois concluído, depois em
  // produção, e o cinza para o mês que nasceu e ainda não tem peça.
  const tom =
    mes.esperandoCliente > 0
      ? { fio: "bg-warning", texto: "text-warning" }
      : mes.concluido
        ? { fio: "bg-success", texto: "text-success" }
        : mes.pecas > 0
          ? { fio: "bg-action", texto: "text-action-text" }
          : { fio: "bg-neutral", texto: "text-neutral" };

  return (
    <Link
      href={`?aba=social&mes=${mes.mes.slice(0, 7)}&cliente=${clienteId}${
        mes.vertente ? `&vertente=${mes.vertente.id}` : ""
      }`}
      className={cn(
        "hover:bg-muted block space-y-2 rounded-xl border p-3 transition-colors",
        mes.arquivadaEm ? "bg-muted" : "bg-surface-card",
      )}
    >
      <span className="flex items-baseline gap-1.5">
        <span className="text-text-primary text-sm font-semibold">
          {comInicialMaiuscula(
            format(parseISO(mes.mes), "MMMM", { locale: ptBR }),
          )}
        </span>
        <span className="text-text-muted text-[11px]">
          {format(parseISO(mes.mes), "yyyy")}
        </span>
        <span className="grow" />
        <span
          className={cn("text-[11px] font-semibold tabular-nums", tom.texto)}
        >
          {mes.pecas === 0 ? "—" : `${mes.aprovadas}/${mes.pecas}`}
        </span>
      </span>

      {mes.vertente ? (
        <span className="text-text-primary flex items-center gap-1.5 text-xs font-medium">
          <span
            aria-hidden
            className={cn(
              "size-2 shrink-0 rounded-full",
              tomDoBullet(mes.vertente.nome, vertentesDaConta),
            )}
          />
          <span className="truncate">{mes.vertente.nome}</span>
        </span>
      ) : null}

      {/* O FIO É `aria-hidden` porque a fração acima já diz o número, e um
          `progressbar` aqui faria o leitor de tela ouvir "4 de 18" duas vezes
          em cada um dos quatro cartões. */}
      <span
        aria-hidden
        className="bg-border block h-1.5 overflow-hidden rounded-full"
      >
        <span
          className={cn("block h-full rounded-full", tom.fio)}
          style={{
            width: fracao === null ? "0%" : `${Math.round(fracao * 100)}%`,
          }}
        />
      </span>

      <span className="text-text-secondary flex items-center gap-1.5 text-[11px]">
        {mes.arquivadaEm ? (
          <>
            <Archive aria-hidden className="size-3 shrink-0" />
            Arquivado
          </>
        ) : mes.concluido ? (
          <>
            <CheckCircle2
              aria-hidden
              className="text-success size-3 shrink-0"
            />
            Concluído
          </>
        ) : (
          <span className="truncate">{oQueEstaAcontecendo(mes)}</span>
        )}
      </span>

      {mes.concluido && !mes.arquivadaEm && !temRelatorio ? (
        <span className="text-warning flex items-center gap-1.5 text-[11px] font-medium">
          <BarChart3 aria-hidden className="size-3 shrink-0" />
          Relatório pendente
        </span>
      ) : null}
    </Link>
  );
}

function oQueEstaAcontecendo(mes: MesNaArvore): string {
  if (mes.esperandoCliente > 0) {
    return `${mes.esperandoCliente} ${mes.esperandoCliente === 1 ? "peça" : "peças"} com o cliente`;
  }
  if (mes.pecas === 0) return "Aberto, sem peça ainda";
  if (!mes.fase) return `${mes.aprovadas} de ${mes.pecas} aprovadas`;
  // SEM DONO A FRASE DIZ ISSO, e não some: etapa sem responsável não aparece
  // no "Minhas Tasks" de ninguém, e é o pior tipo de trabalho — o que existe e
  // ninguém sabe que é seu. É a mesma decisão do Resumo da Agência.
  return `${mes.fase.titulo} · ${mes.fase.responsavel ?? "sem dono"}`;
}

function comInicialMaiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
