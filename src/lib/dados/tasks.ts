import "server-only";

import {
  assinarArquivos,
  enderecoDaArte,
  marcasDasEntregas,
  type MarcaNaEntrega,
} from "@/lib/dados/conteudo";
import { vertentesDasContas } from "@/lib/dados/vertentes";
import { ouFalha } from "@/lib/dados/consulta";
import { folhas, type TipoDeItemDeCalendario } from "@/lib/dominio/tasks";
import { situacaoDasRodadas } from "@/lib/tasks/state-machine";
import { hojeNaAgencia } from "@/lib/dominio/datas";
import { criarClienteServidor } from "@/lib/supabase/server";
import type {
  ApprovalRound,
  Subtask,
  SubtaskEntrega,
  SubtaskStatus,
  Task,
  TaskComentario,
  TaskHistory,
  TaskPrioridade,
  TaskReferencia,
  TaskStatus,
} from "@/lib/supabase/database.types";

/**
 * Consultas de tasks.
 *
 * Desde o Sprint 3B a Task é o agrupador e a SUBTAREFA é a unidade de
 * trabalho: dono, prazo, tempo e aprovação vivem nela. Por isso quase tudo
 * aqui parte de `subtasks` e sobe para a task, e não o contrário.
 *
 * Os relacionamentos são resolvidos com consultas separadas e juntados aqui —
 * mesmo motivo do módulo de clientes: o embed do PostgREST depende do nome da
 * constraint de chave estrangeira e quebra em silêncio quando ela muda.
 *
 * Nenhuma consulta filtra por perfil: o RLS já garante que só a equipe lê, e
 * que um cliente só alcança o que foi enviado para ele.
 */

export type FiltrosDeTask = {
  cliente?: string;
  /**
   * A vertente da conta (0118).
   *
   * **ELE SÓ FAZ SENTIDO COM O CLIENTE ESCOLHIDO**, e é por isso que a barra
   * só o oferece ali: "Institucional" existe em duas contas com o mesmo nome
   * e ids diferentes, e um seletor com as vertentes de todas listaria o mesmo
   * nome duas vezes sem dizer de quem é qual. É a decisão da grade do Feed,
   * que é de uma rede só.
   */
  vertente?: string;
  /** Quem trabalha na demanda — casa pelo responsável das SUBTAREFAS. */
  responsavel?: string;
  prioridade?: TaskPrioridade;
  status?: TaskStatus;
  tipo?: string;
  de?: string;
  ate?: string;
  soAtrasadas?: boolean;
};

export type Pessoa = { id: string; nome: string; avatar_url: string | null };

export type TaskDaLista = Task & {
  cliente: { id: string; nome_empresa: string } | null;
  /**
   * A vertente da conta (0118), quando a demanda aponta para uma.
   *
   * **É O NOME E NÃO SÓ O ID**, porque é ele que a linha desenha e o filtro
   * oferece — e a coluna crua já viaja no `...task`. A desativada vem junto:
   * sumir com o nome deixaria a demanda classificada sem dizer em quê.
   */
  vertente: { id: string; nome: string; ativa: boolean } | null;
  /** Quem está na demanda, pelos responsáveis das subtarefas. */
  equipe: Pessoa[];
  subtarefasTotal: number;
  subtarefasConcluidas: number;
  /** Soma das estimativas das subtarefas, em minutos. A Task não tem a sua. */
  estimativaMinutos: number | null;
  /** Soma do tempo real das subtarefas, em minutos. */
  tempoRealMinutos: number | null;
  /** O prazo mais apertado entre as subtarefas em aberto. */
  proximoPrazo: string | null;
  /** Título da subtarefa com aprovação esperando decisão, se houver. */
  aprovacaoPendenteEm: string | null;
  temSubtarefaEmAjustes: boolean;
};

const HOJE = () => hojeNaAgencia();

const CONCLUIDAS: TaskStatus[] = ["concluido"];

/**
 * O PRÓXIMO PRAZO EM ABERTO DE CADA DEMANDA, e ele mora aqui pela razão de
 * sempre: a lista e o contador do cabeçalho faziam a conta cada um por conta
 * própria, e as duas contas discordavam.
 *
 * **Só as FOLHAS e só o que não terminou.** A agrupadora guarda o prazo que
 * tinha antes de ganhar filha (0022) — ele para de contar, e não é apagado —,
 * então incluí-la faz uma demanda inteira aparecer atrasada por causa de uma
 * data que o produto decidiu ignorar. Quem filtra é `folhas()`, que é a mesma
 * função que `enriquecer()` já usa uma linha acima.
 */
export function proximoPrazoAberto(
  linhas: LinhaDeSubtarefa[],
): Map<string, string> {
  const porTask = new Map<string, string>();
  for (const sub of folhas(linhas)) {
    if (sub.status === "concluida" || !sub.prazo) continue;
    const atual = porTask.get(sub.task_id);
    if (!atual || sub.prazo < atual) porTask.set(sub.task_id, sub.prazo);
  }
  return porTask;
}

/**
 * Uma demanda está atrasada quando alguma etapa em aberto passou da data.
 *
 * ---------------------------------------------------------------------------
 * **O CONTADOR DO CABEÇALHO PERGUNTAVA OUTRA COISA, e dizia um número que a
 * tela não tinha como mostrar.** Ele ia direto a `subtasks` procurando
 * `prazo < hoje` e contava `task_id` distinto — sem três das quatro condições
 * que o filtro da lista aplica:
 *
 * - **rascunho entrava.** As outras duas contagens daquele bloco filtram
 *   `publicada_em`, e o comentário em cima delas diz que rascunho não é
 *   indicador da agência; esta, por não tocar em `tasks`, contava a etapa
 *   atrasada de um rascunho — que é invisível para todo mundo menos quem o
 *   criou. O contador cobrava uma demanda que ninguém tinha como abrir;
 * - **demanda concluída entrava**, por uma etapa que ficou aberta dentro dela;
 * - **agrupadora entrava**, com o prazo que ela deixou de exercer.
 *
 * As três somam para o mesmo lado: o número era sempre maior ou igual ao que
 * a lista mostra, nunca menor. É a mesma família do "hoje" que dependia do
 * fuso do processo — um número que só mente para cima é o mais difícil de
 * duvidar, porque ele nunca esconde trabalho, só inventa.
 * ---------------------------------------------------------------------------
 */
export function demandaAtrasada(
  status: TaskStatus,
  proximoPrazo: string | null,
  hoje: string,
): boolean {
  return (
    !CONCLUIDAS.includes(status) && proximoPrazo !== null && proximoPrazo < hoje
  );
}

type LinhaDeSubtarefa = Pick<
  Subtask,
  | "id"
  | "task_id"
  | "parent_id"
  | "titulo"
  | "prazo"
  | "responsavel_id"
  | "status"
  | "estimativa_minutos"
  | "tempo_real_minutos"
>;

/**
 * Completa as tasks com cliente, equipe e o resumo das subtarefas.
 *
 * Exportada porque Minhas Tasks monta a própria consulta — ela parte das
 * subtarefas da pessoa — mas o formato da linha tem de ser exatamente o mesmo,
 * senão board, lista e calendário precisariam de duas versões.
 */
