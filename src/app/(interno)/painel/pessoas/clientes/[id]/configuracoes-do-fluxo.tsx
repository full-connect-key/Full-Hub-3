"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpRight,
  CircleAlert,
  Loader2,
  Lock,
  Repeat,
  Save,
  UserCheck,
  TriangleAlert,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { SecaoDoFormulario } from "@/components/shared/secao-do-formulario";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { chamarEMostrar } from "@/lib/acoes/cliente";
import { FUNCOES, ROTULOS_DE_FUNCAO } from "@/lib/dominio/equipe";
import { PRAZO_DE_APROVACAO_PADRAO } from "@/lib/dominio/fluxo-do-cliente";
import type { FluxoDeSocial } from "@/lib/dominio/social-flows";
import type {
  FluxoDaConta,
  PadroesDaConta,
  RecorrenciaDaConta,
} from "@/lib/dados/fluxo-do-cliente";
import type { TeamFuncao, UserRole } from "@/lib/supabase/database.types";

import {
  definirFuncaoDaConta,
  duplicarFluxoParaAConta,
  salvarPadroesDaConta,
} from "./acoes-do-fluxo";

const SEM_NINGUEM = "__sem__";

export type PessoaDaEquipe = {
  id: string;
  nome: string;
  funcao: TeamFuncao | null;
  role: UserRole;
};

