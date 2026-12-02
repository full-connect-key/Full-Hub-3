"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { ArrowRight, CalendarDays, Clock, type LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { BotaoDeNovaTask } from "@/components/shared/botao-de-nova-task";
import { PageHeader } from "@/components/shared/page-header";
import { EmAndamentoAgora } from "../_blocos/em-andamento-agora";
import { QuemEstaForaHoje } from "../_blocos/quem-esta-fora-hoje";
import type { ResumoDaHome } from "@/lib/dados/home";
import type { EtapaEmAndamento } from "@/lib/dados/minhas-tasks";
import { ROTULOS_DE_FOCO, type FocoDoDia } from "@/lib/dominio/tasks";
import type { ItemDeCalendario } from "@/lib/dados/tasks";
import type { Prazos } from "@/lib/dados/minhas-tasks";
import type { ItemDoDia } from "@/lib/dados/minhas-tasks";
import type { NovidadeDeArea } from "@/lib/dados/novidades";
import { cn } from "@/lib/utils";

import { CalendarioDeTasks } from "../gestao-tasks/calendario";
import { BoardDeEtapas } from "./board-de-etapas";
import { destinoDaEtapa, type LinhaPessoal } from "./linhas";
import { Novidades } from "./novidades";
import { MeuDia } from "./meu-dia";
import { MinhaLista } from "./minha-lista";
import { PainelLateralDaTask } from "./painel-lateral";
import {
  SeletorDeVisao,
  type Visao,
} from "@/components/shared/seletor-de-visao";

const LADRILHOS = [
  { id: "hoje", Icone: CalendarDays, tom: "bg-action-soft text-action-text" },
  { id: "atrasadas", Icone: Clock, tom: "bg-danger-soft text-danger" },
] as const satisfies readonly {
  id: FocoDoDia;
  Icone: LucideIcon;
  tom: string;
}[];