export async function enriquecer(tasks: Task[]): Promise<TaskDaLista[]> {
  if (tasks.length === 0) return [];
  const supabase = await criarClienteServidor();

  const ids = tasks.map((t) => t.id);
  // O rascunho ainda não tem cliente (0028) — ele só aparece na tela de quem
  // o criou, e é ali que a pessoa escolhe.
  const idsDeClientes = [
    ...new Set(tasks.map((t) => t.client_id).filter(Boolean)),
  ] as string[];

  const [{ data: clientes }, { data: subtarefas }, vertentesPorConta] =
    await Promise.all([
      supabase
        .from("clients")
        .select("id, nome_empresa")
        .in("id", idsDeClientes),
      supabase
        .from("subtasks")
        .select(
          "id, task_id, parent_id, titulo, prazo, responsavel_id, status, estimativa_minutos, tempo_real_minutos",
        )
        .in("task_id", ids),
      // AS VERTENTES VÊM NUMA CONSULTA À PARTE, e não num embutido do `select`
      // das tasks. O PostgREST recusa o `select` INTEIRO quando não acha a
      // relação pelo nome escrito — foi assim que uma campanha recém-criada não
      // apareceu em lugar nenhum —, e aqui o estrago seria o board da agência
      // inteiro voltando vazio por causa de um nome de embutido. Duas idas ao
      // banco custam menos que essa classe de bug.
      vertentesDasContas(idsDeClientes),
    ]);

  const porVertente = new Map(
    [...vertentesPorConta.values()].flat().map((v) => [v.id, v]),
  );

  // SÓ AS FOLHAS ENTRAM NA CONTA. Uma etapa que virou agrupadora deixou de
  // ser unidade de trabalho: o tempo dela é o das filhas, e contá-la junto
  // somaria o mesmo trabalho duas vezes — no total de etapas, no tempo e no
  // "x de y concluídas", que nunca fecharia.
  //
  // As linhas das agrupadoras ainda são lidas de propósito: `folhas()`
  // precisa da lista inteira para saber quem tem filha.
  const todasAsLinhas = (subtarefas ?? []) as LinhaDeSubtarefa[];
  const linhas = folhas(todasAsLinhas);
  // O prazo em aberto sai da MESMA função que o contador do cabeçalho usa.
  // Enquanto a conta morava aqui dentro, o contador tinha a dele.
  const prazoAberto = proximoPrazoAberto(todasAsLinhas);

  // Quais subtarefas têm rodada esperando decisão. É o que o board precisa
  // saber para recusar um arrasto com o motivo certo.
  const pendentes = linhas.length
    ? ouFalha(
        "as rodadas pendentes das etapas",
        await supabase
          .from("approval_rounds")
          .select("content_id")
          .eq("content_type", "subtask")
          .eq("status", "pendente")
          .in(
            "content_id",
            linhas.map((s) => s.id),
          ),
      )
    : [];

  const comRodadaPendente = new Set(pendentes.map((r) => r.content_id));

  // AS PESSOAS A MAIS DA ETAPA ENTRAM AQUI, e é o que faz esta coluna
  // responder a pergunta que ela promete.
  //
  // Decisão do usuário: *"quando a pessoa estiver numa task, na parte de
  // equipe, apareçam todas as pessoas que são responsáveis, até mesmo das
  // subetapas"*. As sub-etapas já entravam — `folhas()` as devolve, e é a
  // agrupadora que fica de fora, porque desde a 0022 os campos dela passaram
  // para as filhas. O que não entrava era a SEGUNDA pessoa de cada etapa:
  // `subtasks.responsavel_id` é a PRIMEIRA desde a 0114, e quem manda é
  // `subtask_responsaveis`.
  //
  // **Hoje as duas leituras dão a mesma resposta** — medido: 3 vínculos, 0
  // pessoas a mais —, e é por isso que a ponte durou. Ela diverge no instante
  // em que alguém usar o campo que a 0114 construiu, e aí a coluna Equipe
  // esconderia metade de quem está na demanda.
  const vinculos = linhas.length
    ? ouFalha(
        "as pessoas a mais das etapas",
        await supabase
          .from("subtask_responsaveis")
          .select("subtask_id, user_id")
          .in(
            "subtask_id",
            linhas.map((s) => s.id),
          ),
      )
    : [];

  const maisDaEtapa = new Map<string, string[]>();
  for (const v of vinculos) {
    maisDaEtapa.set(v.subtask_id, [
      ...(maisDaEtapa.get(v.subtask_id) ?? []),
      v.user_id,
    ]);
  }

  const idsDePessoas = [
    ...new Set([
      ...linhas.map((s) => s.responsavel_id).filter(Boolean),
      ...vinculos.map((v) => v.user_id),
    ]),
  ] as string[];
  const pessoas = idsDePessoas.length
    ? ouFalha(
        "as pessoas das etapas",
        await supabase
          .from("profiles")
          .select("id, nome, avatar_url")
          .in("id", idsDePessoas),
      )
    : [];

  const porCliente = new Map((clientes ?? []).map((c) => [c.id, c]));
  const porPessoa = new Map(pessoas.map((p) => [p.id, p]));

  const resumos = new Map<string, ReturnType<typeof resumoVazio>>();
  for (const sub of linhas) {
    const atual = resumos.get(sub.task_id) ?? resumoVazio();
    atual.total += 1;
    if (sub.status === "concluida") atual.concluidas += 1;
    if (sub.status === "em_ajustes") atual.emAjustes = true;
    if (comRodadaPendente.has(sub.id) && !atual.aprovacaoPendenteEm) {
      atual.aprovacaoPendenteEm = sub.titulo;
    }
    if (sub.estimativa_minutos !== null)
      atual.estimativa += sub.estimativa_minutos;
    if (sub.tempo_real_minutos !== null)
      atual.tempoReal += sub.tempo_real_minutos;
    // UMA VEZ POR PESSOA E NÃO POR ETAPA: quem tem três etapas na mesma
    // demanda é um rosto, e três iguais lado a lado leriam como três pessoas.
    // É a regra da pilha de avatares de Minhas Tasks.
    for (const quem of [
      sub.responsavel_id,
      ...(maisDaEtapa.get(sub.id) ?? []),
    ]) {
      const pessoa = quem ? porPessoa.get(quem) : null;
      if (pessoa && !atual.equipe.some((p) => p.id === pessoa.id))
        atual.equipe.push(pessoa);
    }
    resumos.set(sub.task_id, atual);
  }

  // A EQUIPE DA DEMANDA DE CAMPANHA (pedido do usuário): ela não tem etapa
  // própria quando é feita de trabalhos ligados, e a coluna dizia "Ninguém
  // ainda". Entram as pessoas das etapas das tasks ligadas à campanha. Só a
  // equipe: contagens e tempo continuam sendo os da própria demanda.
  const campanhas = ouFalha(
    "as campanhas das demandas",
    await supabase.from("campaigns").select("id, task_id").in("task_id", ids),
  );
  if (campanhas.length > 0) {
    const ligadas = ouFalha(
      "os trabalhos das campanhas",
      await supabase
        .from("tasks")
        .select("id, campanha_id")
        .in(
          "campanha_id",
          campanhas.map((c) => c.id),
        ),
    );
    const daCampanha = new Map(campanhas.map((c) => [c.id, c.task_id]));
    const demandaDoTrabalho = new Map(
      ligadas.map((t) => [
        t.id,
        t.campanha_id ? daCampanha.get(t.campanha_id) : null,
      ]),
    );
    if (ligadas.length > 0) {
      const etapas = ouFalha(
        "as etapas dos trabalhos das campanhas",
        await supabase
          .from("subtasks")
          .select("id, task_id, responsavel_id")
          .in(
            "task_id",
            ligadas.map((t) => t.id),
          ),
      );
      const extras = etapas.length
        ? ouFalha(
            "as pessoas a mais dos trabalhos das campanhas",
            await supabase
              .from("subtask_responsaveis")
              .select("subtask_id, user_id")
              .in(
                "subtask_id",
                etapas.map((e) => e.id),
              ),
          )
        : [];
      const quemPorDemanda = new Map<string, Set<string>>();
      const tarefaDaEtapa = new Map(etapas.map((e) => [e.id, e.task_id]));
      const anotar = (etapaTask: string | undefined, quem: string | null) => {
        const demanda = etapaTask ? demandaDoTrabalho.get(etapaTask) : null;
        if (!demanda || !quem) return;
        quemPorDemanda.set(
          demanda,
          (quemPorDemanda.get(demanda) ?? new Set()).add(quem),
        );
      };
      for (const e of etapas) anotar(e.task_id, e.responsavel_id);
      for (const x of extras)
        anotar(tarefaDaEtapa.get(x.subtask_id), x.user_id);

      const faltam = [
        ...new Set([...quemPorDemanda.values()].flatMap((s) => [...s])),
      ].filter((id) => !porPessoa.has(id));
      if (faltam.length) {
        for (const p of ouFalha(
          "as pessoas dos trabalhos das campanhas",
          await supabase
            .from("profiles")
            .select("id, nome, avatar_url")
            .in("id", faltam),
        ))
          porPessoa.set(p.id, p);
      }
      for (const [demanda, quem] of quemPorDemanda) {
        const atual = resumos.get(demanda) ?? resumoVazio();
        for (const id of quem) {
          const pessoa = porPessoa.get(id);
          if (pessoa && !atual.equipe.some((p) => p.id === pessoa.id))
            atual.equipe.push(pessoa);
        }
        resumos.set(demanda, atual);
      }
    }
  }

  return tasks.map((task) => {
    const r = resumos.get(task.id) ?? resumoVazio();
    return {
      ...task,
      cliente: task.client_id ? (porCliente.get(task.client_id) ?? null) : null,
      vertente: task.vertente_id
        ? (() => {
            const v = porVertente.get(task.vertente_id);
            return v ? { id: v.id, nome: v.nome, ativa: v.ativa } : null;
          })()
        : null,
      equipe: r.equipe,
      subtarefasTotal: r.total,
      subtarefasConcluidas: r.concluidas,
      estimativaMinutos: r.estimativa > 0 ? r.estimativa : null,
      tempoRealMinutos: r.tempoReal > 0 ? r.tempoReal : null,
      proximoPrazo: prazoAberto.get(task.id) ?? null,
      aprovacaoPendenteEm: r.aprovacaoPendenteEm,
      temSubtarefaEmAjustes: r.emAjustes,
    };
  });
}

