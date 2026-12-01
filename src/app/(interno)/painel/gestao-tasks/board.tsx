"use client";

import { SelosDaDemanda } from "@/components/shared/selos-da-demanda";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ListChecks } from "lucide-react";
import { toast } from "sonner";

import { DateBadge } from "@/components/shared/date-badge";
import { PriorityBadge } from "@/components/shared/priority-badge";
import { UserAvatarGroup } from "@/components/shared/user-avatar";

import { Badge } from "@/components/ui/badge";
import { COR_DA_PRIORIDADE, type ColunaDoBoard } from "@/lib/dominio/tasks";
import type { TaskDaLista } from "@/lib/dados/tasks";
import type { TaskStatus } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

import { atualizarTask } from "./acoes";
import { MarcaDeStatusManual } from "./marca-de-status-manual";
import { chamarAcao } from "@/lib/acoes/cliente";
import { hojeNaAgencia } from "@/lib/dominio/datas";

/**
 * Board no estilo kanban.
 *
 * As colunas chegam por parâmetro, e não de uma lista fixa aqui dentro: neste
 * sprint elas são os status, e no Sprint 5 passam a ser as etapas do fluxo de
 * cada cliente. O componente não precisa saber a diferença.
 *
 * O mesmo vale para o que acontece ao clicar e ao arrastar: a Gestão de Tasks
 * abre a página do detalhe, Minhas Tasks abre o painel lateral, e lá um card
 * de task alheia não pode ser arrastado. Tudo por parâmetro — um board só.
 */

const HOJE = () => hojeNaAgencia();

