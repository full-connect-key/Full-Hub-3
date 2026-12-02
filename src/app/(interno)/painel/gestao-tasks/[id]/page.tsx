import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarDays, Megaphone } from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { driveConfigurado } from "@/lib/drive/config";
import { ehGestor } from "@/lib/auth/roles";
import { campanhaDaTask } from "@/lib/dados/campanhas";
import { listarClientes } from "@/lib/dados/clientes";
import { listarEquipeAtiva } from "@/lib/dados/equipe";
import { feriadosDeClientes } from "@/lib/dados/calendario";
import { feriadosComNome } from "@/lib/dados/full-days";
import { prazosDeHoje, souDoAtendimento } from "@/lib/dados/minhas-tasks";
import { obterTask, urlsDosArquivos } from "@/lib/dados/tasks";
import { campanhasDaConta } from "@/lib/dados/campanhas";
import { vertentesDoCliente } from "@/lib/dados/vertentes";
import { listarWorkflows } from "@/lib/dados/workflows";
import { EXPLICACAO_DO_STATUS } from "@/lib/tasks/state-machine";

import { Comentarios } from "./comentarios";
import { HistoricoDaTask } from "./historico";
import { AcoesDaTask } from "./acoes-da-task";
import { PropriedadesDaTask } from "./propriedades";
import { PrincipalDaTask } from "./principal";
import { CabecalhoDaTask } from "./cabecalho-da-task";
import { ArquivosDaEntrega } from "./arquivos-da-entrega";
import { Referencias } from "./referencias";
import { Subtarefas } from "./subtarefas";
import { Voltar } from "@/components/shared/voltar";
import { demandasLigadasACampanhaDaTask, postDoExtra } from "@/lib/dados/tasks";
import { mapaDeFeriados } from "@/components/shared/aviso-de-feriado";
import { hojeNaAgencia } from "@/lib/dominio/datas";

export const metadata: Metadata = { title: "Task" };