function resumoVazio() {
  return {
    total: 0,
    concluidas: 0,
    estimativa: 0,
    tempoReal: 0,
    aprovacaoPendenteEm: null as string | null,
    emAjustes: false,
    equipe: [] as Pessoa[],
  };
}

export async function listarTasks(
  filtros: FiltrosDeTask = {},
): Promise<TaskDaLista[]> {
  const supabase = await criarClienteServidor();

  // O filtro por pessoa casa pelas SUBTAREFAS: o "responsável da task" não
  // existe mais, e quem trabalha na demanda é quem tem etapa dentro dela.
  let idsPorPessoa: string[] | null = null;
  if (filtros.responsavel) {
    const suas = ouFalha(
      "as demandas em que a pessoa tem etapa",
      await supabase
        .from("subtasks")
        .select("task_id")
        .eq("responsavel_id", filtros.responsavel),
    );
    idsPorPessoa = [...new Set(suas.map((s) => s.task_id))];
    if (idsPorPessoa.length === 0) return [];
  }

  // RASCUNHO NÃO ENTRA EM LISTA NENHUMA (migration 0028). A RLS já esconde o
  // rascunho DOS OUTROS; este filtro esconde o MEU — ele tem a tela própria,
  // no grupo Rascunhos, e no board ou no calendário seria uma demanda que a
  // equipe vê na minha tela e não vê na dela.
  let consulta = supabase
    .from("tasks")
    .select("*")
    .not("publicada_em", "is", null);

  // A DEMANDA LIGADA A UMA CAMPANHA (0166) MORA DENTRO DA DEMANDA DA
  // CAMPANHA — pedido do usuário: ela sai do board, da lista e do calendário
  // e aparece no detalhe da campanha ("Demandas desta campanha").
  consulta = consulta.is("campanha_id", null);

  if (idsPorPessoa) consulta = consulta.in("id", idsPorPessoa);
  if (filtros.cliente) consulta = consulta.eq("client_id", filtros.cliente);
  // A VERTENTE É FILTRO DE COLUNA, e não de nome: `vertente_id` viaja na
  // própria linha desde a 0118, então não há join nenhum aqui. É isso que
  // faz o recorte valer no board, na lista e no calendário de uma vez — as
  // três leem esta função.
  if (filtros.vertente) consulta = consulta.eq("vertente_id", filtros.vertente);
  if (filtros.prioridade)
    consulta = consulta.eq("prioridade", filtros.prioridade);
  if (filtros.status) consulta = consulta.eq("status", filtros.status);
  if (filtros.tipo) consulta = consulta.eq("task_type_id", filtros.tipo);

  // O período da Task é uma janela: entra tudo que cruza o intervalo pedido.
  if (filtros.de)
    consulta = consulta.or(`data_fim.gte.${filtros.de},data_fim.is.null`);
  if (filtros.ate) consulta = consulta.lte("data_inicio", filtros.ate);

  const linhasDeTask = ouFalha(
    "a lista de demandas",
    await consulta.order("data_fim", {
      ascending: true,
      nullsFirst: false,
    }),
  );
  const tasks = await enriquecer(linhasDeTask);

  if (filtros.soAtrasadas) {
    // Atraso é da SUBTAREFA: a Task não tem prazo próprio. A pergunta mora em
    // `demandaAtrasada()`, que é a mesma que o contador do cabeçalho faz.
    const hoje = HOJE();
    return tasks.filter((t) => demandaAtrasada(t.status, t.proximoPrazo, hoje));
  }

  return tasks;
}

