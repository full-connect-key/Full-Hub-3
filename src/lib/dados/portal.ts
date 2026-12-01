import { vertenteDoPortal, vertenteDosMateriais } from "@/lib/dados/vertentes";
import "server-only";

import { ouFalha } from "./consulta";
import { fimDaSemanaNaAgencia, hojeNaAgencia } from "@/lib/dominio/datas";
import { criarClienteServidor } from "@/lib/supabase/server";
import { statusParaOCliente, type ItemDoPortal } from "@/lib/dominio/portal";
import { assinarArquivos, enderecoDaArte } from "./conteudo";
import { urlsDosArquivos } from "./campanhas";
import { lerPostsDoCliente, urlsDasArtes } from "./posts";
import { ROTULO_DA_PLATAFORMA } from "@/lib/dominio/posts";
import type { StatusRodada } from "@/lib/supabase/database.types";

/**
 * O que o cliente enxerga no Portal.
 *
 * **O ISOLAMENTO NÃO MORA AQUI, e isso é deliberado.** As policies
 * `tasks_select_cliente`, `subtasks_select_cliente` e
 * `approval_rounds_select_cliente` já recusam o que é de outra empresa — mesmo
 * que esta consulta esqueça o filtro, mesmo que alguém chame a API do Supabase
 * direto. Aqui só montamos o que passou.
 *
 * `clienteId` existe para a visualização administrativa em `/portal/{slug}`.
 * Para a pessoa cliente ele é dispensável; para quem é da equipe NÃO É:
 * `is_staff()` enxerga todos os clientes, e sem este filtro o portal da Mundo
 * Verde mostraria o material da Óptica Visão.
 */

export type Prazos = { hoje: string; fimDaSemana: string };

export function prazosDoPortal(): Prazos {
  // Domingo fecha a semana, como no resto do produto — e as duas datas saem
  // do fuso da AGÊNCIA, não do processo. A conta antiga misturava os dois:
  // `getDay()` é local e `toISOString()` é UTC, então num servidor fora de
  // UTC ela sabia que dia era hoje por um relógio e qual domingo vinha por
  // outro.
  const agora = new Date();
  return { hoje: hojeNaAgencia(agora), fimDaSemana: fimDaSemanaNaAgencia(agora) };
}

/**
 * Todo material que já foi enviado ao cliente, decidido ou não.
 *
 * Uma consulta só para a tela inteira: o cartão de pendências, a lista e os
 * contadores saem daqui e são filtrados pela mesma função de domínio. É o que
 * faz o número bater com a quantidade de cartões.
 *
 * ---------------------------------------------------------------------------
 * **AS TRÊS FRENTES DESISTEM SEPARADAS, e juntá-las num caminho só foi um bug
 * que durou um sprint.** As três linhas abaixo eram o FIM de uma função que
 * começava lendo a etapa — e os dois retornos antecipados dela (sem rodada de
 * etapa, sem demanda) devolviam a resposta INTEIRA vazia, então as duas de
 * baixo nunca rodavam. Numa conta que só tem social — que é a conta comum —
 * isso esvazia o Início, a Biblioteca e a fila de aprovações de uma vez, com
 * o selo da barra lateral continuando certo ao lado, porque ele conta direto
 * em `approval_rounds`.
 *
 * Uma empresa pode ter social sem nenhuma demanda, e campanha sem nenhuma
 * etapa que peça aval. Cada metade responde por si: a ausência de uma não diz
 * nada sobre as outras duas.
 * ---------------------------------------------------------------------------
 */
export async function itensDoPortal(
  clienteId?: string,
): Promise<ItemDoPortal[]> {
  const todos = [
    ...(await etapasComoItens(clienteId)),
    ...(await postsComoItens(clienteId)),
    ...(await entregaveisComoItens(clienteId)),
  ];

  // A BARRA DE VERTENTE (0201): com uma escolhida, ficam os materiais dela e
  // os gerais da conta (sem vertente). Vale para as cinco telas que leem daqui.
  const vertente = await vertenteDoPortal(clienteId);
  let itens = todos;
  if (vertente) {
    const ids = (tipo: string) =>
      todos.filter((i) => i.tipo === tipo).map((i) => i.conteudoId);
    const deCada = await vertenteDosMateriais({
      subtasks: ids("subtask"),
      posts: ids("post"),
      entregaveis: ids("deliverable"),
    });
    itens = todos.filter((i) => {
      const v = deCada.get(`${i.tipo}-${i.conteudoId}`) ?? null;
      return v === null || v === vertente;
    });
  }

  return assinarAsMiniaturas(itens);
}

