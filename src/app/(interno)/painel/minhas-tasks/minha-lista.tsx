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

/**
 * Lista de Minhas Tasks — uma linha por ETAPA minha.
 *
 * "Conteúdo" e "Layout" da mesma demanda são dois itens, porque são dois
 * trabalhos com dois prazos que eu faço em dois momentos. A demanda vira a
 * linhagem embaixo do título, e clicar abre o painel com ela inteira: é lá
 * que se vê que as duas são da mesma mãe e o que as outras pessoas estão
 * fazendo nela.
 *
 * O botão de cada etapa sai de `AcoesDaSubtarefa`, o mesmo componente do
 * detalhe da Task e da fila de aprovações. Por isso "Concluir" nunca aparece
 * numa etapa que exige aprovação, e "Enviar ao cliente" nunca aparece aqui
 * — esse botão é do Desenvolvedor, na fila dele.
 */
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
  /**
   * A lista está mostrando a pauta de OUTRA pessoa (migration 0144, item 23).
   * Só a seção "Da equipe" passa `true`; a lista do próprio dia não passa
   * nada, e a ausência cai no lado certo — é a mesma prop opcional de
   * `AcoesDaSubtarefa`, com a razão escrita lá.
   */
  souDaEquipe?: boolean;
  aoAbrir: (taskId: string) => void;
}) {
  if (linhas.length === 0) {
    return (
      <EmptyState
        // AQUI É O CONTRÁRIO DO "Meu dia": o estado vazio não está DENTRO de
        // um cartão, ele É a região. Então ele vira a superfície branca, com
        // o mesmo raio e a mesma sombra das linhas que aparecem no lugar dele
        // quando há trabalho — senão a tela troca de fundo conforme a pessoa
        // tem ou não tem etapa.
        className="bg-card rounded-card shadow-cartao border-solid"
        icon={ListChecks}
        title="Nada por aqui"
        description="Nenhuma etapa sua com este filtro. Troque o foco no cabeçalho para ver o resto."
      />
    );
  }

  // AS LINHAS SE SEPARAM POR STATUS DA ETAPA, na ordem em que ela anda.
  //
  // A ordem DENTRO de cada grupo continua sendo a global de `montarLinhas` —
  // o que vence amanhã no topo —, porque ela já veio ordenada: separar não
  // reordena. É o que faz a etapa atrasada aparecer no começo do grupo dela
  // em vez de no meio.
  //
  // `STATUS_EM_ORDEM` é a mesma lista do board, que fica no seletor de visão
  // ao lado, e o porquê está escrito lá em `linhas.ts`.
  const porStatus = STATUS_EM_ORDEM.map(({ status, titulo }) => ({
    status,
    titulo,
    // GRUPO VAZIO SOME, em vez de virar um cabeçalho com nada embaixo. É a
    // decisão da lista da Gestão de Tasks, e a mesma dos blocos de exceção da
    // Home: quem não tem etapa em ajustes não precisa ler todo dia que não
    // tem.
    itens: linhas.filter((l) => l.subtarefa.status === status),
  })).filter((g) => g.itens.length > 0);

  // O CABEÇALHO DE STATUS APARECE SEMPRE, inclusive com um grupo só — e isso
  // DESFAZ uma decisão minha, por relato do usuário: *"as tasks não estão
  // separadas em lista pelo status que se encontram"*.
  //
  // A regra antiga era `porStatus.length > 1`, com o argumento de que uma
  // seção única com título em cima é moldura sem função — a mesma razão pela
  // qual as abas de Equipe sumiram quando sobrou uma. O argumento estava
  // errado aqui, e a diferença é o que a moldura afirma: uma aba solta não diz
  // nada que a tela já não diga; **um cabeçalho de status diz em que pé está
  // tudo o que está embaixo dele**, e isso é informação mesmo quando é a única.
  //
  // Pior: o estado em que ela sumia é justamente o mais comum no dia a dia —
  // a pessoa com as quatro etapas dela em andamento abre a Lista e vê uma
  // lista corrida, sem nada dizendo que aquele É o recorte. Ela conclui, com
  // razão, que a tela não separa por status.
  //
  // O que sobra da decisão antiga é a parte que continua de pé: grupo vazio
  // não vira cabeçalho (logo acima), porque aí sim não há o que dizer.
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
            // O SELO DE STATUS SOME DENTRO DO GRUPO, e é a mesma decisão do
            // selo da campanha: dentro da seção que já diz o nome, ele
            // repetiria o cabeçalho uma vez por linha sem informar nada. É
            // também o que o board faz — o card não carrega selo, porque a
            // coluna já disse.
            //
            // E como o cabeçalho agora aparece SEMPRE, o selo não volta mais
            // em caso nenhum — o "volta quando não há cabeçalho" deixou de ter
            // caso, porque não existe mais lista sem cabeçalho.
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
            // O PONTO COLORIDO É O MESMO DO SELETOR DE STATUS e do selo de
            // cada linha, e não um segundo jeito de pintar a mesma coisa.
            // Sem ele o cabeçalho é a única parte da tela em que o status
            // aparece sem cor, e o olho não liga o grupo às linhas que estão
            // dentro dele.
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

function agruparPorDemanda(linhas: LinhaPessoal[]): LinhaPessoal[][] {
  const grupos = new Map<string, LinhaPessoal[]>();
  for (const linha of linhas) {
    const grupo = grupos.get(linha.taskId);
    if (grupo) grupo.push(linha);
    else grupos.set(linha.taskId, [linha]);
  }
  return [...grupos.values()];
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
    /*
      CADA ETAPA É UM CARTÃO SOLTO, e não uma faixa dentro de um contêiner.

      É o desenho aprovado, e o argumento é o mesmo que a régua de cobertura
      do Full Days usa: a lista é o trabalho de uma pessoa, e cada linha dela
      é uma decisão separada — começar, concluir, abrir. Num contêiner único
      com fios entre as linhas, o que se lê primeiro é a CAIXA; soltas, o que
      se lê primeiro é cada etapa, que é o que a pessoa veio ver.

      9px entre eles, que é a distância do artifact: menos e voltam a parecer
      uma lista com fio, mais e a coluna vira uma pilha de blocos sem relação.
    */
    <div className="flex flex-col gap-2">
      {/* UMA LINHA POR DEMANDA (pedido do usuário), como no board: a lista
          por etapa repetia a mesma demanda em V1, V2, V3. O clique abre a
          demanda inteira na visão lateral. */}
      {agruparPorDemanda(linhas).map((grupo) => {
        const { demanda, taskId } = grupo[0];
        const prazo = grupo
          .map((l) => l.subtarefa.prazo)
          .filter((d): d is string => !!d)
          .sort()[0];
        return (
          <button
            key={taskId}
            type="button"
            onClick={() => aoAbrir(taskId)}
            className="bg-card hover:border-accent-strong flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left shadow-xs transition-colors"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {demanda.titulo}
              </span>
              <span className="text-muted-foreground block text-xs">
                {demanda.cliente ? `${demanda.cliente} · ` : ""}
                {grupo.length === 1 ? "1 etapa" : `${grupo.length} etapas`}
              </span>
            </span>
            {prazo ? (
              <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                {prazo.slice(8, 10)}/{prazo.slice(5, 7)}/{prazo.slice(2, 4)}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Uma etapa minha.
 *
 * **Ela é um componente e não um laço**, desde que o cartão inteiro passou a
 * abrir a demanda: `useCliqueNoCartao` guarda onde o ponteiro desceu para
 * saber se aquilo foi um clique ou o fim de um arrasto, e gancho não se chama
 * de dentro de um `.map`.
 */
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
      /*
              A ÂNCORA DO TOUR VAI NA PRIMEIRA LINHA SÓ (0101). O passo "o
              trabalho acontece nas etapas" aponta para UMA etapa, e marcar as
              doze poria doze elementos com o mesmo `data-tour` na página —
              o provedor escolhe o primeiro visível de qualquer forma, então o
              resto seria ruído na árvore que ninguém leria como decisão.

              E ela fica aqui e não no grupo: o passo é `opcional`, então quem
              não tem etapa nenhuma simplesmente não o vê — e isso NÃO entra no
              alarme de tour quebrado, que é a razão de a bandeira existir.
            */
      {...(indice === 0 ? ancora(ANCORAS.etapaDaLista) : {})}
      className={cn(
        "bg-card rounded-card shadow-cartao hover:border-accent-strong/40 cursor-pointer border p-3.5 transition-colors",
        // A LINHA ATRASADA PRECISA SER ACHADA, e `bg-destructive/5`
        // não achava ninguém: 5% de uma cor sobre o fundo do cartão é
        // um tom que não se distingue do branco. O contador dizia "1
        // atrasada" e a pessoa varria a lista sem encontrar qual —
        // que foi exatamente o relato.
        //
        // Par nomeado e não opacidade, que é a regra do produto desde
        // o selo de estado: opacidade sobre um fundo qualquer dá uma
        // cor que ninguém mediu, e no tema escuro dá outra. A borda
        // esquerda é o que sobrevive à varredura do olho numa lista
        // longa — o fundo sozinho se perde entre dois cartões.
        situacao === "atrasada" &&
          "bg-danger-soft border-danger border-l-4 pl-2.5",
      )}
      status={
        /* O STATUS VEM PRIMEIRO, e aqui ele só aparece quando NÃO há
                 cabeçalho de grupo dizendo o mesmo: a Lista agrupa pelos
                 seis status desde o Sprint 10, e o selo dentro do grupo
                 seria a mesma palavra duas vezes a um centímetro de
                 distância. Onde ele aparece, aparece antes do nome. */
        mostrarStatus ? <StatusBadge status={sub.status} /> : null
      }
      nome={
        <>
          <button
            type="button"
            className="hover:text-accent-strong block max-w-full truncate text-left text-sm font-medium"
            onClick={() => aoAbrir(linha.taskId)}
          >
            {sub.titulo}
          </button>

          {/* A LINHAGEM, e não uma linha de cabeçalho por demanda: ela
                    responde "por que estou fazendo isto?" sem gastar uma linha
                    inteira da lista, e clicar abre a demanda completa, onde se
                    vê as etapas das outras pessoas.

                    E A PILHA DE QUEM MAIS ESTÁ NELA vem logo depois, na mesma
                    linha, porque é a pergunta seguinte: a linhagem diz por que
                    estou fazendo isto, a pilha diz quem está com o resto — que é
                    o que explica a etapa parada esperando a arte de outra
                    pessoa. Ela é irmã do `<p>` e não filha dele: avatar é um
                    `<div>`, e `<div>` dentro de `<p>` faz o navegador fechar o
                    parágrafo antes da hora, partindo a linha em duas sem ninguém
                    pedir.

                    Não custa consulta nenhuma: `carregar()` já trazia as etapas
                    dos outros com a ficha de cada responsável desde o Sprint 4,
                    para o painel lateral. */}
          <div className="flex min-w-0 items-center gap-2">
            {/* A LINHAGEM QUEBRA EM VEZ DE TRUNCAR, e a coluna estreita foi
                      quem cobrou. Sem `flex-wrap`, os três pedaços disputam a
                      mesma linha e cada um encolhe até virar reticência — a
                      imagem saiu com "Mund… · Revisar o manua…", que não
                      identifica nem o cliente nem a demanda. Quebrando, o
                      segundo pedaço desce inteiro. É a mesma decisão do título
                      de "Meu dia" no Sprint 15: com um piso, o resto quebra
                      para a linha de baixo, que é o que o `flex-wrap` do pai
                      está ali para fazer. */}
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
              {/* A PORTA DA ÁREA, e ela é um LINK para o módulo em que a
                        peça vive.

                        **ERA SÓ DA CAMPANHA, e a decisão do usuário a abriu
                        para as três:** *"quando a pessoa é marcada em um task
                        de algum desses tipos, ela tenha acesso a página
                        referente"*. A fase de social não tinha porta nenhuma —
                        quem tinha o Layout de outubro da Mundo Verde lia a
                        linha e não tinha para onde clicar —, e a demanda comum
                        não tem módulo ao lado desta tela, então `demandas`
                        devolve nulo e nada é desenhado.

                        **O RÓTULO PASSOU A SER O MÓDULO, e isto desfaz meia
                        decisão minha.** Ele era o NOME da campanha, com o
                        argumento de que *"'Campanha' repetia o cabeçalho cinco
                        vezes sem informar nada"* — verdadeiro enquanto havia a
                        seção Campanhas, e vencido por `abrir_campanha()`
                        (0051), que dá à demanda o título `p_nome`: o nome da
                        campanha está escrito na linhagem, à ESQUERDA desta
                        pílula, a dois centímetros. O que a pílula não dizia é
                        para onde ela leva. O nome continua no `title`.

                        `stopPropagation` porque a linha inteira abre o painel
                        lateral: sem ele o clique na pílula abriria os dois. */}
              {destino ? (
                <Link
                  href={destino.href}
                  onClick={(e) => e.stopPropagation()}
                  /* SEM `truncate` E SEM TETO DE LARGURA, e eles saíram com o
                     rótulo antigo: ele era o NOME da campanha, que é texto de
                     alguém e podia ter qualquer tamanho. Hoje `destino.rotulo`
                     vem de uma lista de DOIS literais — "Campanhas" e "Social
                     Media" —, então o corte nunca dispara, e um guarda que
                     nenhum caminho alcança é o que alguém reaproveita depois
                     achando que ele decide alguma coisa.

                     `shrink-0` FICA, e ele é o que faz a diferença em 375px:
                     dentro do `flex-wrap` da linhagem, sem ele a pílula se
                     espremeria até "Social Me" em vez de descer inteira para
                     a linha de baixo. */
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