/**
 * Os três números do cabeçalho, contados NA MESMA LISTA que o board desenha.
 *
 * ---------------------------------------------------------------------------
 * **ERAM DUAS PERGUNTAS PARA O MESMO FATO, e o usuário levou duas rodadas para
 * dizer isso:** primeiro em Minhas Tasks, depois aqui — *"Gestão de task, está
 * ainda com uma demanda atrasada, que não encontro"*. Um número que a tela não
 * consegue mostrar é sempre a mesma coisa: alguém perguntou de dois jeitos.
 *
 * O contador ia direto a `subtasks` procurando `prazo < hoje` e contava
 * `task_id` distinto. Faltavam-lhe QUATRO condições que o filtro da lista
 * aplica, e as quatro inflam:
 *
 * 1. **rascunho entrava** — ele não tocava em `tasks`, então a etapa atrasada
 *    de um rascunho contava; a demanda é invisível para todo mundo menos quem
 *    a rascunhou, e o board a esconde por desenho (0028);
 * 2. **demanda concluída entrava** — uma etapa vencida dentro de uma demanda
 *    já entregue é história, não atraso;
 * 3. **a agrupadora entrava** — o prazo dela é o que sobrou de quando ela era
 *    folha (0022), e uma demanda inteira aparecia atrasada por uma data que o
 *    produto decidiu ignorar;
 * 4. **os filtros da tela não entravam.** Esta é a que sobrou depois de as
 *    três primeiras serem consertadas, e é a mais difícil de ver: o cartão de
 *    atrasadas é um botão que LIGA `?atrasadas=1` **mantendo** o cliente, a
 *    prioridade e o status que já estavam na URL — e o contador não recebia
 *    filtro nenhum. Com um cliente escolhido, "1 atrasada · ver quais" levava
 *    a um board vazio de novo, agora por outro motivo.
 *
 * **Por isso a conta deixou de ser uma consulta e passou a ser uma varredura
 * da lista.** Não há como um `count(*)` no banco responder "quantas das que
 * estão nesta tela", porque quem decide o que está na tela é `folhas()` mais
 * `demandaAtrasada()`, que são TypeScript. Duas idas ao banco viraram zero: a
 * lista já estava carregada.
 *
 * *O que se perde, e é consequência aceita:* os três números passaram a ser do
 * RECORTE e não da agência. Filtrando por um cliente, "abertas" conta as dele
 * — o que é o certo, porque é o que o board mostra logo abaixo; antes a tela
 * dizia 12 acima de um board com 3 cartões.
 * ---------------------------------------------------------------------------
 */
export function contarDemandas(tasks: TaskDaLista[], hoje: string) {
  // O MÊS É O DA AGÊNCIA e `concluida_em` é UTC, então a comparação tem o
  // mesmo desvio de algumas horas que a consulta antiga tinha na virada do
  // mês — de propósito: consertá-lo aqui e não no resto do produto criaria
  // duas definições de "este mês", que é exatamente o erro que esta função
  // existe para desfazer.
  const primeiroDoMes = `${hoje.slice(0, 7)}-01`;

  let abertas = 0;
  let atrasadas = 0;
  let concluidasNoMes = 0;

  for (const task of tasks) {
    if (!CONCLUIDAS.includes(task.status)) abertas += 1;
    if (demandaAtrasada(task.status, task.proximoPrazo, hoje)) atrasadas += 1;
    if (
      task.status === "concluido" &&
      task.concluida_em !== null &&
      task.concluida_em.slice(0, 10) >= primeiroDoMes
    ) {
      concluidasNoMes += 1;
    }
  }

  return { abertas, atrasadas, concluidasNoMes };
}

/**
 * A aba de Demandas numa consulta só: a lista, e os números que a descrevem.
 *
 * **O filtro de atrasadas é aplicado AQUI e não em `listarTasks`**, e essa é a
 * linha que impede o número de voltar a divergir: a lista chega inteira, os
 * três contadores são tirados dela, e só então o recorte de atrasadas corta.
 * Pedir a lista já cortada obrigaria a uma segunda consulta para contar — que
 * é de onde a divergência saiu nas duas vezes.
 *
 * `listarTasks` **continua** sabendo filtrar atrasadas, porque o calendário
 * depende disso (`itensDoCalendario` repassa os filtros). Os dois caminhos
 * perguntam a `demandaAtrasada()`, então não há duas respostas possíveis.
 */
export async function demandasDaAba(filtros: FiltrosDeTask) {
  const hoje = HOJE();
  const todas = await listarTasks({ ...filtros, soAtrasadas: false });

  return {
    tasks: filtros.soAtrasadas
      ? todas.filter((t) => demandaAtrasada(t.status, t.proximoPrazo, hoje))
      : todas,
    contadores: contarDemandas(todas, hoje),
  };
}

// ---------------------------------------------------------------------------
// Detalhe
// ---------------------------------------------------------------------------

export type RodadaDetalhada = ApprovalRound & {
  solicitante: Pessoa | null;
  decisor: Pessoa | null;
  /**
   * QUEM RECEBEU (0128), resolvido no mesmo mapa de pessoas que já responde
   * por `solicitado_por` e `decidido_por` — não custa consulta nenhuma.
   *
   * Nulo na rodada interna por definição, e nas rodadas de cliente anteriores
   * à migration: ali ninguém foi nomeado, e a tela diz isso em vez de
   * inventar um nome.
   */
  aprovador: Pessoa | null;
  /**
   * TODOS OS QUE RECEBERAM (0129), na ordem: a pessoa de `aprovador_id`
   * primeiro, e as de `approval_round_aprovadores` atrás dela.
   *
   * **A ORDEM É A DA COLUNA e não a do `created_at`**: depois de uma
   * substituição o gatilho apaga a linha de quem saiu e insere a de quem
   * entrou NO FIM, então pelo carimbo a primeira pessoa deixaria de ser a que
   * a coluna nomeia — e é a coluna que o produto inteiro lê como "quem
   * recebeu" desde a 0128.
   */
  aprovadores: Pessoa[];
};

export type EntregaDetalhada = SubtaskEntrega & {
  autor: Pessoa | null;
  /**
   * O endereço que dá para clicar: a URL assinada quando o arquivo mora no
   * bucket, o próprio `url` quando é link, e `null` quando a assinatura
   * falhou.
   *
   * **Ele nasce aqui e não na tela** porque são QUATRO telas lendo esta lista
   * — o painel da etapa, a área de arquivos da demanda, a fila de aprovações
   * e o portal —, e até a 0121 nenhuma assinava: `tipo = 'arquivo'` existe no
   * `check` desde a 0007 e **nenhum caminho do produto o produzia**, então o
   * `url` cru sempre foi um `http` e nunca quebrou. No instante em que a tela
   * passou a subir arquivo, as quatro passariam a desenhar um caminho de
   * bucket dentro de um `href` — um link que não leva a lugar nenhum.
   */
  assinado: string | null;
  /** Os pontos que o cliente marcou sobre este arquivo (0165). */
  marcas?: MarcaNaEntrega[];
};

export type SubtarefaDetalhada = Subtask & {
  responsavel: Pessoa | null;
  /**
   * Quem mais faz esta etapa, além do `responsavel` (0114).
   *
   * **A primeira pessoa fica FORA desta lista**, e não dentro com um índice
   * zero: `responsavel` já é ela, e tê-la nos dois lugares faria a tela ter de
   * escolher qual ler — e a que divergisse seria esta, que quase nenhuma tela
   * usa.
   */
  outrosResponsaveis: Pessoa[];
  /** De quem ela depende, com o estado de cada uma. */
  dependeDe: { id: string; titulo: string; status: SubtaskStatus }[];
  /** Só os títulos do que ainda não terminou — é o texto do cadeado. */
  dependenciasAbertas: string[];
  rodadas: RodadaDetalhada[];
  entregas: EntregaDetalhada[];
  rodadaPendente: boolean;
  avalInterno: boolean;
  avalFinal: boolean;
  enviadaAoCliente: boolean;
  rodadaAtual: number;
};

export type TaskCompleta = TaskDaLista & {
  subtarefas: SubtarefaDetalhada[];
  referencias: TaskReferencia[];
  comentarios: (TaskComentario & { autor: Pessoa | null })[];
  historico: (TaskHistory & { autor: Pessoa | null })[];
  tipo: { id: string; nome: string } | null;
  autor: Pessoa | null;
};