/**
 * A MINIATURA SAI DAQUI JÁ ASSINADA, e antes ela saía como caminho cru.
 *
 * ===========================================================================
 * O BUG, E POR QUE ELE NÃO ERA O QUE EU TINHA DIAGNOSTICADO
 *
 * As três frentes gravam em `miniatura` o caminho DENTRO do bucket — a
 * entrega da etapa, `posts.arte_url`, `deliverables.arte_url` —, e nenhuma
 * delas assinava. Dos cinco consumidores desta função, só a Biblioteca
 * assinava por conta própria: o Início, os Materiais, a fila de aprovações e
 * o Cronograma punham `f80d…/arte.jpg` num `<img src>`.
 *
 * **Um caminho de bucket não é endereço de nada.** O navegador o resolve
 * contra o domínio do próprio site, pede
 * `https://<o-site>/f80d…/arte.jpg`, leva 404 — e o Supabase não registra
 * pedido nenhum, porque nenhum chegou a ele. Foi assim que este bug se
 * distinguiu do outro: os logs do Storage mostram **200** nas artes do
 * DETALHE de um post (que passa por `urlsDasArtes`) e **nada** nas
 * miniaturas da fila, na mesma sessão, no mesmo minuto.
 *
 * O conserto anterior — tirar `next/image` do caminho da URL assinada — era
 * um bug de verdade e não era ESTE. O que ele fez por este aqui foi dar a
 * ele uma voz: a moldura vazia virou *"Não foi possível carregar"*, e foi o
 * usuário lendo essa frase que mostrou que a causa continuava de pé.
 *
 * ===========================================================================
 * POR QUE AQUI, E NÃO EM CADA FRENTE
 *
 * Porque é por aqui que todo consumidor passa. Assinando em `postsComoItens`
 * eu consertaria a frente que o usuário apontou e deixaria as outras duas —
 * e a sexta tela, a que alguém escrever depois, nasceria quebrada de novo
 * sem nada avisando. É a decisão de `lerPostsDoCliente()` ser a fonte única,
 * dois parágrafos acima: com um lugar só não há onde a divergência morar.
 *
 * **UMA IDA POR BUCKET, e cada caminho vai no bucket dele**, que é a frase
 * que a Biblioteca já escrevia: mandar todos para os três resolveria igual
 * (o que não é do bucket volta ausente) e pagaria três assinaturas por
 * arquivo para esconder de quem lê depois qual arquivo mora onde.
 *
 * **O ENDEREÇO QUE JÁ É ENDEREÇO PASSA DIRETO** — o link de Drive ou de
 * Figma que uma entrega de etapa pode ser —, e o que não assinou vira
 * `null`, nunca o caminho cru: é `enderecoDaArte()` palavra por palavra, e
 * é ele que faz o cartão cair no estado "sem arte" que ele já desenha, em
 * vez de afirmar que a arte está lá e quebrada.
 */
async function assinarAsMiniaturas(
  itens: ItemDoPortal[],
): Promise<ItemDoPortal[]> {
  const doTipo = (tipo: ItemDoPortal["tipo"]) =>
    itens.filter((i) => i.tipo === tipo).map((i) => i.miniatura);

  const [daEtapa, doPost, daPeca] = await Promise.all([
    assinarArquivos("task-arquivos", doTipo("subtask")),
    urlsDasArtes(doTipo("post")),
    urlsDosArquivos(doTipo("deliverable")),
  ]);

  const mapa = {
    subtask: daEtapa,
    post: doPost,
    deliverable: daPeca,
  } as const;

  return itens.map((item) => ({
    ...item,
    miniatura: enderecoDaArte(item.miniatura, mapa[item.tipo]),
  }));
}

/**
 * A etapa de demanda com rodada de escopo cliente, no formato comum.
 *
 * **Ela desiste devolvendo `[]`**, nunca a resposta das três — ver o cabeçalho
 * de `itensDoPortal()`.
 */