export function PainelPessoal({
  linhas,
  novidades,
  itensDeCalendario,
  itensDoDia,
  contadores,
  prazos,
  usuarioId,
  souGestor,
  primeiroNome,
  podeCriarTask,
  visao,
  foco,
  correndoAgora,
  foraHoje,
  saudacao,
  dataPorExtenso,
  barra,
  agoraDoServidor,
}: {
  linhas: LinhaPessoal[];
  itensDeCalendario: ItemDeCalendario[];
  itensDoDia: ItemDoDia[];
  novidades: NovidadeDeArea[];
  contadores: Record<FocoDoDia, number>;
  prazos: Prazos;
  usuarioId: string;
  souGestor: boolean;
  primeiroNome: string;
  podeCriarTask: boolean;
  visao: Visao;
  foco: FocoDoDia | null;
  /** A etapa que está com o relógio correndo — a que está andando há mais tempo. */
  correndoAgora: EtapaEmAndamento | null;
  foraHoje: ResumoDaHome["fora_hoje"];
  /** "Bom dia" / "Boa tarde" / "Boa noite", decidido NO SERVIDOR. */
  saudacao: string;
  barra?: React.ReactNode;
  /** "Terça, 29 de setembro", já no locale pt-BR e no fuso da agência. */
  dataPorExtenso: string;
  agoraDoServidor: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const parametros = useSearchParams();

  const [taskEscolhida, setTaskAberta] = useState<string | null>(null);

  const taskAberta = taskEscolhida ?? parametros.get("task");

  // DERIVADO e não guardado, que é a regra desta casa: o destino é uma função
  // da task aberta, e um segundo estado ao lado dela seria a segunda verdade
  // sobre para onde o painel leva.
  const linhaAberta = taskAberta
    ? linhas.find((l) => l.taskId === taskAberta)
    : undefined;
  const destinoDaTaskAberta = linhaAberta ? destinoDaEtapa(linhaAberta) : null;

  function navegar(mudancas: Record<string, string | null>) {
    const proximos = new URLSearchParams(parametros.toString());
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor === null) proximos.delete(chave);
      else proximos.set(chave, valor);
    }
    router.replace(`${pathname}?${proximos.toString()}`, { scroll: false });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${saudacao},`}
        titleSecundario={primeiroNome}
        subtitulo={
          <>
            {/* `capitalize` do CSS sobe a primeira letra de CADA palavra, e o
                que sai é "Quarta-Feira, 30 De Setembro". O date-fns em pt-BR
                devolve tudo minúsculo de propósito; o que falta é a primeira
                letra da FRASE, que é `first-letter`. */}
            <span className="inline-block first-letter:uppercase">
              {dataPorExtenso}
            </span>
            {contadores.semana > 0 ? (
              <>
                {" · "}
                <button
                  type="button"
                  data-foco="semana"
                  aria-pressed={foco === "semana"}
                  onClick={() =>
                    navegar({ foco: foco === "semana" ? null : "semana" })
                  }
                  className="text-accent-strong hover:underline"
                >
                  {contadores.semana} etapas suas nesta semana
                </button>
              </>
            ) : null}
          </>
        }
      />

      {barra}

      <Novidades novidades={novidades} />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_306px]">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <MeuDia
            itens={itensDoDia}
            primeiroNome={primeiroNome}
            usuarioId={usuarioId}
            souGestor={souGestor}
          />
        </div>

        <div className="min-w-0 space-y-5 lg:col-span-2 lg:col-start-1 lg:row-start-2">
          <div className="flex flex-wrap items-center gap-3">
            <SeletorDeVisao
              atual={visao}
              aoTrocar={(v) => navegar({ visao: v })}
            />

            {foco ? (
              <Badge variant="secondary">
                Filtrando por {ROTULOS_DE_FOCO[foco].toLowerCase()}
              </Badge>
            ) : null}
          </div>

          {visao === "board" ? (
            <BoardDeEtapas
              linhas={linhas}
              prazos={prazos}
              usuarioId={usuarioId}
              souGestor={souGestor}
              aoAbrir={setTaskAberta}
            />
          ) : null}

          {visao === "lista" ? (
            <MinhaLista
              linhas={linhas}
              prazos={prazos}
              usuarioId={usuarioId}
              souGestor={souGestor}
              aoAbrir={setTaskAberta}
            />
          ) : null}

          {visao === "calendario" ? (
            <CalendarioDeTasks
              itens={itensDeCalendario}
              prazos={prazos}
              aoAbrir={setTaskAberta}
            />
          ) : null}

        </div>

        <aside className="flex flex-col gap-2.5 lg:col-start-2 lg:row-start-1">
          {/* A PÍLULA DE AÇÃO ABRE A COLUNA, como no desenho. Ela só aparece
              para quem faz Atendimento — `tasks_insert` é quem recusa de
              verdade, e isto evita oferecer um caminho sem saída. */}
          {podeCriarTask ? (
            <BotaoDeNovaTask className="w-full" destaque />
          ) : null}

          <div className="grid grid-cols-2 gap-2.5">
            {LADRILHOS.map(({ id, Icone, tom }) => {
              const ativo = foco === id;
              const valor = contadores[id];
              return (
                <button
                  key={id}
                  type="button"
                  // Identifica o contador para o teste automatizado conferir
                  // que o número bate com o que a lista e o calendário mostram.
                  data-foco={id}
                  aria-pressed={ativo}
                  onClick={() => navegar({ foco: ativo ? null : id })}
                  className={cn(
                    // A SOMBRA ENTRA PARA IGUALAR: eles já eram brancos, e
                    // eram os únicos cartões da tela sem a elevação que o
                    // resto tem — o que os fazia parecer recortados na página
                    // em vez de pousados nela.
                    "bg-card rounded-card shadow-cartao border p-3 text-left transition-colors",
                    ativo
                      ? "border-accent-strong"
                      : "border-border hover:border-accent-strong/40",
                  )}
                >
                  <span className="flex items-center justify-between">
                    <span
                      className={cn(
                        "grid size-7 place-items-center rounded-lg",
                        tom,
                      )}
                    >
                      <Icone aria-hidden className="size-4" />
                    </span>
                    <ArrowRight
                      aria-hidden
                      className="text-text-muted size-3.5"
                    />
                  </span>
                  <span
                    className={cn(
                      "mt-2.5 block text-[26px] leading-none font-bold tracking-[-0.04em] tabular-nums",
                      id === "atrasadas" && valor > 0 && "text-destructive",
                    )}
                  >
                    {valor}
                  </span>
                  <span className="text-text-secondary mt-1 block text-xs font-semibold">
                    {ROTULOS_DE_FOCO[id]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* O MESMO componente da Home, com os mesmos dados. Ele já sabe
              sumir quando não há etapa correndo — e sumir é o certo: um cartão
              dizendo "nenhuma etapa em andamento" ocupa a primeira dobra todo
              dia para informar em alguns. */}
          <EmAndamentoAgora
            etapa={correndoAgora}
            agoraDoServidor={agoraDoServidor}
          />

          {foco ? (
            <button
              type="button"
              onClick={() => navegar({ foco: null })}
              className="text-text-muted hover:text-foreground self-start text-xs underline underline-offset-4"
            >
              Limpar filtro
            </button>
          ) : null}

          <QuemEstaForaHoje pessoas={foraHoje} />
        </aside>
      </div>

      <PainelLateralDaTask
        taskId={taskAberta}
        destino={destinoDaTaskAberta}
        aoFechar={() => {
          setTaskAberta(null);
          if (parametros.get("task")) navegar({ task: null });
        }}
      />
    </div>
  );
}