export async function obterTask(id: string): Promise<TaskCompleta | null> {
  const supabase = await criarClienteServidor();

  // `ouFalha` ANTES do `if (!task)`, e a ordem é a regra: sem linha é a RLS
  // dizendo "isto não é seu", e a tela responde 404 — que é o certo. Erro é o
  // `select` recusado inteiro, e juntar os dois faria "demanda não encontrada"
  // aparecer para uma demanda que existe.
  // O `<Task>` explícito não é enfeite: `maybeSingle()` devolve uma UNIÃO —
  // o ramo de sucesso tem `data: Task` e o de erro tem `data: null`. Deixando
  // o TypeScript inferir, ele casa o parâmetro contra os dois ramos e o `T`
  // sai `never`, o que faz `task.criado_por` não compilar.
  const task = ouFalha<Task>(
    "a demanda",
    await supabase.from("tasks").select("*").eq("id", id).maybeSingle(),
  );
  if (!task) return null;

  const [respEtapas, respReferencias, respComentarios, respHistorico] =
    await Promise.all([
      supabase.from("subtasks").select("*").eq("task_id", id).order("ordem"),
      supabase
        .from("task_referencias")
        .select("*")
        .eq("task_id", id)
        .order("created_at"),
      supabase
        .from("task_comentarios")
        .select("*")
        .eq("task_id", id)
        .order("created_at"),
      supabase
        .from("task_history")
        .select("*")
        .eq("task_id", id)
        .order("created_at", { ascending: false }),
    ]);

  const subtarefas = ouFalha("as etapas da demanda", respEtapas);
  const referencias = ouFalha("as referências da demanda", respReferencias);
  const comentarios = ouFalha("os comentários da demanda", respComentarios);
  const historico = ouFalha("o histórico da demanda", respHistorico);

  const idsDeSubtarefas = subtarefas.map((s) => s.id);

  const [respRodadas, respEntregas, respDependencias] = await Promise.all([
    idsDeSubtarefas.length
      ? supabase
          .from("approval_rounds")
          .select("*")
          .eq("content_type", "subtask")
          .in("content_id", idsDeSubtarefas)
          .order("numero_rodada", { ascending: false })
      : Promise.resolve({ data: [] as ApprovalRound[], error: null }),
    idsDeSubtarefas.length
      ? supabase
          .from("subtask_entregas")
          .select("*")
          .in("subtask_id", idsDeSubtarefas)
          .order("created_at")
      : Promise.resolve({ data: [] as SubtaskEntrega[], error: null }),
    idsDeSubtarefas.length
      ? supabase
          .from("subtask_dependencies")
          .select("subtask_id, depende_de_id")
          .in("subtask_id", idsDeSubtarefas)
      : Promise.resolve({
          data: [] as { subtask_id: string; depende_de_id: string }[],
          error: null,
        }),
  ]);

  const rodadas = ouFalha("as rodadas da demanda", respRodadas);
  const entregas = ouFalha("as entregas das etapas", respEntregas);
  const dependencias = ouFalha("as dependências das etapas", respDependencias);

  // QUEM MAIS RECEBEU CADA ENVIO (0129), numa ida só pela demanda inteira.
  //
  // Ela vem DEPOIS das rodadas porque depende dos ids delas, e ANTES do mapa
  // de pessoas porque os ids dela entram nele — sem isso, a segunda pessoa de
  // um envio apareceria sem nome no histórico. É a forma de `extras` logo
  // abaixo, que faz o mesmo com a segunda pessoa de uma etapa.
  const aprovadoresExtras = rodadas.length
    ? ouFalha(
        "quem mais recebeu cada envio",
        await supabase
          .from("approval_round_aprovadores")
          .select("round_id, user_id")
          .in(
            "round_id",
            rodadas.map((r) => r.id),
          )
          .order("created_at"),
      )
    : [];

  // QUEM MAIS FAZ CADA ETAPA (0114), numa ida só para a demanda inteira.
  //
  // Ela vem ANTES do mapa de pessoas porque os ids dela entram nele: sem isso,
  // a segunda pessoa de uma etapa apareceria como um círculo vazio — a tela
  // teria o id e não o nome.
  const extras = ouFalha(
    "quem mais faz cada etapa",
    await supabase
      .from("subtask_responsaveis")
      .select("subtask_id, user_id")
      .in(
        "subtask_id",
        subtarefas.map((s) => s.id),
      )
      .order("created_at"),
  );

  /* ------------------------------------------ o endereço de cada entrega --
     UMA IDA, pela demanda inteira, e ela sai daqui e não de cada tela: são
     quatro consumidoras desta lista (0121). `assinarArquivos` deixa passar o
     que já começa com `http`, então o link do Drive atravessa sem assinatura
     e o caminho do bucket vira URL de uma hora — as duas formas pelo mesmo
     caminho, que é a razão de ela existir. */
  const assinadasDasEntregas = await assinarArquivos(
    "task-arquivos",
    entregas.map((e) => e.url),
  );
  const marcasPorEntrega = await marcasDasEntregas(entregas.map((e) => e.id));

  const ids = [
    ...new Set(
      [
        task.criado_por,
        ...subtarefas.map((s) => s.responsavel_id),
        ...extras.map((e) => e.user_id),
        ...comentarios.map((c) => c.autor_id),
        ...historico.map((h) => h.autor_id),
        ...rodadas.flatMap((r) => [
          r.solicitado_por,
          r.decidido_por,
          r.aprovador_id,
        ]),
        ...aprovadoresExtras.map((a) => a.user_id),
        ...entregas.map((e) => e.enviado_por),
      ].filter(Boolean),
    ),
  ] as string[];

  const [respPessoas, respTipo] = await Promise.all([
    ids.length
      ? supabase.from("profiles").select("id, nome, avatar_url").in("id", ids)
      : Promise.resolve({ data: [] as Pessoa[], error: null }),
    task.task_type_id
      ? supabase
          .from("task_types")
          .select("id, nome")
          .eq("id", task.task_type_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const pessoas = ouFalha("as pessoas da demanda", respPessoas);
  const tipo = ouFalha<{ id: string; nome: string } | null>(
    "o workflow da demanda",
    respTipo,
  );

  const porPessoa = new Map(pessoas.map((p) => [p.id, p]));
  const porSubtarefa = new Map(subtarefas.map((s) => [s.id, s]));
  const [enriquecida] = await enriquecer([task]);

  const detalhadas: SubtarefaDetalhada[] = subtarefas.map((sub) => {
    const minhasRodadas = rodadas.filter((r) => r.content_id === sub.id);
    const situacao = situacaoDasRodadas(minhasRodadas, sub.tipo_aprovacao);

    const dependeDe = dependencias
      .filter((d) => d.subtask_id === sub.id)
      .map((d) => porSubtarefa.get(d.depende_de_id))
      .filter(Boolean)
      .map((dep) => ({
        id: dep!.id,
        titulo: dep!.titulo,
        status: dep!.status,
      }));

    return {
      ...sub,
      responsavel: sub.responsavel_id
        ? (porPessoa.get(sub.responsavel_id) ?? null)
        : null,
      outrosResponsaveis: extras
        .filter(
          (e) => e.subtask_id === sub.id && e.user_id !== sub.responsavel_id,
        )
        .map((e) => porPessoa.get(e.user_id))
        .filter((p): p is Pessoa => Boolean(p)),
      dependeDe,
      dependenciasAbertas: dependeDe
        .filter((d) => d.status !== "concluida")
        .map((d) => d.titulo),
      rodadas: minhasRodadas.map((r) => ({
        ...r,
        solicitante: porPessoa.get(r.solicitado_por) ?? null,
        decisor: r.decidido_por
          ? (porPessoa.get(r.decidido_por) ?? null)
          : null,
        aprovador: r.aprovador_id
          ? (porPessoa.get(r.aprovador_id) ?? null)
          : null,
        aprovadores: [
          ...(r.aprovador_id ? [r.aprovador_id] : []),
          ...aprovadoresExtras
            .filter((a) => a.round_id === r.id && a.user_id !== r.aprovador_id)
            .map((a) => a.user_id),
        ]
          // O NOME QUE NÃO VOLTOU FICA DE FORA: `profiles_select` é `own or
          // is_gestor()`, então o colaborador lê UM perfil — o dele. A lista
          // mais curta diz o que ela sabe; um "—" afirmaria que há alguém sem
          // nome.
          .map((id) => porPessoa.get(id))
          .filter((p): p is Pessoa => Boolean(p)),
      })),
      entregas: entregas
        .filter((e) => e.subtask_id === sub.id)
        .map((e) => ({
          ...e,
          autor: porPessoa.get(e.enviado_por) ?? null,
          assinado: enderecoDaArte(e.url, assinadasDasEntregas),
          marcas: marcasPorEntrega.get(e.id) ?? [],
        })),
      ...situacao,
    };
  });

  return {
    ...enriquecida,
    autor: porPessoa.get(task.criado_por) ?? null,
    tipo: tipo ?? null,
    subtarefas: detalhadas,
    referencias: referencias ?? [],
    comentarios: comentarios.map((comentario) => ({
      ...comentario,
      autor: porPessoa.get(comentario.autor_id) ?? null,
    })),
    historico: historico.map((evento) => ({
      ...evento,
      autor: evento.autor_id ? (porPessoa.get(evento.autor_id) ?? null) : null,
    })),
  };
}

// ---------------------------------------------------------------------------
// Calendário
// ---------------------------------------------------------------------------

export type ItemDeCalendario = {
  chave: string;
  /**
   * O post entrou aqui no Sprint 12, e é o primeiro item do calendário que
   * NÃO é uma etapa de demanda. A agência precisava de um lugar só
   * para a pergunta "o que sai em que dia" — e um post agendado para o dia 15
   * ocupa a equipe no dia 15 exatamente como uma entrega.
   *
   * `campanha` e `entregavel` chegaram depois, com o mesmo raciocínio. A
   * campanha entra pela data de ENCERRAMENTO, e não como faixa cobrindo o
   * período inteiro: uma Wave de trinta dias pintaria trinta células e
   * empurraria para baixo tudo o que acontece em cada uma delas. O que a
   * equipe precisa ver é o dia em que ela fecha.
   */
  tipo: TipoDeItemDeCalendario;
  taskId: string;
  titulo: string;
  /**
   * De onde esta linha vem — a DEMANDA, para a etapa; a campanha, para o
   * entregável.
   *
   * Decisão do usuário: *"que apareça o nome da task mãe, junto com o nome da
   * Subtarefa"*. A etapa dizia "Layout" e mais nada, e "Layout" é o nome de
   * uma etapa em toda campanha da agência — numa célula com três linhas,
   * nenhuma delas dizia de que trabalho era.
   *
   * Fica nulo no post e na campanha, que não têm mãe: o mês de social e a
   * campanha SÃO a demanda deles, e repetir o próprio nome embaixo do título
   * seria a linha se explicando com ela mesma.
   */
  demanda: string | null;
  /**
   * O DIA EM QUE A ETAPA COMEÇA, e `prazo` é o dia em que ela vence.
   *
   * Decisão do usuário: *"não está aparecendo a data de inicio da tarefa,
   * apenas o final. por exemplo essa tarefa de pauta era inicio dia 26 mas só
   * aparece no dia 27 que é o prazo final"*.
   *
   * **ISTO REVERTE METADE DE UMA DECISÃO DA 0027**, e fica registrado como
   * reversão e não como troca silenciosa. Aquela migration deu período à
   * etapa e escreveu: *"Atraso continua sendo do `prazo`, e o calendário
   * continua mostrando só ele. Começar tarde não é atrasar; entregar tarde é.
   * E uma barra por data dobraria os itens do mês"*.
   *
   * **A PRIMEIRA FRASE CONTINUA INTEIRA — a cor do chip é a situação do
   * PRAZO, e nada mais.** O que cai é só a segunda: ela supõe DUAS linhas, uma
   * por data, e o que entrou é UMA faixa que vai de um dia ao outro. Não há
   * item a mais no mês; há um item mais largo.
   *
   * **Fica nulo onde não há período**, e é o caso comum: a 0027 deixou as duas
   * datas opcionais de propósito — *"quem abre a demanda costuma saber a data
   * de entrega e ainda não saber quando cada etapa começa; exigir as duas
   * faria a pessoa inventar uma"*. Nulo, a faixa é de um dia, que é o que a
   * tela desenhava antes. E é nulo na CAMPANHA, que entra pela data de
   * ENCERRAMENTO desde a 0055 e não como faixa de trinta células.
   */
  inicio: string | null;
  prazo: string;
  prioridade: TaskPrioridade;
  status: TaskStatus;
  concluida: boolean;
  /** A etapa ainda não começou: o calendário a pinta de "A produzir". */
  naoIniciada?: boolean;
  responsavel: Pessoa | null;
  cliente: string | null;
  /**
   * Para onde o item leva, quando não é o detalhe de uma demanda.
   *
   * O post abre na visualização do portal daquele cliente — que é a tela que
   * existe hoje, e é só leitura. A tela interna de produção de posts é de
   * outro sprint; enquanto ela não existe, mandar para um lugar que não
   * existe seria pior que mandar para o portal.
   */
  href?: string;
};

/**
 * O calendário mostra os dois níveis: o fim do período da Task e o prazo de
 * cada subtarefa, cada um no seu dia. É o ponto do módulo — uma entrega no dia
 * 25 costuma ter roteiro no 21 e arte no 23, e quem gerencia precisa ver isso
 * separado.
 */
export async function itensDoCalendario(
  filtros: FiltrosDeTask = {},
): Promise<ItemDeCalendario[]> {
  const tasks = await listarTasks({
    ...filtros,
    de: undefined,
    ate: undefined,
  });
  if (tasks.length === 0) return [];

  const supabase = await criarClienteServidor();

  // Sem o filtro de prazo na consulta, de propósito: para saber quem é
  // agrupadora é preciso ver as filhas, e filha sem prazo não voltaria. O
  // filtro entra depois, em `comPrazo`.
  const todas = ouFalha(
    "as etapas do calendário",
    await supabase
      .from("subtasks")
      .select("*")
      .in(
        "task_id",
        tasks.map((t) => t.id),
      ),
  );

  // A agrupadora fica FORA do calendário. O prazo dela, quando existe, é o que
  // sobrou de quando ela era folha — mostrar os dois poria a mesma entrega
  // duas vezes no mesmo mês, uma delas com uma data que ninguém mais usa.
  const subtarefas = folhas(todas).filter((s) => s.prazo !== null);

  const idsDePessoas = [
    ...new Set(subtarefas.map((s) => s.responsavel_id).filter(Boolean)),
  ] as string[];

  const pessoas = idsDePessoas.length
    ? ouFalha(
        "as pessoas do calendário",
        await supabase
          .from("profiles")
          .select("id, nome, avatar_url")
          .in("id", idsDePessoas),
      )
    : [];

  const porPessoa = new Map(pessoas.map((p) => [p.id, p]));
  const porTask = new Map(tasks.map((t) => [t.id, t]));

  const itens: ItemDeCalendario[] = [];

  // A LINHA DA DEMANDA NÃO EXISTE MAIS, e a ausência é decisão do usuário:
  // *"não considere no calendário a data final da task, apenas o prazo final
  // da última subtarefa"*.
  //
  // E ela já era duplicata pela mecânica: `recalcular_periodo_task()` (0028)
  // escreve `tasks.data_fim` como `max(prazo das folhas)`, então aquela linha
  // caía no MESMO dia que a última etapa, com outro rótulo, dizendo o mesmo
  // fato. O fim do período da demanda continua existindo — ele é o prazo da
  // última etapa dela, que é a linha que ficou.

  for (const sub of subtarefas ?? []) {
    const mae = porTask.get(sub.task_id);
    if (!mae || !sub.prazo) continue;
    // O filtro de pessoa vale pelo responsável da SUBTAREFA: é a pauta dela
    // que se quer enxergar, não a da demanda inteira.
    if (filtros.responsavel && sub.responsavel_id !== filtros.responsavel)
      continue;
    itens.push({
      chave: `subtarefa-${sub.id}`,
      tipo: "subtarefa",
      taskId: sub.task_id,
      titulo: sub.titulo,
      demanda: mae.titulo,
      inicio: sub.data_inicio,
      prazo: sub.prazo,
      prioridade: sub.prioridade,
      status: mae.status,
      concluida: sub.status === "concluida",
      naoIniciada: sub.status === "nao_iniciada",
      responsavel: sub.responsavel_id
        ? (porPessoa.get(sub.responsavel_id) ?? null)
        : null,
      cliente: mae.cliente?.nome_empresa ?? null,
    });
  }

  // **O POST SAIU DAQUI, e o entregável com ele** — decisão do usuário: *"está
  // considerando também os posts dos clientes que vai ser postado naquela
  // data, mas essa visualização eu só preciso saber as pautas e demandas do
  // time, apenas o que de fato é um job internamente"*.
  //
  // O post entrava pela data de PUBLICAÇÃO, que não é trabalho de ninguém: é
  // o dia em que a peça vai ao ar. O trabalho dela já está nesta tela pelo
  // caminho certo — a corrente do mês é uma subtarefa desde a 0088, com dono,
  // prazo e cronômetro —, e o dia em que a peça sobe se lê no calendário do
  // próprio Social Media, que é onde se abre o mês.
  //
  // **E O ENTREGÁVEL ERA DUPLICATA ESTRITA**, que é a mesma razão pela qual a
  // linha da Demanda saiu: a peça de campanha é uma subtarefa desde a 0051, e
  // o espelho da 0080 copia nome e prazo de uma para a outra — então ela caía
  // no MESMO dia, com o MESMO nome, duas vezes. A linha que fica é a melhor
  // das duas: ela carrega o responsável e o rosto, que o entregável não tem.
  // Nada se perde; o que sai é a contagem dobrada.
  //
  // **A CAMPANHA FICA, e o que isso custa está dito:** o encerramento dela não
  // é um job de ninguém — não tem responsável, e some assim que alguém filtra
  // por pessoa. Ela fica porque é a única linha desta tela que diz quando uma
  // campanha fecha, e tirá-la perderia um fato que nada mais mostra aqui.
  //
  // **E ELA SAI QUANDO ALGUÉM FILTRA POR VERTENTE** (0118), pela mesma razão
  // pela qual ela some no filtro por pessoa: `campaigns` não tem vertente, e
  // deixá-la passar afirmaria que o encerramento daquela campanha é da frente
  // escolhida — quando ele é da conta inteira. Um recorte que deixa passar o
  // que ele não sabe classificar é pior que um recorte a menos: a pessoa
  // confere a tela e não tem como saber que aquela linha não foi filtrada.
  if (!filtros.vertente) {
    itens.push(...(await campanhasNoCalendario(filtros)));
  }

  return itens.sort((a, b) => a.prazo.localeCompare(b.prazo));
}

/**
 * As campanhas e os entregáveis, no mesmo calendário.
 *
 * **A campanha entra pelo ENCERRAMENTO, não como faixa do período.** Uma Wave
 * de trinta dias pintaria trinta células e empurraria para baixo tudo o que
 * acontece em cada uma — e o que a equipe precisa ver é o dia em que ela
 * fecha. O começo aparece no detalhe da campanha, que é onde alguém pergunta
 * "quando isso começou?". É a mesma decisão que o calendário já toma com o
 * período da etapa, que mostra só o prazo.
 *
 * **O ENTREGÁVEL NÃO ENTRA MAIS**, e a razão está no chamador: ele é uma
 * subtarefa desde a 0051, o espelho da 0080 copia nome e prazo de uma para a
 * outra, e a mesma peça saía duas vezes no mesmo dia.
 */
async function campanhasNoCalendario(
  filtros: FiltrosDeTask,
): Promise<ItemDeCalendario[]> {
  // Com "pauta da Marina" selecionado, campanha e entregável somem em vez de
  // aparecerem todos: mostrar tudo seria a tela desmentindo o próprio filtro.
  // Eles não têm responsável — `deliverables.responsavel_id` existe, mas
  // ninguém o preenche até a tela interna de produção existir.
  if (filtros.responsavel) return [];

  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("campaigns")
    .select("id, client_id, nome, data_fim, status")
    .order("data_fim");

  if (filtros.cliente) consulta = consulta.eq("client_id", filtros.cliente);

  const linhasDeCampanha = ouFalha(
    "as campanhas do calendário",
    await consulta,
  );
  const campanhas = linhasDeCampanha.filter((c) => c.status !== "cancelada");
  if (campanhas.length === 0) return [];

  // UMA IDA SÓ: a consulta de `deliverables` saiu com as linhas deles.
  const clientes = ouFalha(
    "os clientes das campanhas do calendário",
    await supabase
      .from("clients")
      .select("id, nome_empresa, slug")
      .in("id", [...new Set(campanhas.map((c) => c.client_id))]),
  );

  const porCliente = new Map(clientes.map((c) => [c.id, c]));

  const destino = (clienteId: string, resto: string) => {
    const slug = porCliente.get(clienteId)?.slug;
    return slug ? `/portal/${slug}/campanhas/${resto}` : undefined;
  };

  return campanhas.map((campanha) => ({
    chave: `campanha-${campanha.id}`,
    tipo: "campanha" as const,
    taskId: campanha.id,
    titulo: campanha.nome,
    demanda: null,
    inicio: null,
    prazo: campanha.data_fim,
    prioridade: "normal" as TaskPrioridade,
    status: "em_andamento" as TaskStatus,
    concluida: campanha.status === "finalizada",
    responsavel: null,
    cliente: porCliente.get(campanha.client_id)?.nome_empresa ?? null,
    href: destino(campanha.client_id, campanha.id),
  }));
}

/**
 * URLs temporárias para os arquivos de referência e de entrega.
 *
 * O bucket é privado, então nem miniatura nem download funcionam com o caminho
 * cru. As URLs valem uma hora e são geradas sob a sessão de quem pediu — o RLS
 * do Storage continua valendo.
 */
export async function urlsDosArquivos(
  caminhos: string[],
): Promise<Record<string, string>> {
  if (caminhos.length === 0) return {};

  const supabase = await criarClienteServidor();
  // O ERRO DO STORAGE NÃO PODE SUMIR, e aqui ele não pode estourar tampouco.
  //
  // `ouFalha` não serve: ele fala `PostgrestError`, e o Storage devolve
  // `StorageError`. E a decisão é outra — uma assinatura que falha deixa a
  // miniatura sem carregar, e a tela ao redor (nome, autor, data, download)
  // continua certa. Derrubar a página por causa da imagem seria trocar uma
  // falha parcial por uma total.
  //
  // O que não pode é sumir: sem esta linha, um bucket renomeado ou uma policy
  // de Storage mexida apaga as artes de todas as telas e a única pista é uma
  // moldura cinza. A regra é "nenhuma leitura falha calada", e o mínimo para
  // cumpri-la aqui é o log.
  const { data, error } = await supabase.storage
    .from("task-arquivos")
    .createSignedUrls(caminhos, 3600);
  if (error) console.error("[storage:assinar]", error);

  const mapa: Record<string, string> = {};
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) mapa[item.path] = item.signedUrl;
  }
  return mapa;
}

// ---------------------------------------------------------------------------
// Os rascunhos (migration 0028)
// ---------------------------------------------------------------------------

export type RascunhoDaLista = {
  id: string;
  titulo: string;
  cliente: string | null;
  subtarefas: number;
  /** Quando foi mexido pela última vez — é por ela que os 7 dias contam. */
  updated_at: string;
};

/**
 * Os MEUS rascunhos, do mais recente para o mais antigo.
 *
 * Não precisa filtrar por autor: a RLS já devolve só os meus (`tasks_select`
 * mais a regra restritiva da 0028). O filtro aqui é o contrário — pegar
 * **apenas** os rascunhos, que é o que nenhuma outra consulta do produto faz.
 *
 * O título vem como está, inclusive vazio: quem decide que um rascunho sem
 * nome se chama "Sem título" é a tela, e é lá que a frase mora.
 */
export async function meusRascunhos(): Promise<RascunhoDaLista[]> {
  const supabase = await criarClienteServidor();

  const lista = ouFalha(
    "os meus rascunhos",
    await supabase
      .from("tasks")
      .select("id, titulo, client_id, updated_at")
      .is("publicada_em", null)
      .order("updated_at", { ascending: false }),
  );
  if (lista.length === 0) return [];

  const idsDeClientes = [
    ...new Set(lista.map((r) => r.client_id).filter(Boolean)),
  ] as string[];

  const [{ data: clientes }, { data: etapas }] = await Promise.all([
    idsDeClientes.length
      ? supabase
          .from("clients")
          .select("id, nome_empresa")
          .in("id", idsDeClientes)
      : Promise.resolve({ data: [] as { id: string; nome_empresa: string }[] }),
    supabase
      .from("subtasks")
      .select("task_id")
      .in(
        "task_id",
        lista.map((r) => r.id),
      ),
  ]);

  const porCliente = new Map(
    (clientes ?? []).map((c) => [c.id, c.nome_empresa]),
  );

  return lista.map((r) => ({
    id: r.id,
    titulo: r.titulo,
    cliente: r.client_id ? (porCliente.get(r.client_id) ?? null) : null,
    subtarefas: (etapas ?? []).filter((e) => e.task_id === r.id).length,
    updated_at: r.updated_at,
  }));
}

/**
 * Os meus rascunhos que somem amanhã — os que passaram de seis dias.
 *
 * A pergunta é do banco (`rascunhos_a_expirar`), e não uma consulta montada
 * aqui, porque o prazo é o mesmo que `limpar_rascunhos_abandonados()` usa
 * para apagar. Dois lugares com a mesma contagem de dias divergiriam no dia
 * em que alguém mudasse um dos dois — e o resultado seria avisar de um
 * rascunho que não vai sumir, ou apagar um que ninguém foi avisado.
 */
export async function rascunhosAExpirar(): Promise<
  { id: string; titulo: string }[]
> {
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "os rascunhos a expirar",
    await supabase.rpc("rascunhos_a_expirar"),
  );
  return linhas.map((r) => ({ id: r.id, titulo: r.titulo }));
}