async function etapasComoItens(clienteId?: string): Promise<ItemDoPortal[]> {
  const supabase = await criarClienteServidor();

  // Só as de escopo cliente. A aprovação interna inteira — quem pediu, quem
  // validou, o que foi comentado — fica do lado de cá da parede.
  const todas = ouFalha(
    "as rodadas de aprovação do portal",
    await supabase
      .from("approval_rounds")
      .select(
        "id, content_type, content_id, status, solicitado_em, numero_rodada",
      )
      .eq("escopo", "cliente")
      .eq("content_type", "subtask")
      .order("numero_rodada", { ascending: false }),
  );

  if (todas.length === 0) return [];

  const idsDeConteudo = [...new Set(todas.map((r) => r.content_id))];

  const subtarefas = ouFalha(
    "as etapas do portal",
    await supabase
      .from("subtasks")
      .select("id, task_id, titulo, prazo, status")
      .in("id", idsDeConteudo),
  );

  const idsDeTasks = [...new Set(subtarefas.map((s) => s.task_id))];
  if (idsDeTasks.length === 0) return [];

  const tasks = ouFalha(
    "as demandas do portal",
    await supabase
      .from("tasks")
      .select("id, titulo, client_id")
      .in("id", idsDeTasks),
  );

  const idsDeClientes = [
    ...new Set(tasks.map((t) => t.client_id).filter(Boolean)),
  ] as string[];

  const clientes = idsDeClientes.length
    ? ouFalha(
        "as empresas dos materiais do portal",
        await supabase
          .from("clients")
          .select("id, nome_empresa")
          .in("id", idsDeClientes),
      )
    : [];

  const entregas = ouFalha(
    "os arquivos entregues em cada etapa",
    await supabase
      .from("subtask_entregas")
      .select("subtask_id, tipo, url")
      .in("subtask_id", idsDeConteudo),
  );

  const porTask = new Map(tasks.map((t) => [t.id, t]));
  const porCliente = new Map(clientes.map((c) => [c.id, c]));

  const itens: ItemDoPortal[] = [];

  for (const sub of subtarefas) {
    const task = porTask.get(sub.task_id);
    if (!task || !task.client_id) continue;
    if (clienteId && task.client_id !== clienteId) continue;

    // A rodada que vale é a de maior número: as anteriores são o histórico de
    // um ciclo que já fechou.
    const minhas = todas.filter((r) => r.content_id === sub.id);
    const atual = minhas[0] ?? null;

    itens.push({
      rodadaId: atual?.status === "pendente" ? atual.id : null,
      tipo: "subtask",
      conteudoId: sub.id,
      titulo: sub.titulo,
      demanda: task.titulo,
      demandaId: task.id,
      clienteId: task.client_id,
      cliente: porCliente.get(task.client_id)?.nome_empresa ?? "",
      status: statusParaOCliente({
        rodada: atual?.status ?? null,
        etapaConcluida: sub.status === "concluida",
        aguardandoInformacoes: sub.status === "aguardando_informacoes",
      }),
      prazo: sub.prazo,
      enviadoEm: atual?.solicitado_em ?? null,
      // A primeira entrega em imagem serve de miniatura. Link de Figma ou de
      // Drive não vira imagem, então a maioria fica sem — e o cartão sem
      // miniatura é o caso normal, não a exceção.
      miniatura:
        (entregas ?? []).find(
          (e) =>
            e.subtask_id === sub.id && /\.(png|jpe?g|webp|gif)$/i.test(e.url),
        )?.url ?? null,
      // O material que vem de uma demanda se decide na fila de aprovações —
      // e o cartão LEVA até ela. Com `null` o cartão da Home era uma caixa
      // que não respondia ao clique (relato do usuário).
      caminho: "/aprovacoes",
    });
  }

  return itens;
}

/**
 * O material de UMA demanda, do jeito que o cliente o vê.
 *
 * ---------------------------------------------------------------------------
 * **ELA NÃO ABRE NADA QUE JÁ NÃO ESTIVESSE ABERTO.** É a mesma leitura de
 * `itensDoPortal()`, filtrada — a visibilidade continua sendo a RLS
 * (`approval_rounds_select_cliente` e `subtasks_select_cliente`), e um material
 * que a empresa não podia ver antes continua fora. O que muda é o RECORTE.
 *
 * **E é filtro em cima da mesma consulta, não uma consulta nova.** Uma segunda
 * leitura nomeando as mesmas colunas seria o lugar onde as duas divergem, e a
 * que divergisse é a que ninguém abre — a decisão de `rodadasDo()` no motor de
 * aprovação e de `montarCSV` deixar de ter seis donos.
 * ---------------------------------------------------------------------------
 *
 * `clienteId` é obrigatório aqui, ao contrário de `itensDoPortal()`: quem lê
 * isto pode ser a equipe, na visualização administrativa, e `is_staff()`
 * enxerga todas as empresas.
 */
