"use client";

import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import Link from "next/link";
import { ChevronRight, ListChecks, Lock, Link2 } from "lucide-react";

import { AcoesDaSubtarefa } from "@/components/shared/acoes-da-subtarefa";
import { Cronometro } from "@/components/shared/cronometro";
import { UserAvatarGroup } from "@/components/shared/user-avatar";
import { DateBadge } from "@/components/shared/date-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { GrupoDobravel } from "@/components/shared/grupo-dobravel";
import { useCliqueNoCartao } from "@/components/shared/clique-no-cartao";
import { LinhaDeTrabalho } from "@/components/shared/linha-de-trabalho";
import { PriorityBadge } from "@/components/shared/priority-badge";
import {
  StatusBadge,
  classesDaCaixaDeStatus,
  iconeDoStatus,
} from "@/components/shared/status-badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { situacaoDoPrazo } from "@/lib/dominio/tasks";
import { ROTULO_DA_APROVACAO } from "@/lib/tasks/state-machine";
import { ANCORAS, ancora } from "@/lib/tour/ancoras";
import { cn } from "@/lib/utils";

import type { Prazos } from "@/lib/dados/minhas-tasks";

import {
  ICONE_DA_AREA,
  STATUS_EM_ORDEM,
  areaDaLinha,
  destinoDaEtapa,
  type LinhaPessoal,
} from "./linhas";

export function MinhaLista({
  linhas,
  prazos,
  usuarioId,
  souGestor,
  souDaEquipe,
  aoAbrir,
}: {
  linhas: LinhaPessoal[];
  prazos: Prazos;
  usuarioId: string;
  souGestor: boolean;
  souDaEquipe?: boolean;
  aoAbrir: (taskId: string) => void;
}) {
  if (linhas.length === 0) {
    return (
      <EmptyState
        className="bg-card rounded-card shadow-cartao border-solid"
        icon={ListChecks}
        title="Nada por aqui"
        description="Nenhuma etapa sua com este filtro. Troque o foco no cabeçalho para ver o resto."
      />
    );
  }

  const porStatus = STATUS_EM_ORDEM.map(({ status, titulo }) => ({
    status,
    titulo,
    // GRUPO VAZIO SOME, em vez de virar um cabeçalho com nada embaixo. É a
    // decisão da lista da Gestão de Tasks, e a mesma dos blocos de exceção da
    // Home: quem não tem etapa em ajustes não precisa ler todo dia que não
    // tem.
    itens: linhas.filter((l) => l.subtarefa.status === status),
  })).filter((g) => g.itens.length > 0);

  const agrupar = porStatus.length > 0;

  return (
    <div className="space-y-5">
      {porStatus.map((grupo) => {
        const conteudo = (
          <Linhas
            linhas={grupo.itens}
            prazos={prazos}
            usuarioId={usuarioId}
            souGestor={souGestor}
            souDaEquipe={souDaEquipe}
            aoAbrir={aoAbrir}
            mostrarStatus={!agrupar}
          />
        );

        // Só sobra sem cabeçalho a lista sem nenhum grupo, que é a lista
        // vazia — e aí não há o que desenhar de qualquer forma.
        if (!agrupar) return <div key={grupo.status}>{conteudo}</div>;

        return (
          <GrupoDobravel
            key={grupo.status}
            // A CHAVE É O VALOR DO STATUS e não o rótulo: "Iniciar" muda de
            // palavra, `nao_iniciada` não — e é ela que fica no link.
            chave={grupo.status}
            titulo={grupo.titulo}
            contagem={grupo.itens.length}
            caixa={classesDaCaixaDeStatus(grupo.status)}
            icone={iconeDoStatus(grupo.status)}
          >
            {conteudo}
          </GrupoDobravel>
        );
      })}
    </div>
  );
}