/**
 * As REFERÊNCIAS de uma demanda, e só elas (0125).
 *
 * **É uma leitura pequena e não `obterTask()`**, e a razão é o custo: aquela
 * função faz nove idas ao banco — etapas, rodadas, entregas, dependências,
 * comentários, histórico — para montar a tela da demanda inteira, e o painel
 * da campanha quer uma tabela. É a decisão de `contatosDasMinhasEmpresas()`:
 * uma leitura própria quando a pergunta é outra.
 *
 * **As duas pontas vêm juntas** — as linhas e as URLs assinadas — porque o
 * bucket é privado e caminho cru não abre: separá-las deixaria o chamador
 * podendo esquecer a segunda, que é o bug das miniaturas do portal visto de
 * outro ângulo.
 */
export async function referenciasDaDemanda(taskId: string): Promise<{
  referencias: TaskReferencia[];
  urls: Record<string, string>;
}> {
  const supabase = await criarClienteServidor();

  const referencias = ouFalha(
    "as referências da demanda",
    await supabase
      .from("task_referencias")
      .select("*")
      .eq("task_id", taskId)
      .order("created_at"),
  );

  const urls = await urlsDosArquivos(
    referencias.filter((r) => r.tipo === "arquivo").map((r) => r.url),
  );

  return { referencias, urls };
}