/**
 * OS ARQUIVOS ENTREGUES de um conjunto de etapas.
 *
 * **Ela mora aqui e não na biblioteca que a usa**, porque é este módulo que já
 * lê `subtask_entregas` — para a miniatura de cada material. Uma segunda
 * leitura da mesma tabela noutro arquivo seria o lugar onde as duas divergem,
 * e é também o que tiraria da biblioteca a propriedade de não falar com o
 * banco: sem isso ela chamaria o Supabase direto, e o gerador de protótipo
 * teria que ganhar um stub dela — ou seja, a imagem passaria a conferir o
 * stub em vez da agregação de verdade.
 */
export async function entregasDasEtapas(
  ids: string[],
): Promise<{ subtask_id: string; url: string; nome: string | null }[]> {
  if (ids.length === 0) return [];
  const supabase = await criarClienteServidor();
  return ouFalha(
    "os arquivos entregues das etapas",
    await supabase
      .from("subtask_entregas")
      .select("subtask_id, url, nome")
      .in("subtask_id", ids),
  );
}

export async function materiaisDaDemanda(
  clienteId: string,
  demandaId: string,
): Promise<ItemDoPortal[]> {
  const itens = await itensDoPortal(clienteId);
  return itens.filter((i) => i.demandaId === demandaId);
}

/**
 * Os posts, no mesmo formato dos outros materiais.
 *
 * **A tela inicial não sabe que existe um módulo de social**, e é esse o
 * ponto: "o que está esperando por mim" é uma pergunta só, e a resposta não
 * pode depender de o cliente lembrar de abrir duas telas. Aqui o post é
 * traduzido para `ItemDoPortal` e entra na mesma lista, no mesmo contador, com
 * a mesma ordenação por urgência.
 *
 * O status NÃO passa por `statusParaOCliente()`: `posts.status` já é
 * `content_status` — o post nasce no vocabulário do cliente, e a etapa de
 * demanda é que precisa de tradução. Traduzir de novo seria traduzir duas
 * vezes.
 */