export default async function PaginaDaTask({
  params,
}: PageProps<"/painel/gestao-tasks/[id]">) {
  const sessao = await exigirAcessoARota("/painel/gestao-tasks");
  const { id } = await params;

  const task = await obterTask(id);
  if (!task) notFound();

  // A JANELA DOS FERIADOS É LARGA DE PROPÓSITO, e ela é uma leitura só por
  // visita. A tabela `holidays` tem algumas dezenas de linhas e vai até 2030
  // (0038), então pedir quatro anos de uma vez custa o mesmo que pedir um mês
  // — e o campo de data aceita qualquer coisa que alguém digite: o prazo de
  // uma etapa pode ser retroativo, e um aviso que só conhece o futuro cala
  // justamente no caso em que a pessoa errou o ano.
  const hoje = hojeNaAgencia();
  const anoCorrente = Number(hoje.slice(0, 4));
  // As campanhas da conta, para o campo "Campanha" (0166).
  const campanhas = task.client_id
    ? await campanhasDaConta(task.client_id)
    : [];

  const [
    clientes,
    equipe,
    tipos,
    ehDoAtendimento,
    vertentes,
    feriados,
    feriadosPorConta,
  ] = await Promise.all([
    listarClientes(),
    listarEquipeAtiva(),
    listarWorkflows(task.client_id),
    souDoAtendimento(),
    // AS VERTENTES SÃO DA CONTA DESTA DEMANDA, e a leitura devolve lista
    // vazia quando ela ainda não tem cliente — que é o rascunho recém-aberto.
    // Ela traz as desativadas junto, e quem decide o que o seletor oferece é
    // `vertentesParaEscolher()`: a frente que a conta tirou do ar sai da
    // lista, menos quando é justamente a que esta demanda já aponta.
    vertentesDoCliente(task.client_id),
    feriadosComNome(`${anoCorrente - 1}-01-01`, `${anoCorrente + 3}-12-31`),
    // A MESMA JANELA, pela mesma razão: o campo aceita o que for digitado, e
    // um aviso que só conhece o futuro fica calado justamente quando alguém
    // erra o ano.
    feriadosDeClientes(`${anoCorrente - 1}-01-01`, `${anoCorrente + 3}-12-31`),
  ]);

  const urls = await urlsDosArquivos(
    task.referencias.filter((r) => r.tipo === "arquivo").map((r) => r.url),
  );

  const souGestor = ehGestor(sessao.profile.role);

  // Rascunho é `publicada_em is null` (migration 0028). A RLS já garante que
  // só quem criou chega até aqui; esta linha decide o que a TELA mostra.
  const ehRascunho = task.publicada_em === null;

  // Espelha a regra do RLS: mexer na Task é do Atendimento e da gestão.
  // Trabalhar nas subtarefas é de quem é responsável por elas — e isso o
  // componente de ações resolve linha a linha. Ver é aberto para toda a
  // equipe; o banco é quem barra de verdade.
  const podeGerenciar = ehDoAtendimento || souGestor;

  // A CAMPANHA DESTA DEMANDA, quando ela veio de uma (0051). É o outro lado
  // do "Abrir a demanda" que a tela da campanha oferece: quem clica numa
  // etapa em Minhas Tasks chega aqui, e daqui precisa alcançar o lugar onde
  // se sobe a arte. Sem este botão, o caminho era o menu e uma busca na lista.
  const campanha = await campanhaDaTask(task.id);
  const postExtra = await postDoExtra(task.id);
  // AS DEMANDAS LIGADAS À CAMPANHA (0166) moram aqui dentro — o board não as
  // mostra soltas (pedido do usuário).
  const ligadas = campanha ? await demandasLigadasACampanhaDaTask(task.id) : [];

  const particularidades = task.client_id
    ? (clientes.find((c) => c.id === task.client_id)?.observacoes?.trim() ??
      null)
    : null;

  // A linha de contexto, montada só com o que existe.
  const contexto = [
    task.cliente?.nome_empresa,
    task.data_fim
      ? `${format(parseISO(task.data_inicio), "dd/MM/yy", { locale: ptBR })} → ${format(parseISO(task.data_fim), "dd/MM/yy", { locale: ptBR })}`
      : null,
    task.subtarefasTotal > 0
      ? `${task.subtarefasConcluidas} de ${task.subtarefasTotal} concluída${task.subtarefasTotal === 1 ? "" : "s"}`
      : null,
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Voltar para="/painel/gestao-tasks" rotulo="Gestão de Tasks" />

        {ehRascunho ? (
          <Badge variant="outline" className="uppercase">
            Rascunho
          </Badge>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <StatusBadge status={task.status} />
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              {EXPLICACAO_DO_STATUS[task.status]}
            </TooltipContent>
          </Tooltip>
        )}

        {/* OS PEDAÇOS VAZIOS NÃO APARECEM. Num rascunho recém-aberto não há
            cliente, não há período e não há etapa — e "— · — · 0 de 0" é uma
            linha que só informa que a tela não tem o que dizer. */}
        {contexto.length > 0 ? (
          <span className="text-muted-foreground text-sm">
            {contexto.join(" · ")}
          </span>
        ) : null}

        {!podeGerenciar ? (
          <span className="text-muted-foreground text-xs">
            Você vê a demanda inteira; edita as subtarefas que são suas.
          </span>
        ) : null}

        {/* O SOCIAL DESTA TASK, a um clique (pedido do usuário): o post extra
            abre direto no post; o mês de social abre o calendário dele. */}
        {postExtra ? (
          <Button asChild variant="outline" size="sm" className="ml-auto">
            <Link href={postExtra}>
              <CalendarDays aria-hidden className="size-4" />
              Abrir o post
            </Link>
          </Button>
        ) : task.social_do_mes && task.client_id ? (
          <Button asChild variant="outline" size="sm" className="ml-auto">
            <Link
              href={`/painel/social-media?mes=${task.social_do_mes.slice(0, 7)}&cliente=${task.client_id}`}
            >
              <CalendarDays aria-hidden className="size-4" />
              Abrir o social
            </Link>
          </Button>
        ) : null}
        {campanha ? (
          <Button asChild variant="outline" size="sm" className="ml-auto">
            <Link href={`/painel/aprovacoes/campanhas/${campanha.id}`}>
              <Megaphone aria-hidden className="size-4" />
              Ver campanha
            </Link>
          </Button>
        ) : null}
      </div>

      <CabecalhoDaTask
        task={task}
        podeEditar={podeGerenciar}
        temEtapas={task.subtarefas.length > 0}
        contaTemVertente={vertentes.length > 0}
      />

      {/* As propriedades vêm ANTES das abas, e fora delas.
          Elas descrevem a demanda inteira — trocar para o Histórico e perder
          de vista o cliente e o prazo é perder o contexto do que se está
          lendo. Só o CONTEÚDO (trabalho / histórico) troca. */}
      <PropriedadesDaTask
        task={task}
        clientes={clientes
          .filter((c) => c.ativo)
          .map((c) => ({ id: c.id, nome_empresa: c.nome_empresa }))}
        tipos={tipos.map((t) => ({
          id: t.id,
          nome: t.nome,
          // As etapas que entregam mais de uma peça (0140): é por elas que
          // o seletor sabe se tem o que perguntar antes de aplicar.
          multiplicam: t.workflow?.multiplicam ?? [],
        }))}
        vertentes={vertentes}
        campanhas={campanhas}
        podeEditar={podeGerenciar}
        driveLigado={driveConfigurado()}
      />

      {ligadas.length > 0 ? (
        <section className="bg-surface-card rounded-card shadow-cartao space-y-3 border p-4">
          <h2 className="text-sm font-semibold">
            Demandas desta campanha
            <span className="text-text-muted ml-2 font-normal tabular-nums">
              {ligadas.length}
            </span>
          </h2>
          <ul className="divide-border divide-y">
            {ligadas.map((d) => (
              <li key={d.id} className="flex items-center gap-3 py-2">
                <Link
                  href={`/painel/gestao-tasks/${d.id}`}
                  className="min-w-0 flex-1 text-sm font-medium hover:underline"
                >
                  {d.titulo || "Sem título"}
                </Link>
                <StatusBadge status={d.status as typeof task.status} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* AS PARTICULARIDADES DA CONTA, onde elas decidem alguma coisa (0064).
          Elas são `clients.observacoes` e existem desde o Sprint 2 — na ficha
          do cliente, que é uma tela que quem abre a demanda não visita. O que
          faltava não era a coluna: era ela aparecer aqui, antes das etapas,
          que é onde "esta conta não aprova arte na sexta" muda o que a pessoa
          faz em seguida.

          Fica FORA das abas, com as propriedades, porque descreve a conta
          inteira e não o trabalho; e só aparece quando há o que dizer, como
          todo bloco de exceção do produto. */}
      {particularidades ? (
        <section
          aria-labelledby="particularidades-da-conta"
          className="bg-blue-soft rounded-xl p-4"
        >
          <h2
            id="particularidades-da-conta"
            className="text-text-primary text-xs font-semibold"
          >
            Particularidades desta conta
          </h2>
          <p className="text-text-secondary mt-1 text-sm whitespace-pre-wrap">
            {particularidades}
          </p>
        </section>
      ) : null}

      <div className="min-w-0">
        <Tabs defaultValue="trabalho">
          <TabsList>
            <TabsTrigger value="trabalho">Trabalho</TabsTrigger>
            <TabsTrigger value="historico">Histórico</TabsTrigger>
          </TabsList>

          <TabsContent value="trabalho" className="space-y-8 pt-4">
            <PrincipalDaTask task={task} podeEditar={podeGerenciar} />

            <Subtarefas
              taskId={task.id}
              subtarefas={task.subtarefas}
              equipe={equipe.map((p) => ({
                id: p.id,
                nome: p.nome,
                avatar_url: p.avatar_url,
              }))}
              podeGerenciar={podeGerenciar}
              souGestor={souGestor}
              usuarioId={sessao.usuarioId}
              feriados={mapaDeFeriados(feriados)}
              /* RECORTADO NA CONTA DESTA DEMANDA, aqui e não dentro do
                   componente: quem sabe de quem é a demanda é esta tela. Uma
                   demanda sem cliente — o rascunho antes de alguém escolher —
                   não tem feriado de conta a avisar, e aí o aviso continua
                   respondendo pela agência. */
              feriadosDoCliente={
                task.client_id
                  ? mapaDeFeriados(feriadosPorConta[task.client_id] ?? [])
                  : undefined
              }
              /* Hoje e agora saem do SERVIDOR e descem prontos, como em
                   toda tela do produto: se cada navegador lesse o próprio
                   relógio, o cronômetro renderizado aqui e o hidratado lá
                   começariam de números diferentes. É a mesma régua que
                   Minhas Tasks usa — e ela mora na camada de dados porque
                   ler o relógio é efeito, e o compilador do React recusa uma
                   chamada dessas no corpo de um componente. */
              agoraDoServidor={prazosDeHoje().agora}
            />

            {/* OS ARQUIVOS FINAIS VÊM DEPOIS DAS ETAPAS E ANTES DAS
                  REFERÊNCIAS, e a ordem é o que cada seção é: as etapas
                  produzem o material, esta seção o reúne, e a referência é
                  material de APOIO — que a 0015 já separa do material final
                  em quantas palavras ("o endereço do material final, um só,
                  separado das referências de apoio"). */}
            <ArquivosDaEntrega subtarefas={task.subtarefas} />

            <Referencias
              taskId={task.id}
              referencias={task.referencias}
              urls={urls}
              podeEditar={podeGerenciar}
            />

            <Comentarios
              taskId={task.id}
              comentarios={task.comentarios}
              usuarioId={sessao.usuarioId}
              podeModerar={souGestor}
            />

            <AcoesDaTask
              task={task}
              podeExcluir={souGestor}
              podeConfigurarRecorrencia={podeGerenciar}
            />
          </TabsContent>

          <TabsContent value="historico" className="pt-4">
            <HistoricoDaTask eventos={task.historico} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