export type DemandaLigada = { id: string; titulo: string; status: string };

/**
 * AS DEMANDAS LIGADAS À CAMPANHA DESTA DEMANDA (0166) — quando a demanda é a
 * de uma campanha. É o que o board deixou de mostrar solto.
 */
export async function demandasLigadasACampanhaDaTask(
  taskId: string,
): Promise<DemandaLigada[]> {
  const supabase = await criarClienteServidor();
  const campanha = ouFalha(
    "a campanha da demanda",
    await supabase
      .from("campaigns")
      .select("id")
      .eq("task_id", taskId)
      .limit(1),
  )[0];
  if (!campanha) return [];
  return ouFalha(
    "as demandas da campanha",
    await supabase
      .from("tasks")
      .select("id, titulo, status")
      .eq("campanha_id", campanha.id)
      .not("publicada_em", "is", null)
      .order("data_inicio"),
  );
}

/**
 * O post extra que esta task acompanha (0212), com o endereço do social do mês
 * da conta já aberto nele (pedido do usuário).
 */
export async function postDoExtra(taskId: string): Promise<string | null> {
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "o post do extra",
    await supabase
      .from("posts")
      .select("id, client_id, data_publicacao")
      .eq("task_extra_id", taskId)
      .limit(1),
  );
  const post = linhas[0];
  if (!post) return null;
  const mes = (post.data_publicacao ?? hojeNaAgencia()).slice(0, 7);
  return `/painel/social-media?mes=${mes}&cliente=${post.client_id}&post=${post.id}`;
}