export function ConfiguracoesDoFluxo({
  clienteId,
  padroes,
  fluxos,
  fluxosDeSocial,
  recorrencias,
  equipe,
  atendimento,
  observacoes,
  ehGestor,
}: {
  clienteId: string;
  padroes: PadroesDaConta;
  fluxos: FluxoDaConta[];
  fluxosDeSocial: FluxoDeSocial[];
  recorrencias: RecorrenciaDaConta[];
  equipe: PessoaDaEquipe[];
  /** O nome de `clients.responsavel_atendimento_id`, que não mora nesta tabela. */
  atendimento: string | null;
  observacoes: string | null;
  ehGestor: boolean;
}) {
  const router = useRouter();
  const [salvando, salvar] = useTransition();

  const [aprovador, setAprovador] = useState(
    padroes.linha?.aprovador_interno_id ?? SEM_NINGUEM,
  );
  const [pasta, setPasta] = useState(padroes.linha?.pasta_entrega_url ?? "");
  const [prazo, setPrazo] = useState(
    String(
      padroes.linha?.prazo_aprovacao_cliente_dias ?? PRAZO_DE_APROVACAO_PADRAO,
    ),
  );
  const [fluxoDeSocial, setFluxoDeSocial] = useState(
    padroes.linha?.social_flow_id ?? SEM_NINGUEM,
  );

  const fluxoEscolhido = fluxosDeSocial.find((f) => f.id === fluxoDeSocial);
  const fluxoForaDaLista = fluxoDeSocial !== SEM_NINGUEM && !fluxoEscolhido;

  const porFuncao = new Map(
    padroes.porFuncao.map((p) => [p.funcao, p.pessoa.id]),
  );

  // A gestão é quem decide rodada interna desde a 0029. Oferecer colaborador
  // aqui seria oferecer um aprovador que o banco recusa depois.
  const daGestao = equipe.filter(
    (p) => p.role === "desenvolvedor" || p.role === "socio",
  );

  function salvarEntrega() {
    salvar(async () => {
      const resultado = await chamarEMostrar(() =>
        salvarPadroesDaConta({
          client_id: clienteId,
          aprovador_interno_id: aprovador === SEM_NINGUEM ? null : aprovador,
          pasta_entrega_url: pasta.trim() || null,
          prazo_aprovacao_cliente_dias:
            Number(prazo) || PRAZO_DE_APROVACAO_PADRAO,
          social_flow_id: fluxoDeSocial === SEM_NINGUEM ? null : fluxoDeSocial,
        }),
      );
      if (resultado?.ok) router.refresh();
    });
  }

  function trocarFuncao(funcao: TeamFuncao, valor: string) {
    salvar(async () => {
      const resultado = await chamarEMostrar(() =>
        definirFuncaoDaConta({
          client_id: clienteId,
          funcao,
          user_id: valor === SEM_NINGUEM ? null : valor,
        }),
      );
      if (resultado?.ok) router.refresh();
    });
  }

  function duplicar(tipoId: string) {
    salvar(async () => {
      const resultado = await chamarEMostrar(() =>
        duplicarFluxoParaAConta(tipoId, clienteId),
      );
      if (resultado?.ok) router.refresh();
    });
  }

  const funcoesSemDono = new Set<TeamFuncao>();
  for (const fluxo of fluxos) {
    for (const etapa of fluxo.etapas) {
      if (etapa.semDono && etapa.funcao) funcoesSemDono.add(etapa.funcao);
    }
  }

  return (
    <div className="space-y-8">
      <SecaoDoFormulario numero={1} titulo="Responsáveis da conta">
        <div className="bg-card rounded-card shadow-cartao space-y-4 border p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {/* O ATENDIMENTO NÃO É CAMPO DESTA ABA, e é de propósito: ele é
                `clients.responsavel_atendimento_id`, a pessoa que o Portal avisa
                quando o cliente comenta ou decide. Uma segunda coluna com o
                mesmo papel divergiria em silêncio da que o aviso usa. */}
            <div>
              <p className="text-muted-foreground text-xs">
                Atendimento desta conta
              </p>
              <p className="mt-0.5 text-sm">{atendimento ?? "—"}</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Trocado na aba Dados. É quem recebe os avisos do portal deste
                cliente.
              </p>
            </div>

            <div>
              <Label htmlFor="aprovador-da-conta">
                Aprovador interno padrão
              </Label>
              <Select
                value={aprovador}
                onValueChange={(valor) => {
                  setAprovador(valor);
                }}
                disabled={salvando}
              >
                <SelectTrigger
                  id="aprovador-da-conta"
                  aria-label="Aprovador interno padrão desta conta"
                  className="mt-1.5 w-full"
                >
                  <SelectValue placeholder="Sem preferência" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_NINGUEM}>Sem preferência</SelectItem>
                  {daGestao.map((pessoa) => (
                    <SelectItem key={pessoa.id} value={pessoa.id}>
                      {pessoa.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-muted-foreground mt-1 text-xs">
                Só aparece quem pode decidir uma aprovação interna. Salvo junto
                com a seção 3.
              </p>
            </div>
          </div>

          <div className="border-t pt-4">
            <p className="text-sm font-medium">
              Quem faz cada coisa nesta conta
            </p>
            <p className="text-muted-foreground mt-0.5 text-xs">
              A etapa que já tem uma pessoa escrita continua com ela. Isto
              preenche o que ficaria em branco.
            </p>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {FUNCOES.map((funcao) => {
                const escolhido = porFuncao.get(funcao) ?? SEM_NINGUEM;
                // Quem exerce a função na agência primeiro, o resto depois: é
                // sugestão e não trava — um designer escreve legenda no dia em
                // que precisar, e uma lista fechada obrigaria a mexer na ficha
                // da pessoa para resolver uma conta.
                const ordenada = [...equipe].sort((a, b) => {
                  const pesoA = a.funcao === funcao ? 0 : 1;
                  const pesoB = b.funcao === funcao ? 0 : 1;
                  return pesoA - pesoB || a.nome.localeCompare(b.nome, "pt-BR");
                });

                return (
                  <div key={funcao}>
                    <Label htmlFor={`funcao-${funcao}`} className="text-xs">
                      {ROTULOS_DE_FUNCAO[funcao]}
                      {funcoesSemDono.has(funcao) ? (
                        <span className="text-warning ml-1.5 inline-flex items-center gap-1 font-normal">
                          <TriangleAlert aria-hidden className="size-3" />
                          um fluxo pede, e a etapa nasce sem responsável
                        </span>
                      ) : null}
                    </Label>
                    <Select
                      value={escolhido}
                      onValueChange={(valor) => trocarFuncao(funcao, valor)}
                      disabled={salvando}
                    >
                      <SelectTrigger
                        id={`funcao-${funcao}`}
                        aria-label={`Quem faz ${ROTULOS_DE_FUNCAO[funcao]} nesta conta`}
                        className="mt-1 w-full"
                      >
                        <SelectValue placeholder="Ninguém definido" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SEM_NINGUEM}>
                          Ninguém definido
                        </SelectItem>
                        {ordenada.map((pessoa) => (
                          <SelectItem key={pessoa.id} value={pessoa.id}>
                            {pessoa.nome}
                            {pessoa.funcao && pessoa.funcao !== funcao
                              ? ` · ${ROTULOS_DE_FUNCAO[pessoa.funcao]}`
                              : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </SecaoDoFormulario>

      <SecaoDoFormulario
        numero={2}
        titulo="Fluxos desta conta"
        acao={
          <Button asChild variant="outline" size="sm">
            <Link href="/painel/gestao-tasks?aba=workflows">
              Editar fluxos
              <ArrowUpRight aria-hidden />
            </Link>
          </Button>
        }
      >
        {fluxos.length === 0 ? (
          <EmptyState
            title="Nenhum fluxo disponível"
            description="Os fluxos são as cadeias de etapas que uma demanda percorre. Eles são cadastrados em Workflows."
            className="bg-card rounded-card shadow-cartao border-solid"
          />
        ) : (
          <ul className="bg-card divide-y rounded-xl border">
            {fluxos.map((fluxo) => (
              <li
                key={fluxo.id}
                className="flex flex-wrap items-start gap-3 p-4"
              >
                <div className="min-w-[12rem] flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">{fluxo.nome}</p>
                    <Badge variant={fluxo.clientId ? "default" : "secondary"}>
                      {fluxo.clientId ? "Só desta conta" : "Vale para todos"}
                    </Badge>
                  </div>

                  {fluxo.etapas.length === 0 ? (
                    <p className="text-muted-foreground mt-1 text-xs">
                      Sem etapas cadastradas: uma demanda deste fluxo nasce
                      vazia.
                    </p>
                  ) : (
                    <ol className="mt-2 flex flex-wrap items-center gap-1.5">
                      {fluxo.etapas.map((etapa, indice) => (
                        <li
                          key={`${fluxo.id}-${indice}`}
                          className={
                            etapa.semDono
                              ? "bg-warning-soft text-warning inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs"
                              : "bg-muted text-text-secondary inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs"
                          }
                          title={
                            etapa.semDono && etapa.funcao
                              ? `Ninguém em ${ROTULOS_DE_FUNCAO[etapa.funcao]} nesta conta: esta etapa nasce sem responsável.`
                              : undefined
                          }
                        >
                          {etapa.semDono ? (
                            <CircleAlert aria-hidden className="size-3" />
                          ) : null}
                          {etapa.nome}
                          {etapa.requerAprovacao ? (
                            <Lock aria-hidden className="size-3" />
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                {ehGestor && !fluxo.clientId ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={salvando}
                    onClick={() => duplicar(fluxo.id)}
                  >
                    {salvando ? (
                      <Loader2 aria-hidden className="animate-spin" />
                    ) : null}
                    Duplicar para esta conta
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </SecaoDoFormulario>

      <SecaoDoFormulario
        numero={3}
        titulo="Entrega, prazos e o que o cliente aprova"
      >
        <div className="bg-card rounded-card shadow-cartao space-y-4 border p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="pasta-da-conta">Pasta de entrega padrão</Label>
              <Input
                id="pasta-da-conta"
                value={pasta}
                onChange={(evento) => setPasta(evento.target.value)}
                placeholder="https://drive.google.com/…"
                disabled={salvando}
                className="mt-1.5"
              />
              <p className="text-muted-foreground mt-1 text-xs">
                Sugerida na abertura de toda demanda desta conta. A pasta de
                cada demanda continua sendo obrigatória e editável.
              </p>
            </div>

            <div>
              <Label htmlFor="prazo-da-conta">
                Prazo de resposta do cliente
              </Label>
              <div className="mt-1.5 flex items-center gap-2">
                <Input
                  id="prazo-da-conta"
                  type="number"
                  min={1}
                  max={365}
                  value={prazo}
                  onChange={(evento) => setPrazo(evento.target.value)}
                  disabled={salvando}
                  className="w-24 tabular-nums"
                />
                <span className="text-muted-foreground text-sm">dias</span>
              </div>
              <p className="text-muted-foreground mt-1 text-xs">
                Passado esse prazo, o material enviado a este cliente aparece
                como atrasado na fila de aprovações.
              </p>
            </div>
          </div>

          <div className="space-y-3 border-t pt-4">
            <div>
              <p className="text-sm font-medium">
                O fluxo de social desta conta
              </p>
              <p className="text-muted-foreground mt-0.5 text-xs">
                A corrente que os posts de cada mês desta conta percorrem, e o
                que dela espera o aval do cliente. Quem abre o mês pode escolher
                outro fluxo naquele mês.
              </p>
            </div>

            <Select
              value={fluxoDeSocial}
              onValueChange={setFluxoDeSocial}
              disabled={salvando}
            >
              <SelectTrigger
                aria-label="Fluxo de social desta conta"
                className="w-full"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM_NINGUEM}>O padrão da casa</SelectItem>
                {fluxosDeSocial.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {fluxoEscolhido ? (
              <div className="bg-card rounded-lg border p-3">
                <p className="text-xs">
                  {fluxoEscolhido.etapas.map((e, i) => (
                    <span key={e.nome}>
                      {i > 0 ? " → " : ""}
                      <span
                        className={
                          e.aprovacao_cliente
                            ? "text-warning font-medium"
                            : "text-text-secondary"
                        }
                      >
                        {e.nome}
                      </span>
                    </span>
                  ))}
                </p>
                {fluxoEscolhido.etapas.some((e) => e.aprovacao_cliente) ? (
                  <p className="text-warning mt-2 inline-flex items-start gap-1 text-xs">
                    <UserCheck aria-hidden className="mt-0.5 size-3 shrink-0" />
                    <span>
                      Nos elos em âmbar a corrente para e espera o cliente
                      aprovar. O texto de cada um passa a aparecer no portal
                      dele.
                    </span>
                  </p>
                ) : (
                  <p className="text-muted-foreground mt-2 text-xs">
                    Só o envio do material pronto passa pelo cliente.
                  </p>
                )}
              </div>
            ) : null}

            {fluxoForaDaLista ? (
              <p className="bg-warning-soft text-warning rounded-lg px-3 py-2 text-xs">
                Esta conta está combinada com um fluxo que foi desativado. Ele
                continua valendo para os meses que já abriram; para os próximos,
                escolha um da lista.
              </p>
            ) : null}

            <p className="text-muted-foreground text-xs">
              Vale para os meses abertos daqui em diante: o que já está aberto
              continua com a corrente que nasceu com ele.
            </p>

            <Button asChild variant="outline" size="sm">
              <Link href="/painel/social-media?aba=fluxos">
                Montar e editar fluxos
                <ArrowUpRight aria-hidden />
              </Link>
            </Button>
          </div>

          <div className="flex justify-end border-t pt-4">
            <Button onClick={salvarEntrega} disabled={salvando}>
              {salvando ? (
                <Loader2 aria-hidden className="animate-spin" />
              ) : (
                <Save aria-hidden />
              )}
              Salvar
            </Button>
          </div>
        </div>
      </SecaoDoFormulario>

      <SecaoDoFormulario
        numero={4}
        titulo="Demandas recorrentes"
        acao={
          <Button asChild variant="outline" size="sm">
            <Link href="/painel/gestao-tasks?aba=recorrencias">
              Editar recorrências
              <ArrowUpRight aria-hidden />
            </Link>
          </Button>
        }
      >
        {recorrencias.length === 0 ? (
          <EmptyState
            icon={Repeat}
            title="Esta conta não gera demanda sozinha"
            description="Uma recorrência é a regra que abre a mesma demanda todo mês, toda segunda ou todo dia 5."
            className="bg-card rounded-card shadow-cartao border-solid"
          />
        ) : (
          <ul className="bg-card divide-y rounded-xl border">
            {recorrencias.map((regra) => (
              <li
                key={regra.id}
                className="flex items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{regra.nome}</p>
                  <p className="text-muted-foreground text-xs">
                    {regra.frequencia}
                  </p>
                </div>
                <Badge variant={regra.ativo ? "success" : "secondary"}>
                  {regra.ativo ? "Ativa" : "Pausada"}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </SecaoDoFormulario>

      <SecaoDoFormulario numero={5} titulo="Particularidades da conta">
        <div className="bg-card rounded-card shadow-cartao border p-5">
          {observacoes?.trim() ? (
            <p className="text-sm whitespace-pre-wrap">{observacoes}</p>
          ) : (
            <p className="text-muted-foreground text-sm">
              Nada anotado ainda. O que estiver aqui aparece para quem abre uma
              demanda desta conta.
            </p>
          )}
          <p className="text-muted-foreground mt-3 text-xs">
            Escrito na aba Dados, no campo Observações: um segundo campo com o
            mesmo papel acabaria com duas versões da mesma combinação.
          </p>
        </div>
      </SecaoDoFormulario>
    </div>
  );
}