async function postsComoItens(clienteId?: string): Promise<ItemDoPortal[]> {
  const supabase = await criarClienteServidor();

  // ---------------------------------------------------------------------
  // A LEITURA É A MESMA DA ÁREA DE SOCIAL (Sprint 3K), e não um `select`
  // próprio aqui.
  //
  // O sintoma mais revelador do bug 1 era justamente esta divergência: este
  // arquivo não filtrava por data e `postsDoMes` filtrava, então a peça
  // enviada num portão do meio aparecia na tela inicial e sumia na área de
  // Social. O cliente lia "1 material esperando você" e abria uma tela vazia.
  //
  // `lerPostsDoCliente()` é a fonte única. Com um lugar só não há onde a
  // divergência morar — é a decisão de `linhasDoPrecisaDeMim()`, que desenha
  // as linhas e conta o número com a mesma função.
  //
  // Sem filtro de `enviado_em`: `posts_select_cliente` já recusa o que não foi
  // enviado, e repetir a regra aqui criaria um segundo lugar onde ela pode
  // divergir. O `clienteId` é outra coisa — ele existe para a visualização
  // administrativa, onde quem pergunta é da equipe e enxerga todas as
  // empresas.
  // ---------------------------------------------------------------------
  const posts = await lerPostsDoCliente(clienteId);
  if (posts.length === 0) return [];

  const rodadas = ouFalha(
    "as rodadas dos posts do portal",
    await supabase
      .from("approval_rounds")
      .select("id, content_id, status, numero_rodada")
      .eq("content_type", "post")
      .eq("escopo", "cliente")
      .in(
        "content_id",
        posts.map((p) => p.id),
      )
      .order("numero_rodada", { ascending: false }),
  );

  const pendentePorPost = new Map<string, string>();
  const vistos = new Set<string>();
  for (const r of rodadas) {
    if (vistos.has(r.content_id)) continue;
    vistos.add(r.content_id);
    if (r.status === "pendente") pendentePorPost.set(r.content_id, r.id);
  }

  const idsDeClientes = [...new Set(posts.map((p) => p.client_id))];
  const clientes = ouFalha(
    "as empresas dos posts do portal",
    await supabase
      .from("clients")
      .select("id, nome_empresa")
      .in("id", idsDeClientes),
  );
  const porCliente = new Map(clientes.map((c) => [c.id, c.nome_empresa]));

  return posts.map((post) => ({
    rodadaId: pendentePorPost.get(post.id) ?? null,
    tipo: "post" as const,
    conteudoId: post.id,
    titulo: post.tema,
    // A DEMANDA DE UM POST SÃO AS REDES EM QUE ELE VAI AO AR. Ele pode ter
    // nascido de uma etapa de campanha, mas o nome dela é vocabulário interno
    // — e muitos posts não têm etapa nenhuma, que é caso normal e não exceção.
    demanda: post.plataformas.map((p) => ROTULO_DA_PLATAFORMA[p]).join(" + "),
    // Sem demanda no sentido de `tasks.id`: a dele é o mês de social
    // (`posts.social_task_id` desde a 0088), que nunca nasce de um pedido —
    // e por isso a coluna não entra no `select` acima. O tipo explica a
    // escolha.
    demandaId: null,
    clienteId: post.client_id,
    cliente: porCliente.get(post.client_id) ?? "",
    status: post.status,
    // O prazo que conta para o cliente é o de DECIDIR, e não o de publicação:
    // é o único dos dois que depende dele. Sem prazo de decisão, a data de
    // publicação serve de referência — depois dela não adianta mais aprovar.
    prazo: post.prazo_aprovacao ?? post.data_publicacao,
    enviadoEm: post.enviado_em,
    miniatura: post.thumbnail_url ?? post.arte_url,
    caminho: `/social-media/${post.id}`,
  }));
}

/**
 * Os entregáveis de campanha, no mesmo formato dos outros materiais.
 *
 * Pelo mesmo motivo do post: **"o que está esperando por mim" é uma pergunta
 * só**, e a resposta não pode depender de o cliente lembrar de abrir três
 * telas. Aqui o entregável entra na mesma lista, no mesmo contador, com a
 * mesma ordenação por urgência.
 *
 * **O GRUPO NÃO ENTRA, e é a regra de sempre.** Quem tem filho para de ser
 * unidade de trabalho: o grupo não tem rodada, não tem decisão e não tem
 * arquivo. Listá-lo faria o contador de pendências contar uma coisa a mais
 * que não dá para resolver — e o cartão levaria a uma tela que só repete os
 * filhos.
 *
 * O status não passa por `statusParaOCliente()`: `deliverables.status` já é
 * `content_status`, como o do post. Traduzir de novo seria traduzir duas
 * vezes.
 */