function Linhas({
  linhas,
  prazos,
  usuarioId,
  souGestor,
  souDaEquipe,
  aoAbrir,
  mostrarStatus,
}: {
  linhas: LinhaPessoal[];
  prazos: Prazos;
  usuarioId: string;
  souGestor: boolean;
  souDaEquipe?: boolean;
  aoAbrir: (taskId: string) => void;
  mostrarStatus: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      {/* UMA LINHA POR DEMANDA (pedido do usuário), como no board: a lista
          por etapa repetia a mesma demanda em V1, V2, V3. O clique abre a
          demanda inteira na visão lateral. */}
      {/* UMA LINHA POR ETAPA (pedido do usuário): a demanda
          em cima, pequena, e a etapa em destaque. Cada etapa conta no status
          dela — quem já fez parte da demanda aparece com o que fez. */}
      {linhas.map((linha) => {
        const sub = linha.subtarefa;
        return (
          <button
            key={linha.chave}
            type="button"
            onClick={() => aoAbrir(linha.taskId)}
            className="bg-card hover:border-accent-strong flex w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left shadow-xs transition-colors"
          >
            <span className="min-w-0 flex-1">
              <span className="text-muted-foreground block truncate text-[11px] font-medium uppercase">
                {linha.demanda.titulo}
              </span>
              <span className="block truncate text-sm font-medium">
                {sub.etapaDeCima ? (
                  <span className="text-muted-foreground font-normal">
                    {sub.etapaDeCima} ›{" "}
                  </span>
                ) : null}
                {sub.titulo}
                <span className="text-muted-foreground font-normal">
                  {linha.demanda.cliente ? ` · ${linha.demanda.cliente}` : ""}
                </span>
              </span>
            </span>
            {sub.prazo ? (
              <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                {sub.prazo.slice(8, 10)}/{sub.prazo.slice(5, 7)}/
                {sub.prazo.slice(2, 4)}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function LinhaDaLista({
  linha,
  indice,
  prazos,
  usuarioId,
  souGestor,
  souDaEquipe,
  aoAbrir,
  mostrarStatus,
}: {
  linha: LinhaPessoal;
  indice: number;
  prazos: Prazos;
  usuarioId: string;
  souGestor: boolean;
  souDaEquipe?: boolean;
  aoAbrir: (taskId: string) => void;
  mostrarStatus: boolean;
}) {
  const sub = linha.subtarefa;
  const dono = sub.responsavel ?? null;
  const pessoasDaLinha = [
    ...(dono ? [dono] : []),
    ...linha.demanda.outros.filter((p) => p.id !== dono?.id),
  ];
  const situacao = situacaoDoPrazo(
    sub.prazo,
    sub.status === "concluida",
    prazos.hoje,
    prazos.fimDaSemana,
  );
  const cliqueNaLinha = useCliqueNoCartao(() => aoAbrir(linha.taskId));

  // A PORTA DA ÁREA, e o ÍCONE SAI DO MESMO MAPA que o chip da busca global e
  // o cabeçalho de área usam: um segundo desenho para a mesma área é a
  // divergência que `ICONE_DA_AREA` nasceu para desfazer, depois de três
  // cópias das quais duas já tinham divergido.
  const destino = destinoDaEtapa(linha);
  const IconeDaArea = ICONE_DA_AREA[areaDaLinha(linha)];

  return (
    <LinhaDeTrabalho
      /* O CARTÃO INTEIRO ABRE A DEMANDA. O nome continua sendo o botão
               de verdade — é ele a parada de Tab —, e o contêiner só
               acrescenta a superfície para o mouse. */
      {...cliqueNaLinha}
      {...(indice === 0 ? ancora(ANCORAS.etapaDaLista) : {})}
      className={cn(
        "bg-card rounded-card shadow-cartao hover:border-accent-strong/40 cursor-pointer border p-3.5 transition-colors",
        situacao === "atrasada" &&
          "bg-danger-soft border-danger border-l-4 pl-2.5",
      )}
      status={mostrarStatus ? <StatusBadge status={sub.status} /> : null}
      nome={
        <>
          <button
            type="button"
            className="hover:text-accent-strong block max-w-full truncate text-left text-sm font-medium"
            onClick={() => aoAbrir(linha.taskId)}
          >
            {sub.titulo}
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <p className="text-muted-foreground flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 text-xs">
              {linha.demanda.cliente ? (
                <>
                  <span className="truncate">{linha.demanda.cliente}</span>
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
              {linha.demanda.minhas > 1 ? (
                <span className="shrink-0">
                  {" "}
                  · {linha.demanda.minhas} etapas minhas aqui
                </span>
              ) : null}
              {destino ? (
                <Link
                  href={destino.href}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-blue-soft text-accent-strong ms-1 inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium"
                  title={destino.titulo}
                >
                  <IconeDaArea aria-hidden className="size-3" />
                  {destino.rotulo}
                </Link>
              ) : null}
            </p>

            {/* QUEM ESTÁ NA DEMANDA, COM O DONO DA ETAPA NA FRENTE. A pilha
                mostrava só "os outros", e a linha da própria pessoa saía com
                a foto de quem NÃO faz aquela etapa (relato do usuário: "aqui
                aparece só a foto da Monique, mas essa etapa é minha"). */}
            {pessoasDaLinha.length > 0 ? (
              <UserAvatarGroup
                max={4}
                users={pessoasDaLinha.map((p) => ({
                  name: p.nome,
                  src: p.avatar_url,
                }))}
              />
            ) : null}
          </div>
        </>
      }
      prioridade={<PriorityBadge priority={sub.prioridade} />}
      vencimento={
        <>
          {/* DateBadge é para prazo a vencer; etapa concluída mostra a data
                    crua, senão o passado apareceria em vermelho como atraso. */}
          {sub.prazo ? (
            sub.status === "concluida" ? (
              <span className="text-muted-foreground text-xs tabular-nums">
                {format(parseISO(sub.prazo), "dd/MM/yy", {
                  locale: ptBR,
                })}
              </span>
            ) : (
              <DateBadge date={sub.prazo} />
            )
          ) : (
            <span className="text-muted-foreground text-xs">Sem prazo</span>
          )}
        </>
      }
      extras={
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

          {/* O relógio corre enquanto a etapa está em andamento. Fica à
                    vista para a pessoa reparar que esqueceu a etapa aberta — é o
                    que impede o número de chegar pronto e estranho no diálogo de
                    conclusão. */}
          <Cronometro dados={sub} agoraDoServidor={prazos.agora} />

          <AcoesDaSubtarefa
            subtarefa={sub}
            usuarioId={usuarioId}
            souGestor={souGestor}
            souDaEquipe={souDaEquipe}
            rodadaPendenteId={
              sub.rodadas.find((r) => r.status === "pendente")?.id ?? null
            }
          />
        </>
      }
    />
  );
}