function Card({
  task,
  arrastando,
  marcador,
}: {
  task: TaskDaLista;
  arrastando?: boolean;
  marcador?: ReactNode;
}) {
  // A Task não tem prazo: o que aperta é o prazo da subtarefa mais próxima
  // ainda em aberto. É o mesmo número que a lista e os contadores usam.
  const encerrada = task.status === "concluido";
  const vencida =
    !encerrada && task.proximoPrazo !== null && task.proximoPrazo < HOJE();

  return (
    <article
      className={cn(
        "bg-card rounded-card shadow-cartao relative overflow-hidden border p-3.5",
        vencida && "border-destructive/40",
        arrastando && "opacity-60",
      )}
    >
      {/* Faixa de prioridade: dá para varrer a coluna sem ler os selos — e
          ela ganhou peso quando a coluna perdeu o chão cinza. Com os cartões
          soltos sobre a página, a faixa de 1px sumia; em 4px ela é a mesma
          borda à esquerda que a linha atrasada de Minhas Tasks usa. */}
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 left-0 w-1",
          COR_DA_PRIORIDADE[task.prioridade],
        )}
      />

      <div className="space-y-2 pl-2.5">
        <p className="text-[13.5px] leading-snug font-bold tracking-[-0.015em]">
          {task.titulo}
        </p>
        <SelosDaDemanda migrada={task.migrada} interna={task.interna} />

        {marcador}

        {/* A VERTENTE DESCE PARA UMA LINHA PRÓPRIA (0118), e não entra no
            selo do cliente separada por um ponto — que foi a primeira versão,
            e a imagem a derrubou: a coluna do board tem uns 250px, e
            "Mundo Verde · Nutricionistas e Franqueados" saía **cortado pela
            borda do card, sem reticências**. É o bug do `DateBadge` pela
            segunda vez, e pelo mesmo motivo — o `truncate` do Tailwind põe
            as reticências por uma propriedade de CSS que não alcança o texto
            solto dentro de um `inline-flex`, onde ele é item anônimo de flex.
            (O nome dela não está escrito aqui de propósito: `check:cores` o
            leria como classe de cor inexistente, que é a armadilha da
            explicação carregar o que ela proíbe.) Pior que truncar, porque
            sem as
            reticências lê como defeito e não como texto que não coube.

            Embaixo ela quebra de linha quando precisa, e o nome do cliente
            volta a caber inteiro. É o desenho que a Lista já usa. */}
        {task.cliente ? (
          <div className="min-w-0 space-y-1">
            <Badge variant="outline" className="max-w-full">
              <span className="min-w-0 truncate">
                {task.cliente.nome_empresa}
              </span>
            </Badge>
            {task.vertente ? (
              <p className="text-text-muted text-xs leading-snug">
                {task.vertente.nome}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <PriorityBadge priority={task.prioridade} />
          {/* O período é da demanda; o prazo que corre é o da próxima etapa.
              DateBadge é para prazo a vencer, então a task encerrada mostra o
              fim do período cru — senão uma data já cumprida apareceria em
              vermelho como se fosse atraso. */}
          {encerrada ? (
            task.data_fim ? (
              <span className="text-muted-foreground text-xs tabular-nums">
                {format(parseISO(task.data_fim), "dd/MM/yy", { locale: ptBR })}
              </span>
            ) : null
          ) : task.proximoPrazo ? (
            <DateBadge date={task.proximoPrazo} />
          ) : null}
          {/* A MARCA DE "parado na mão", e ela é o botão que o desfaz.
              Arrastar este card chama `atualizarTask({status})`, que marca
              `status_manual` — e a partir daí o cálculo pelas etapas não mexe
              mais nesta demanda. Era o board a desligar a regra que o board
              existe para mostrar, sem nada dizendo. */}
          {task.status_manual ? <MarcaDeStatusManual taskId={task.id} /> : null}
        </div>

        <div className="flex items-center justify-between gap-2">
          {task.subtarefasTotal > 0 ? (
            <span className="text-muted-foreground inline-flex items-center gap-1 text-xs tabular-nums">
              <ListChecks aria-hidden className="size-3.5" />
              {task.subtarefasConcluidas}/{task.subtarefasTotal}
            </span>
          ) : (
            <span />
          )}
          {/* Não existe responsável da Task: quem aparece é a equipe da
              demanda, montada pelos donos das subtarefas. */}
          {task.equipe.length > 0 ? (
            <UserAvatarGroup
              users={task.equipe.map((p) => ({
                name: p.nome,
                src: p.avatar_url,
              }))}
              max={3}
              size="sm"
            />
          ) : null}
        </div>
      </div>
    </article>
  );
}

function CardArrastavel({
  task,
  aoAbrir,
  arrastavel,
  marcador,
}: {
  task: TaskDaLista;
  aoAbrir?: (taskId: string) => void;
  arrastavel: boolean;
  marcador?: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: task.id,
    disabled: !arrastavel,
  });

  const conteudo = (
    <Card task={task} arrastando={isDragging} marcador={marcador} />
  );

  // O ARRASTO VAI NO PRÓPRIO ELEMENTO CLICÁVEL, e não num <div> em volta dele.
  //
  // O dnd-kit devolve em `attributes` um `role="button"` mais um `tabIndex`, e
  // espalhá-los num <div> que embrulha um <button> de verdade criava um botão
  // dentro de outro: dois pontos de parada do Tab para o mesmo cartão, o leitor
  // de tela anunciando "botão" duas vezes, e o de fora não fazendo nada no
  // Enter. Os dois de dentro — o <button> e o <a> — já nascem focáveis e com o
  // papel certo, então o que se aproveita de `attributes` é só o que sobra: o
  // `aria-roledescription` e o `aria-describedby` das instruções de teclado.
  const { role: _papel, tabIndex: _parada, ...aria } = attributes;
  const doArrasto = arrastavel ? { ...aria, ...listeners } : {};
  const classe = cn(
    "block w-full text-left touch-none",
    !arrastavel && "cursor-default",
  );

  return aoAbrir ? (
    <button
      ref={setNodeRef}
      {...doArrasto}
      type="button"
      className={classe}
      onClick={() => {
        if (!isDragging) aoAbrir(task.id);
      }}
    >
      {conteudo}
    </button>
  ) : (
    <Link
      ref={setNodeRef}
      {...doArrasto}
      href={`/painel/gestao-tasks/${task.id}`}
      className={classe}
      onClick={(e) => isDragging && e.preventDefault()}
    >
      {conteudo}
    </Link>
  );
}

function Coluna({
  coluna,
  tasks,
  aoAbrir,
  podeArrastar,
  marcador,
}: {
  coluna: ColunaDoBoard;
  tasks: TaskDaLista[];
  aoAbrir?: (taskId: string) => void;
  podeArrastar: (task: TaskDaLista) => boolean;
  marcador?: (task: TaskDaLista) => ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: coluna.id });

  return (
    /* A COLUNA PERDEU A CAIXA, e é a decisão dos cartões soltos de Minhas
       Tasks aplicada ao board: ela era um retângulo cinza com fio, e o que se
       lia primeiro era o retângulo. Sem ele, o que se lê primeiro é cada
       demanda — que é a unidade sobre a qual alguém decide.

       O que fica é o cabeçalho com o nome e a contagem, e um realce de fundo
       enquanto um card paira sobre a coluna: sem o chão permanente, o alvo do
       arrasto precisava de outro jeito de se anunciar, e ele só aparece
       durante o arrasto. */
    <section
      ref={setNodeRef}
      className={cn(
        // Coluna fixa só na faixa que rola (telas estreitas); na tela larga
        // ela divide a largura com as outras e o board cabe inteiro.
        "flex w-72 shrink-0 flex-col rounded-xl border border-transparent transition-colors lg:w-auto lg:min-w-0 lg:shrink",
        isOver && "border-accent-strong bg-accent",
      )}
    >
      <header className="flex items-center justify-between gap-2 px-1.5 pb-2.5">
        <h3 className="text-text-secondary text-[11px] font-bold tracking-wider uppercase">
          {coluna.titulo}
        </h3>
        <span className="text-text-muted text-xs font-bold tabular-nums">
          {tasks.length}
        </span>
      </header>

      <div className="flex max-h-[calc(100dvh-20rem)] flex-col gap-2.5 overflow-y-auto px-0.5 pb-1">
        {tasks.length === 0 ? (
          <p className="text-text-muted rounded-card border border-dashed px-1 py-5 text-center text-xs font-semibold">
            Nada aqui.
          </p>
        ) : (
          tasks.map((task) => (
            <CardArrastavel
              key={task.id}
              task={task}
              aoAbrir={aoAbrir}
              arrastavel={podeArrastar(task)}
              marcador={marcador?.(task)}
            />
          ))
        )}
      </div>
    </section>
  );
}