async function entregaveisComoItens(
  clienteId?: string,
): Promise<ItemDoPortal[]> {
  const supabase = await criarClienteServidor();

  // Sem filtro de `enviado_em`: `deliverables_select_cliente` já recusa o que
  // não foi enviado, e repetir a regra aqui criaria um segundo lugar onde ela
  // pode divergir.
  let consulta = supabase
    .from("campaigns")
    .select("id, client_id, nome")
    .order("data_fim");

  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  const campanhas = ouFalha("as campanhas do portal", await consulta);
  if (campanhas.length === 0) return [];

  const linhas = ouFalha(
    "os materiais de campanha do portal",
    await supabase
      .from("deliverables")
      .select(
        "id, campaign_id, parent_id, nome, prazo, status, thumbnail_url, arte_url, enviado_em",
      )
      .in(
        "campaign_id",
        campanhas.map((c) => c.id),
      )
      .order("ordem"),
  );
  if (linhas.length === 0) return [];

  const comFilho = new Set(
    linhas.map((d) => d.parent_id).filter(Boolean) as string[],
  );
  const folhasDaArvore = linhas.filter((d) => !comFilho.has(d.id));
  if (folhasDaArvore.length === 0) return [];

  const rodadas = ouFalha(
    "as rodadas dos materiais de campanha",
    await supabase
      .from("approval_rounds")
      .select("id, content_id, status, numero_rodada, solicitado_em")
      .eq("content_type", "deliverable")
      .eq("escopo", "cliente")
      .in(
        "content_id",
        folhasDaArvore.map((d) => d.id),
      )
      .order("numero_rodada", { ascending: false }),
  );

  const atual = new Map<string, { id: string; status: StatusRodada }>();
  for (const r of rodadas) {
    // A de maior número é a que vale; as anteriores são o histórico de um
    // ciclo que já fechou.
    if (!atual.has(r.content_id)) atual.set(r.content_id, r);
  }

  const porCampanha = new Map(campanhas.map((c) => [c.id, c]));

  const idsDeClientes = [...new Set(campanhas.map((c) => c.client_id))];
  const clientes = ouFalha(
    "as empresas das campanhas do portal",
    await supabase
      .from("clients")
      .select("id, nome_empresa")
      .in("id", idsDeClientes),
  );
  const porCliente = new Map(
    clientes.map((c) => [c.id, c.nome_empresa]),
  );

  return folhasDaArvore.flatMap((item) => {
    const campanha = porCampanha.get(item.campaign_id);
    if (!campanha) return [];

    const rodada = atual.get(item.id);

    return [
      {
        rodadaId: rodada?.status === "pendente" ? rodada.id : null,
        tipo: "deliverable" as const,
        conteudoId: item.id,
        titulo: item.nome,
        // A DEMANDA DE UM ENTREGÁVEL É A CAMPANHA. É o que situa a peça, e é
        // o nome que o cliente reconhece — "Wave Outubro Rosa" diz muito
        // mais que o nome do grupo onde ela está pendurada.
        demanda: campanha.nome,
        // Pelo mesmo motivo do post: a demanda dele é a da campanha, e
        // `abrir_campanha()` abre a própria.
        demandaId: null,
        clienteId: campanha.client_id,
        cliente: porCliente.get(campanha.client_id) ?? "",
        status: item.status,
        prazo: item.prazo,
        enviadoEm: item.enviado_em,
        miniatura: item.thumbnail_url ?? item.arte_url,
        caminho: `/campanhas/${campanha.id}/${item.id}`,
      },
    ];
  });
}

/**
 * A atividade recente da conta.
 *
 * Sai de `task_history`, que a policy do cliente já filtra. O que ele vê é o
 * que aconteceu COM O MATERIAL DELE — envio, aprovação, pedido de ajuste —, e
 * não o andamento interno da produção.
 */
export type Atividade = {
  id: string;
  acao: string;
  quando: string;
  sobre: string;
};

const ACOES_VISIVEIS: Record<string, string> = {
  enviada_ao_cliente: "Enviado para a sua aprovação",
  cliente_aprovou: "Você aprovou",
  cliente_pediu_ajustes: "Você pediu ajustes",
};

/**
 * As mesmas ações, contadas para quem NÃO é o cliente.
 *
 * Na visualização administrativa "Você aprovou" seria falso — quem aprovou foi
 * o cliente, e quem está lendo é da agência. Duas listas e não uma frase
 * montada com `voce ? "Você" : "O cliente"`: o texto muda inteiro, não só o
 * sujeito.
 */
const ACOES_PARA_A_EQUIPE: Record<string, string> = {
  enviada_ao_cliente: "Enviado para a aprovação do cliente",
  cliente_aprovou: "O cliente aprovou",
  cliente_pediu_ajustes: "O cliente pediu ajustes",
};

