"use client";

import { SelosDaDemanda } from "@/components/shared/selos-da-demanda";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ClipboardList, Loader2, Search } from "lucide-react";
import { toast } from "sonner";

import type { Resultado } from "@/lib/acoes/tipos";

import {
  casaComBusca,
  DataTable,
  type Column,
} from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { GrupoDobravel } from "@/components/shared/grupo-dobravel";
import { DateBadge } from "@/components/shared/date-badge";
import { PriorityBadge } from "@/components/shared/priority-badge";
import {
  classesDaCaixaDeStatus,
  iconeDoStatus,
  StatusBadge,
} from "@/components/shared/status-badge";
import { UserAvatarGroup } from "@/components/shared/user-avatar";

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
import type { TaskDaLista } from "@/lib/dados/tasks";
import {
  COLUNAS_POR_STATUS,
  PESO_DA_PRIORIDADE,
  PRIORIDADES,
  ROTULOS_DE_PRIORIDADE,
  ROTULOS_DE_STATUS,
  STATUS_DE_TASK,
} from "@/lib/dominio/tasks";
import { formatarMinutos } from "@/lib/dominio/tempo";
import { cn } from "@/lib/utils";

import { atualizarTask, atualizarTasksEmMassa } from "./acoes";
import { MarcaDeStatusManual } from "./marca-de-status-manual";
import { chamarAcao } from "@/lib/acoes/cliente";
import { hojeNaAgencia } from "@/lib/dominio/datas";

/**
 * Atraso é da subtarefa: a Task não tem prazo. Uma demanda está atrasada
 * quando alguma etapa em aberto passou da data.
 */
function vencida(task: TaskDaLista): boolean {
  if (task.status === "concluido") return false;
  if (!task.proximoPrazo) return false;
  return task.proximoPrazo < hojeNaAgencia();
}

/**
 * Visão em lista.
 *
 * Três coisas a mais do que uma tabela comum, e é o que faz o dia a dia render:
 * edição inline de prioridade, responsável e prazo direto na linha; seleção
 * múltipla com ação em massa; e agrupamento por status, cliente ou por
 * responsável.
 */

/** Indicador discreto de "salvo", igual ao das ferramentas de produtividade. */
function useSalvamento() {
  const [estado, setEstado] = useState<"parado" | "salvando" | "salvo">(
    "parado",
  );
  const router = useRouter();

  async function salvar(executar: () => Promise<Resultado>) {
    setEstado("salvando");
    const resultado = await chamarAcao(() => executar());
    if (!resultado.ok) {
      setEstado("parado");
      toast.error(resultado.error);
      return;
    }
    setEstado("salvo");
    router.refresh();
    window.setTimeout(() => setEstado("parado"), 1600);
  }

  return { estado, salvar };
}

function Indicador({ estado }: { estado: "parado" | "salvando" | "salvo" }) {
  if (estado === "parado") return null;
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
      {estado === "salvando" ? (
        <>
          <Loader2 aria-hidden className="size-3 animate-spin" /> salvando
        </>
      ) : (
        <>
          <Check aria-hidden className="size-3" /> salvo
        </>
      )}
    </span>
  );
}