export function BoardDeTasks({
  tasks,
  colunas,
  aoAbrir,
  podeArrastar = () => true,
  marcador,
}: {
  tasks: TaskDaLista[];
  colunas: ColunaDoBoard[];
  /** Quando existe, o card abre isto em vez de navegar para a página. */
  aoAbrir?: (taskId: string) => void;
  /** Card que não passa aqui fica parado — é o caso da task de outra pessoa. */
  podeArrastar?: (task: TaskDaLista) => boolean;
  marcador?: (task: TaskDaLista) => ReactNode;
}) {
  const router = useRouter();

  /* O BOARD ABRE COM O MENU LATERAL RECOLHIDO — pedido do usuário: mostrar
     todas as colunas de uma vez, "mesmo que precise fechar a aba lateral;
     obviamente a pessoa pode abrir depois". O menu é recolhido só ENQUANTO o
     board está na tela, sem gravar a preferência: ao sair, ele volta ao que a
     pessoa tinha escolhido; e o botão "Recolher menu" continua mandando. */
  useEffect(() => {
    const raiz = document.documentElement;
    const antes = raiz.dataset.menu;
    raiz.dataset.menu = "recolhido";
    return () => {
      let guardada: string | null = null;
      try {
        guardada = localStorage.getItem("full-hub:menu");
      } catch {
        // sem armazenamento: volta ao que estava
      }
      raiz.dataset.menu = guardada ?? antes ?? "expandido";
    };
  }, []);

  const [arrastando, setArrastando] = useState<string | null>(null);
  // Cópia local para a atualização otimista: o card muda de coluna na hora, e
  // volta sozinho se o banco recusar.
  const [otimistas, setOtimistas] = useState<Record<string, TaskStatus>>({});

  const sensores = useSensors(
    // Só começa a arrastar depois de 6px: sem isso, um clique para abrir a
    // task viraria um arrasto acidental.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const comStatusAtual = useMemo(
    () =>
      tasks.map((task) => ({
        ...task,
        status: otimistas[task.id] ?? task.status,
      })),
    [otimistas, tasks],
  );

  const porColuna = useMemo(() => {
    const mapa = new Map<string, TaskDaLista[]>();
    for (const coluna of colunas) {
      mapa.set(
        coluna.id,
        comStatusAtual.filter((task) => task.status === coluna.status),
      );
    }
    return mapa;
  }, [colunas, comStatusAtual]);

  const taskArrastada =
    comStatusAtual.find((task) => task.id === arrastando) ?? null;

  function aoComecar(evento: DragStartEvent) {
    setArrastando(String(evento.active.id));
  }

  async function aoSoltar(evento: DragEndEvent) {
    setArrastando(null);
    const id = String(evento.active.id);
    const colunaDestino = evento.over ? String(evento.over.id) : null;
    if (!colunaDestino) return;

    const coluna = colunas.find((c) => c.id === colunaDestino);
    const original = tasks.find((t) => t.id === id);
    if (!coluna || !original) return;

    const statusAnterior = otimistas[id] ?? original.status;
    if (statusAnterior === coluna.status) return;

    setOtimistas((atual) => ({ ...atual, [id]: coluna.status }));

    const resultado = await chamarAcao(() =>
      atualizarTask(id, { status: coluna.status }),
    );

    if (!resultado.ok) {
      // Rollback: devolve o card para onde estava e avisa.
      setOtimistas((atual) => ({ ...atual, [id]: statusAnterior }));
      toast.error(resultado.error);
      return;
    }
    router.refresh();
  }

  return (
    <DndContext sensors={sensores} onDragStart={aoComecar} onDragEnd={aoSoltar}>
      {/* O BOARD É UMA FOLHA BRANCA, e a causa era a de sempre: ele não
          pintava fundo NENHUM, então o que aparecia entre as colunas era a
          PÁGINA. Decisão do usuário, olhando o board vazio: *"deixe o fundo
          branco"* — e ali não havia um pixel branco na tela, só quatro caixas
          tracejadas sobre cinza.

          **É O MESMO ACHADO DA LISTA, na visão ao lado.** Lá o contêiner da
          `DataTable` era `overflow-hidden rounded-xl border` e mais nada; aqui
          era um `flex` solto. As duas são a mesma tela trocada por um seletor,
          e uma branca ao lado de uma cinza é a página mudando de fundo a cada
          clique — que é a padronização que ele já pediu para as três visões de
          Minhas Tasks.

          **E A COLUNA CONTINUA SEM CAIXA.** A decisão da interface "Leve"
          fica inteira — *"ela era um retângulo cinza com fio, e o que se lia
          primeiro era o retângulo"* —, e é por isso que a folha não a desfaz:
          o que se pinta é a REGIÃO, não cada coluna. O cartão continua sendo
          o objeto, e sobre o branco quem o separa é a borda mais a sombra que
          ele já tinha — a mesma separação que as linhas da `DataTable` usam.

          **A FOLHA ENVOLVE O ROLAMENTO em vez de rolar junto:** com
          `overflow-x-auto` no próprio elemento que tem o respiro, o padding da
          ponta direita é comido pelos filhos de flex, e a última coluna
          encosta na borda. Com a folha por fora, a barra de rolagem fica
          DENTRO dela e o respiro vale nas duas pontas. */}
      <div className="bg-card rounded-card shadow-cartao border p-3.5">
        {/* E ELA É UMA REGIÃO FOCÁVEL, que é a decisão da tabela de composição
            da campanha palavra por palavra: *quando rolar é o conteúdo, a
            resposta do axe é dar ao teclado como chegar nele — com nome, senão
            o leitor de tela anuncia uma região sem dizer de quê*.

            Sete colunas de 288px dão 2100px: o board rola em qualquer janela, e
            **até aqui o teclado só alcançava a sétima coluna passando por todos
            os cards das seis primeiras.** No board VAZIO ele não a alcançava de
            jeito nenhum — não há um `<button>` dentro para receber o foco —, e
            foi `20b-tasks-board-vazio` que trouxe o achado do axe: a tela
            entrou na rodada anterior, e o furo é mais velho que ela.

            A parada de Tab a mais é o custo, e ele se paga: ela é o único
            caminho de teclado para rolar a faixa. Não dá para fazer como a
            legenda do Calendário Full, onde a saída foi NÃO ROLAR — lá a
            fileira era estática e cabia quebrando de linha; aqui a coluna é a
            peça. */}
        <div
          className="focus-visible:ring-ring flex items-start gap-3.5 overflow-x-auto lg:grid lg:gap-3 lg:overflow-x-visible rounded-md pb-2 focus-visible:ring-2 focus-visible:outline-none"
          data-largo
          style={{
            gridTemplateColumns: `repeat(${colunas.length}, minmax(0, 1fr))`,
          }}
          tabIndex={0}
          role="region"
          aria-label="Board de demandas, por status"
        >
          {colunas.map((coluna) => (
            <Coluna
              key={coluna.id}
              coluna={coluna}
              tasks={porColuna.get(coluna.id) ?? []}
              aoAbrir={aoAbrir}
              podeArrastar={podeArrastar}
              marcador={marcador}
            />
          ))}
        </div>
      </div>

      <DragOverlay>
        {taskArrastada ? <Card task={taskArrastada} /> : null}
      </DragOverlay>
    </DndContext>
  );
}