export async function atividadeRecente(
  clienteId?: string,
  comoEquipe = false,
): Promise<Atividade[]> {
  const supabase = await criarClienteServidor();

  const data = ouFalha(
    "a atividade recente do portal",
    await supabase
      .from("task_history")
      .select("id, task_id, subtask_id, acao, created_at")
      .in("acao", Object.keys(ACOES_VISIVEIS))
      .order("created_at", { ascending: false })
      .limit(30),
  );

  const linhas = data;
  if (linhas.length === 0) return [];

  const idsDeTasks = [...new Set(linhas.map((l) => l.task_id))];
  const tasks = ouFalha(
    "as demandas da atividade recente",
    await supabase
      .from("tasks")
      .select("id, titulo, client_id")
      .in("id", idsDeTasks),
  );

  const idsDeSubs = [
    ...new Set(linhas.map((l) => l.subtask_id).filter(Boolean)),
  ] as string[];
  const subs = idsDeSubs.length
    ? ouFalha(
        "as etapas da atividade recente",
        await supabase
          .from("subtasks")
          .select("id, titulo")
          .in("id", idsDeSubs),
      )
    : [];

  const porTask = new Map(tasks.map((t) => [t.id, t]));
  const porSub = new Map(subs.map((s) => [s.id, s]));

  return linhas
    .filter((l) => {
      const task = porTask.get(l.task_id);
      if (!task) return false;
      return !clienteId || task.client_id === clienteId;
    })
    .slice(0, 8)
    .map((l) => ({
      id: l.id,
      acao:
        (comoEquipe ? ACOES_PARA_A_EQUIPE : ACOES_VISIVEIS)[l.acao] ?? l.acao,
      quando: l.created_at,
      sobre:
        (l.subtask_id ? porSub.get(l.subtask_id)?.titulo : null) ??
        porTask.get(l.task_id)?.titulo ??
        "",
    }));
}

/**
 * Registra o acesso.
 *
 * Falha em silêncio de propósito, e é a única escrita do produto que pode: se
 * o registro de auditoria cair, o cliente não pode ficar sem o portal por
 * causa disso. O erro vai para o log do servidor.
 */
export async function registrarAcesso(
  clienteId: string,
  acao: "login" | "visualizou_item" | "download",
  entidade?: { tipo: string; id: string },
): Promise<void> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;

  const { error } = await supabase.from("client_access_log").insert({
    user_id: data.user.id,
    client_id: clienteId,
    acao,
    entity_type: entidade?.tipo ?? null,
    entity_id: entidade?.id ?? null,
  });

  if (error) {
    console.error("[registrarAcesso] não gravou o acesso do portal:", error);
  }
}

/** As pessoas com acesso às empresas de quem pergunta, e o último login. */
export type UsuarioDoCliente = {
  user_id: string;
  nome: string;
  email: string;
  ultimo_acesso: string | null;
};

export async function usuariosDoMeuCliente(): Promise<UsuarioDoCliente[]> {
  const supabase = await criarClienteServidor();
  // `ouFalha` NUMA RPC também: `usuarios_do_meu_cliente` é `security definer`
  // e fecha em `my_client_ids()`, então lista vazia é resposta legítima para
  // quem não tem empresa — mas ERRO de função inexistente (a migration que
  // não rodou) voltava como a mesma lista vazia, e a aba "Quem tem acesso"
  // dizia que ninguém tem acesso.
  const data = ouFalha(
    "os usuários do portal",
    await supabase.rpc("usuarios_do_meu_cliente"),
  );
  return (data ?? []) as UsuarioDoCliente[];
}

export type PreferenciasDeAviso = {
  novo_conteudo: boolean;
  novo_comentario: boolean;
  lembrete_pendencias: boolean;
  frequencia: "imediato" | "diario" | "nunca";
};

const PADRAO: PreferenciasDeAviso = {
  novo_conteudo: true,
  novo_comentario: true,
  lembrete_pendencias: true,
  frequencia: "imediato",
};

/**
 * Quem nunca mexeu nas preferências não tem linha, e recebe o padrão.
 *
 * Criar a linha no primeiro acesso seria escrever no banco por causa de uma
 * leitura — e deixaria uma linha por pessoa que só abriu a tela.
 */
export async function minhasPreferencias(): Promise<PreferenciasDeAviso> {
  const supabase = await criarClienteServidor();

  // `ouFalha` AQUI SEPARA DUAS COISAS QUE O `?? PADRAO` juntava: sem linha é
  // "esta pessoa nunca mexeu", e o padrão é a resposta certa; erro é a consulta
  // recusada, e devolver o padrão faria a tela mostrar as caixas marcadas de
  // fábrica como se fossem a escolha dela. O `.limit(1)` no lugar de
  // `.maybeSingle()` é mecânico: com ele o tipo de `ouFalha` colapsa em `never`.
  const linhas = ouFalha(
    "as suas preferências de aviso",
    await supabase
      .from("client_notification_prefs")
      .select("novo_conteudo, novo_comentario, lembrete_pendencias, frequencia")
      .limit(1),
  );

  return (linhas[0] as PreferenciasDeAviso | undefined) ?? PADRAO;
}