function PrioridadeInline({ task }: { task: TaskDaLista }) {
  const { estado, salvar } = useSalvamento();
  return (
    <div className="flex items-center gap-1.5">
      <Select
        value={task.prioridade}
        onValueChange={(valor) =>
          salvar(() => atualizarTask(task.id, { prioridade: valor }))
        }
      >
        <SelectTrigger
          aria-label="Prioridade da demanda"
          size="sm"
          className="h-7 border-none px-1 shadow-none"
        >
          <PriorityBadge priority={task.prioridade} />
        </SelectTrigger>
        <SelectContent>
          {PRIORIDADES.map((p) => (
            <SelectItem key={p} value={p}>
              {ROTULOS_DE_PRIORIDADE[p]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Indicador estado={estado} />
    </div>
  );
}

/**
 * Quem está na demanda.
 *
 * Não é editável, e não é um esquecimento: a Task não tem responsável desde o
 * Sprint 3B. Estes avatares são os donos das subtarefas, e trocar um deles se
 * faz na etapa, não na linha da Task.
 */
function EquipeDaTask({ task }: { task: TaskDaLista }) {
  if (task.equipe.length === 0) {
    return <span className="text-muted-foreground text-sm">Ninguém ainda</span>;
  }
  return (
    <UserAvatarGroup
      users={task.equipe.map((p) => ({ name: p.nome, src: p.avatar_url }))}
      max={3}
      size="sm"
    />
  );
}

/**
 * O fim do período da demanda, editável no lugar.
 *
 * Ao lado, em texto menor, o prazo que de fato corre: o da próxima subtarefa
 * em aberto. São coisas diferentes — a janela da demanda e a data que aperta.
 */
function PeriodoInline({ task }: { task: TaskDaLista }) {
  const { estado, salvar } = useSalvamento();
  const [editando, setEditando] = useState(false);

  if (editando) {
    return (
      <Input
        type="date"
        autoFocus
        defaultValue={task.data_fim ?? ""}
        className="h-7 w-36"
        onBlur={(e) => {
          setEditando(false);
          if (e.target.value !== (task.data_fim ?? "")) {
            void salvar(() =>
              atualizarTask(task.id, { data_fim: e.target.value || null }),
            );
          }
        }}
      />
    );
  }

  const encerrada = task.status === "concluido";

  return (
    <button
      type="button"
      onClick={() => setEditando(true)}
      className="flex items-center gap-1.5"
      title="Clique para alterar o fim do período"
    >
      {task.proximoPrazo && !encerrada ? (
        <DateBadge date={task.proximoPrazo} />
      ) : task.data_fim ? (
        <span className="text-muted-foreground text-sm tabular-nums">
          {task.data_fim.split("-").reverse().join("/")}
        </span>
      ) : (
        <span className="text-muted-foreground text-sm">Sem data</span>
      )}
      <Indicador estado={estado} />
    </button>
  );
}

function BarraDeAcoesEmMassa({
  selecionadas,
  aoTerminar,
}: {
  selecionadas: string[];
  aoTerminar: () => void;
}) {
  const [aplicando, iniciar] = useTransition();
  const router = useRouter();

  function aplicar(campos: Record<string, unknown>) {
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        atualizarTasksEmMassa(selecionadas, campos),
      );
      if (!resultado.ok) toast.error(resultado.error);
      else {
        toast.success(resultado.mensagem);
        aoTerminar();
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-card sticky top-16 z-20 flex flex-wrap items-center gap-2 rounded-lg border p-2 shadow-sm">
      <span className="px-1 text-sm font-medium tabular-nums">
        {selecionadas.length} selecionada(s)
      </span>

      <Select onValueChange={(v) => aplicar({ prioridade: v })}>
        <SelectTrigger
          aria-label="Prioridade das selecionadas"
          size="sm"
          className="w-36"
        >
          <SelectValue placeholder="Prioridade" />
        </SelectTrigger>
        <SelectContent>
          {PRIORIDADES.map((p) => (
            <SelectItem key={p} value={p}>
              {ROTULOS_DE_PRIORIDADE[p]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* OS SETE (migration 0025). Antes só os dois manuais apareciam aqui,
          porque os outros eram calculados e o banco desfaria a escolha. Agora
          marcar à mão dura, e em massa vale o mesmo que uma a uma. */}
      <Select onValueChange={(v) => aplicar({ status: v })}>
        <SelectTrigger
          aria-label="Status das selecionadas"
          size="sm"
          className="w-44"
        >
          <SelectValue placeholder="Status" />
        </SelectTrigger>
        <SelectContent>
          {STATUS_DE_TASK.map((s) => (
            <SelectItem key={s} value={s}>
              {ROTULOS_DE_STATUS[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="flex items-center gap-1.5">
        <Label
          htmlFor="prazo-em-massa"
          className="text-muted-foreground text-xs"
        >
          Prazo
        </Label>
        <Input
          id="prazo-em-massa"
          type="date"
          className="h-8 w-36"
          onChange={(e) => e.target.value && aplicar({ prazo: e.target.value })}
        />
      </div>

      {aplicando ? (
        <Loader2 aria-hidden className="size-4 animate-spin" />
      ) : null}

      <Button
        variant="ghost"
        size="sm"
        onClick={aoTerminar}
        className="ml-auto"
      >
        Cancelar seleção
      </Button>
    </div>
  );
}

export function ListaDeTasks({ tasks }: { tasks: TaskDaLista[] }) {
  const router = useRouter();
  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  // AGRUPADO POR STATUS por padrão.
  //
  // A pergunta da Gestão de Tasks é "onde está cada demanda da agência", e
  // uma lista corrida obriga a ler a coluna de status linha a linha para
  // respondê-la. Agrupado, a resposta é a forma da tela: o tamanho de cada
  // bloco já diz onde o trabalho está represado.
  const [agrupamento, setAgrupamento] = useState<
    "status" | "nenhum" | "cliente" | "equipe"
  >("status");

  // UMA BUSCA PARA A TELA INTEIRA quando há grupos.
  //
  // Cada grupo é uma `DataTable`, e cada uma desenhava a própria caixa: a
  // tela ficava com quatro buscas, e cada uma filtrava só o próprio bloco.
  // Quem digita "Mundo Verde" quer a lista inteira, não o que casa dentro de
  // "Em andamento".
  const [busca, setBusca] = useState("");

  function alternar(id: string) {
    setSelecionadas((atual) =>
      atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id],
    );
  }

  const colunas: Column<TaskDaLista>[] = [
    /* --------------------------------------------------------------------
       A ORDEM DAS COLUNAS É A DE `LinhaDeTrabalho`: status, nome, prioridade,
       vencimento. Era título, cliente, equipe, prazo, prioridade, status — o
       status no fim, depois de oito colunas —, e quem vinha da lista de
       Minhas Tasks procurava no lugar errado. A tabela não usa o componente
       porque ela é uma TABELA de verdade (ordena, seleciona em massa, esconde
       coluna), e o que se compartilha é a ordem, não o desenho.

       Cliente e equipe vêm DEPOIS dos quatro, e é consequência aceita: eles
       respondem de quem é a demanda, não em que pé ela está. */
    {
      id: "selecao",
      header: "",
      className: "w-9",
      cell: (task) => (
        <input
          type="checkbox"
          aria-label={`Selecionar ${task.titulo}`}
          checked={selecionadas.includes(task.id)}
          onChange={() => alternar(task.id)}
          className="accent-brand size-4"
        />
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (task) => <StatusBadge status={task.status} />,
      sortValue: (task) => task.status,
    },
    // A Task não tem tempo próprio: as duas colunas somam as subtarefas.
    {
      id: "titulo",
      header: "Task",
      // A COLUNA DO NOME É A QUE PRECISA DE LARGURA. Numa tabela de nove
      // colunas o layout automático reparte pelo conteúdo, e o nome — que é
      // a única frase inteira da linha — era o que mais quebrava: "Campanha
      // de Instagram — linha de verão" saía em quatro linhas enquanto
      // "Estimativa" ficava com 7h 30min e espaço de sobra. Foi a imagem que
      // mostrou, quando o status passou a vir antes dele.
      className: "min-w-[14rem]",
      cell: (task) => (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <Link
            href={`/painel/gestao-tasks/${task.id}`}
            className={cn(
              "font-medium hover:underline",
              vencida(task) && "text-destructive",
            )}
          >
            {/* DEMANDA SEM NOME TEM NOME, como o rascunho da lista de baixo:
                sem isto o `<a>` fica vazio e não há onde clicar — e o título é
                exatamente o que uma demanda publicada às pressas não tem. */}
            {task.titulo || (
              <span className="text-text-muted italic">Sem título</span>
            )}
          </Link>
          {/* A MARCA VEM NA COLUNA DO NOME e não na do status, e a razão é
              o agrupamento: quando a Lista agrupa POR STATUS aquela coluna
              some — o cabeçalho do grupo já a diz —, e a marca sumiria junto
              justamente na visão em que a demanda parada na mão é a que mais
              salta. Aqui ela está em toda linha, em todo agrupamento. */}
          {task.status_manual ? <MarcaDeStatusManual taskId={task.id} /> : null}
          <SelosDaDemanda migrada={task.migrada} interna={task.interna} />
        </div>
      ),
      sortValue: (task) => task.titulo,
      searchValue: (task) => `${task.titulo} ${task.briefing_texto ?? ""}`,
    },
    {
      id: "prioridade",
      header: "Prioridade",
      cell: (task) => <PrioridadeInline task={task} />,
      sortValue: (task) => PESO_DA_PRIORIDADE[task.prioridade],
    },
    {
      id: "prazo",
      header: "Próximo prazo",
      cell: (task) => <PeriodoInline task={task} />,
      sortValue: (task) => task.proximoPrazo ?? task.data_fim,
    },
    {
      id: "cliente",
      header: "Cliente",
      // A VERTENTE VEM EMBAIXO E NÃO AO LADO (0118). Aqui há largura de
      // coluna, então o nome inteiro cabe — o que não cabe é um segundo selo
      // na mesma linha sem empurrar a coluna de Equipe. E ela entra na BUSCA:
      // quem digita "Lojas Próprias" no campo de cima está procurando a
      // frente, e o filtro acima só existe com um cliente escolhido.
      cell: (task) =>
        task.cliente ? (
          <div className="space-y-1">
            <Badge variant="outline">{task.cliente.nome_empresa}</Badge>
            {task.vertente ? (
              <p className="text-text-muted text-xs">{task.vertente.nome}</p>
            ) : null}
          </div>
        ) : (
          <span className="text-muted-foreground text-sm">—</span>
        ),
      sortValue: (task) => task.cliente?.nome_empresa ?? null,
      searchValue: (task) =>
        `${task.cliente?.nome_empresa ?? ""} ${task.vertente?.nome ?? ""}`.trim(),
    },
    {
      id: "equipe",
      header: "Equipe",
      cell: (task) => <EquipeDaTask task={task} />,
      sortValue: (task) => task.equipe[0]?.nome ?? null,
      searchValue: (task) => task.equipe.map((p) => p.nome).join(" "),
    },
    {
      id: "estimativa",
      header: "Estimativa",
      cell: (task) => formatarMinutos(task.estimativaMinutos),
      sortValue: (task) => task.estimativaMinutos,
      align: "right",
    },
    {
      id: "real",
      header: "Tempo real",
      cell: (task) => {
        if (task.tempoRealMinutos === null) return "—";
        const estourou =
          task.estimativaMinutos !== null &&
          task.tempoRealMinutos > task.estimativaMinutos;
        return (
          <span
            className={cn(
              "tabular-nums",
              estourou && "text-destructive font-medium",
            )}
          >
            {formatarMinutos(task.tempoRealMinutos)}
          </span>
        );
      },
      sortValue: (task) => task.tempoRealMinutos,
      align: "right",
    },
    {
      id: "subtarefas",
      header: "Subtarefas",
      cell: (task) =>
        task.subtarefasTotal > 0 ? (
          <span className="tabular-nums">
            {task.subtarefasConcluidas}/{task.subtarefasTotal}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      sortValue: (task) => task.subtarefasTotal,
      align: "right",
    },
  ];

  const agrupado = agrupamento !== "nenhum";

  // O STATUS SOME QUANDO O GRUPO JÁ O DIZ, e é a mesma regra da Lista de
  // Minhas Tasks: agrupada por status, cada linha repetia o selo que o
  // cabeçalho dois centímetros acima já mostra — e numa tabela isso custa
  // caro, porque a coluna repetida tira largura justamente do nome. Onde ele
  // aparece, continua aparecendo ANTES do nome.
  const colunasVisiveis =
    agrupamento === "status"
      ? colunas.filter((c) => c.id !== "status")
      : colunas;

  // SEM `useMemo`, e de propósito.
  //
  // Ele dependia de `colunas`, que é reconstruída a cada render — o memo
  // nunca reaproveitava nada e ainda prometia que reaproveitava. O trabalho
  // real é um filtro e um agrupamento sobre a lista já filtrada pelo
  // servidor: some no meio de qualquer render.
  const grupos = (() => {
    // Filtra ANTES de agrupar: assim um grupo que ficou sem nada some, em vez
    // de virar um cabeçalho com uma tabela vazia embaixo.
    const visiveis = agrupado
      ? tasks.filter((t) => casaComBusca(t, colunas, busca))
      : tasks;

    // SEM PONTO NOS OUTROS AGRUPAMENTOS, e é decisão: cliente e responsável
    // não têm cor no produto, e inventar uma aqui criaria um vocabulário de
    // cor que nenhuma outra tela conhece — a pessoa aprenderia que azul é a
    // Mundo Verde nesta lista e em nenhuma outra.
    if (!agrupado)
      return [
        { chave: "", titulo: "", caixa: undefined, icone: undefined, tasks },
      ];

    // O STATUS NÃO ORDENA EM ALFABÉTICA, e é o motivo de ele sair antes.
    //
    // A ordem que importa é a do fluxo — "Iniciar" primeiro, "Concluído" no
    // fim —, e ela já está em `COLUNAS_POR_STATUS`, que é a mesma do board.
    // Ordenar por nome poria "Aguardando aprovação" antes de "Em andamento" e
    // faria a lista contar a história fora de ordem. E é o mesmo mapa do
    // board de propósito: dois de-paras entre status e rótulo divergem na
    // primeira vez que alguém mexe num só.
    if (agrupamento === "status") {
      return COLUNAS_POR_STATUS.map((coluna) => ({
        // A CHAVE É O VALOR DO STATUS e não o rótulo, porque é ela que vai
        // para o link: "Iniciar" pode virar outra palavra amanhã,
        // `nao_iniciada` não.
        chave: coluna.status as string,
        titulo: coluna.titulo,
        // A COR SAI DO MESMO MAPA DO SELO E DO SELETOR, e não de um terceiro
        // de-para aqui — pedido do usuário, e a Lista da Gestão de Tasks era
        // a única das duas que não a tinha: Minhas Tasks pinta o ponto desde
        // que o grupo passou a dobrar. Com o cabeçalho em preto e as linhas
        // embaixo carregando o selo colorido, o olho não ligava um ao outro;
        // pior, dois grupos vizinhos — "Em andamento" e "Em ajustes" — se
        // liam como a mesma coisa até alguém reler a palavra.
        //
        // **E O PONTO VIROU A CAIXA**, por decisão do usuário: o par nomeado
        // inteiro pinta o cabeçalho, em vez de uma bolinha de 8px ao lado de
        // um título preto. O mapa continua sendo um só.
        caixa: classesDaCaixaDeStatus(coluna.status),
        icone: iconeDoStatus(coluna.status),
        tasks: visiveis.filter((t) => t.status === coluna.status),
      })).filter((grupo) => grupo.tasks.length > 0);
    }

    const mapa = new Map<string, TaskDaLista[]>();
    for (const task of visiveis) {
      const chave =
        agrupamento === "cliente"
          ? (task.cliente?.nome_empresa ?? "Sem cliente")
          : (task.equipe[0]?.nome ?? "Sem ninguém");
      mapa.set(chave, [...(mapa.get(chave) ?? []), task]);
    }
    return [...mapa.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))
      .map(([titulo, itens]) => ({
        chave: titulo,
        titulo,
        // SEM CAIXA E SEM ÍCONE: aqui o grupo é um CLIENTE ou uma PESSOA, e
        // nenhum dos dois tem cor nem forma neste produto. Inventá-las seria
        // um vocabulário que nenhuma outra tela conhece — e caixa alta num
        // nome de empresa é a tela gritando o nome de quem contratou.
        caixa: undefined,
        icone: undefined,
        tasks: itens,
      }));
  })();

  const seletorDeAgrupamento = (
    <Select
      value={agrupamento}
      onValueChange={(v) => setAgrupamento(v as typeof agrupamento)}
    >
      <SelectTrigger aria-label="Agrupar por" size="sm" className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="status">Agrupar por status</SelectItem>
        <SelectItem value="nenhum">Sem agrupamento</SelectItem>
        <SelectItem value="cliente">Agrupar por cliente</SelectItem>
        <SelectItem value="equipe">Agrupar por quem está na demanda</SelectItem>
      </SelectContent>
    </Select>
  );

  return (
    <div className="space-y-4">
      {selecionadas.length > 0 ? (
        <BarraDeAcoesEmMassa
          selecionadas={selecionadas}
          aoTerminar={() => setSelecionadas([])}
        />
      ) : null}

      {/* A BUSCA E O SELETOR, UMA VEZ SÓ, acima de tudo — e só no modo
          agrupado. Sem grupo quem desenha os dois é a própria tabela, que é
          onde eles sempre estiveram. */}
      {agrupado ? (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1 sm:max-w-xs">
            <Search
              aria-hidden
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
            />
            <Input
              id="busca-de-tasks"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por título, briefing, cliente ou responsável…"
              aria-label="Buscar por título, briefing, cliente ou responsável"
              className="h-8 pl-8"
            />
          </div>
          {seletorDeAgrupamento}
        </div>
      ) : null}

      {agrupado && grupos.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Nenhuma task com esses filtros"
          description="Ajuste ou limpe os filtros, ou crie a primeira task com a tecla N."
        />
      ) : null}

      {grupos.map((grupo, indice) => {
        const tabela = (
          <DataTable
            data={grupo.tasks}
            columns={colunasVisiveis}
            getRowId={(task) => task.id}
            pageSize={agrupado ? 50 : 15}
            semBusca={agrupado}
            searchId={agrupado ? undefined : "busca-de-tasks"}
            searchPlaceholder="Buscar por título, briefing, cliente ou responsável…"
            emptyIcon={ClipboardList}
            emptyTitle="Nenhuma task com esses filtros"
            emptyDescription="Ajuste ou limpe os filtros, ou crie a primeira task com a tecla N."
            toolbar={agrupado || indice > 0 ? undefined : seletorDeAgrupamento}
            // A LINHA INTEIRA ABRE A DEMANDA, e é a decisão do usuário sobre o
            // cartão do board aplicada onde ela nunca chegou: *"toda a
            // superfície deve abrir os detalhes, preservando os botões, menus
            // internos e o arrastar e soltar"*. Aqui o alvo era o TEXTO DO
            // TÍTULO e nada mais — uns poucos pixels de altura no meio de uma
            // linha de nove colunas —, e numa demanda sem nome não havia alvo
            // nenhum: o `<a>` nascia vazio, com largura zero.
            //
            // `onRowClick` existe na `DataTable` desde que ela nasceu e
            // NENHUMA das seis telas que a usam o passava: a ponte construída
            // dos dois lados e nunca atravessada. Quem a faz valer sem roubar
            // o checkbox da seleção em massa nem a edição no lugar é o
            // `useCliqueNoCartao`, que a tabela passou a usar.
            onRowClick={(task) =>
              router.push(`/painel/gestao-tasks/${task.id}`)
            }
          />
        );

        // SEM AGRUPAMENTO NÃO HÁ CABEÇALHO, e sem cabeçalho não há o que
        // dobrar: a tabela É a tela. É a mesma linha da Lista de Minhas
        // Tasks quando sobra um grupo só.
        if (!grupo.titulo) return <div key="todas">{tabela}</div>;

        return (
          <GrupoDobravel
            key={grupo.chave}
            chave={grupo.chave}
            titulo={grupo.titulo}
            contagem={grupo.tasks.length}
            caixa={grupo.caixa}
            icone={grupo.icone}
          >
            {tabela}
          </GrupoDobravel>
        );
      })}
    </div>
  );
}
