"use server";

import { levarParaACampanha } from "@/lib/acoes/ponte-de-arquivos";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirEquipeNaAcao } from "@/lib/acoes/guardas";
import {
  executarAcao,
  falha,
  sucesso,
  type Resultado,
} from "@/lib/acoes/resultado";
import { anunciar } from "@/lib/acoes/ao-vivo";
import { exigirCotaDeComentario } from "@/lib/acoes/limite";
import { disponibilidadeDe } from "@/lib/dados/disponibilidade";
import type { DiaDeDisponibilidade } from "@/lib/dominio/disponibilidade";
import { interpretarTempo } from "@/lib/dominio/tempo";
import { criarClienteServidor } from "@/lib/supabase/server";
import type {
  Database,
  Json,
  SubtaskStatus,
} from "@/lib/supabase/database.types";

type EdicaoDeSubtarefa = Database["public"]["Tables"]["subtasks"]["Update"];
type ClienteSupabase = Awaited<ReturnType<typeof criarClienteServidor>>;
type EventoDeHistorico = Database["public"]["Tables"]["task_history"]["Insert"];

const RECUSA_DO_BANCO = "O banco recusou a operação.";

const RECUSA_DA_SUBTAREFA =
  "O banco recusou a operação. A subtarefa é de quem a executa: só o responsável por ela, " +
  "o Atendimento e a gestão conseguem mexer.";

/**
 * Histórico. Nunca some e nunca é reescrito — é o que permite reconstruir o
 * que foi pedido e o que foi decidido meses depois.
 */
async function registrar(supabase: ClienteSupabase, evento: EventoDeHistorico) {
  await supabase.from("task_history").insert(evento);
}

/**
 * Ações das partes de uma task: subtarefas, referências e comentários.
 *
 * Todas dependem da permissão da task-mãe, que o RLS resolve pela função
 * pode_editar_task() — aqui não repetimos a regra.
 */

const ROTA = "/painel/gestao-tasks";

function revalidar(taskId: string) {
  revalidatePath(ROTA);
  // Quem executa mexe por Minhas Tasks, e é lá que a etapa precisa mudar.
  revalidatePath("/painel/minhas-tasks");
  revalidatePath(`${ROTA}/${taskId}`);
  // O AVISO PEGA CARONA NA REVALIDAÇÃO, e não em cada action.
  //
  // As duas respondem à mesma pergunta — "isto mudou, quem estiver olhando
  // precisa ver de novo" —, e a única diferença é de quem é a tela: a
  // revalidação é da minha, o aviso é da dos outros. Espalhá-lo pelas vinte
  // actions deste arquivo seria garantir que a vigésima primeira esqueça.
  anunciar("task");
}

function vazioParaNulo(valor: unknown): string | null {
  const texto = typeof valor === "string" ? valor.trim() : "";
  return texto === "" ? null : texto;
}

/** Tempo chega como texto livre ("2h30", "150"). Aqui vira minuto inteiro. */
function minutosOuNulo(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  if (typeof valor === "number")
    return Number.isFinite(valor) ? Math.round(valor) : null;
  const lido = interpretarTempo(String(valor));
  return lido ?? null;
}

// --- subtarefas -------------------------------------------------------------

const esquemaDeSubtarefa = z.object({
  /** A etapa de cima, quando esta é uma sub-etapa (migration 0022). Só na
   *  criação: mudar de mãe é arrastar, e ainda não existe essa tela. */
  parent_id: z.string().uuid().nullable().optional(),
  titulo: z.string().min(1).optional(),
  data_inicio: z.string().nullable().optional(),
  descricao_rica: z.unknown().optional(),
  descricao_texto: z.string().nullable().optional(),
  prazo: z.string().nullable().optional(),
  responsavel_id: z.string().uuid().nullable().optional(),
  prioridade: z.enum(["baixa", "normal", "alta", "urgente"]).optional(),
  requer_aprovacao: z.boolean().optional(),
  tipo_aprovacao: z.enum(["interna", "cliente"]).nullable().optional(),
  estimativa: z.union([z.number(), z.string(), z.null()]).optional(),
  ordem: z.number().int().optional(),
});

/**
 * Criar subtarefa é do Atendimento e da gestão — é a policy `subtasks_insert`
 * que diz isso, e a tela apenas não mostra o campo para os outros.
 */
export async function criarSubtarefa(
  taskId: string,
  dados: { titulo: string } & Record<string, unknown>,
): Promise<Resultado<string>> {
  return executarAcao("criarSubtarefa", async () => {
    const sessao = await exigirEquipeNaAcao();

    const validacao = esquemaDeSubtarefa.safeParse(dados);
    if (!validacao.success) return falha("Confira os dados da subtarefa.");
    const entrada = validacao.data;

    if (!entrada.titulo?.trim())
      return falha("A subtarefa precisa de um título.");
    if (entrada.requer_aprovacao && !entrada.tipo_aprovacao) {
      return falha("Diga de que tipo é a aprovação: interna ou do cliente.");
    }

    const supabase = await criarClienteServidor();

    // A ordem é contada DENTRO da etapa de cima quando há uma: a sub-etapa é
    // a primeira da mãe dela, não a oitava da demanda. Contar sobre a task
    // inteira faria a lista de cada mãe começar num número qualquer.
    const consultaDaOrdem = supabase
      .from("subtasks")
      .select("ordem")
      .eq("task_id", taskId);
    const { data: ultima } = await (
      entrada.parent_id
        ? consultaDaOrdem.eq("parent_id", entrada.parent_id)
        : consultaDaOrdem.is("parent_id", null)
    )
      .order("ordem", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data, error } = await supabase
      .from("subtasks")
      .insert({
        task_id: taskId,
        parent_id: entrada.parent_id || null,
        titulo: entrada.titulo.trim(),
        data_inicio: vazioParaNulo(entrada.data_inicio),
        prazo: vazioParaNulo(entrada.prazo),
        responsavel_id: entrada.responsavel_id || null,
        prioridade: entrada.prioridade ?? "normal",
        requer_aprovacao: entrada.requer_aprovacao ?? false,
        tipo_aprovacao: entrada.requer_aprovacao
          ? (entrada.tipo_aprovacao ?? "interna")
          : null,
        estimativa_minutos: minutosOuNulo(entrada.estimativa),
        ordem: (ultima?.ordem ?? 0) + 1,
      })
      .select("id")
      .single();

    if (error || !data) {
      return falha(
        `Não foi possível criar a subtarefa: ${error?.message ?? RECUSA_DO_BANCO}`,
      );
    }

    await registrar(supabase, {
      task_id: taskId,
      subtask_id: data.id,
      acao: "subtarefa_criada",
      para_valor: entrada.titulo.trim(),
      autor_id: sessao.usuarioId,
    });

    revalidar(taskId);
    return sucesso("Subtarefa criada.", data.id);
  });
}

/**
 * Edição dos campos da subtarefa. O STATUS não passa por aqui: ele tem ação
 * própria (`moverSubtarefa`), que checa a máquina de estados antes.
 */
/**
 * Põe ou tira a SEGUNDA pessoa de uma etapa (0114).
 *
 * ---------------------------------------------------------------------------
 * **ELA NÃO É `atualizarSubtarefa` COM UM CAMPO A MAIS**, e a razão é o que a
 * 0114 decidiu: `subtasks.responsavel_id` continua sendo a PRIMEIRA pessoa, e
 * quem manda é `subtask_responsaveis`. Uma lista dentro daquele `update`
 * passaria a escrever nos dois lugares pela mesma ação — e o gatilho que
 * mantém a coluna em dia escreve de volta, então a ordem entre os dois viraria
 * a coisa que decide o resultado.
 *
 * Aqui a escrita é só na tabela, e a coluna acompanha sozinha.
 * ---------------------------------------------------------------------------
 *
 * **O BANCO É QUEM RECUSA.** `subtask_responsaveis_write` pergunta
 * `pode_editar_task()` da demanda — a mesma pergunta que a policy de
 * `subtasks` faz —, então quem não pode distribuir trabalho não consegue se
 * pôr numa etapa. A guarda da rota existe para a mensagem, não para a trava.
 */
export async function mudarResponsavelExtra(
  subtarefaId: string,
  taskId: string,
  usuarioId: string,
  entra: boolean,
): Promise<Resultado> {
  return executarAcao("mudarResponsavelExtra", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    if (entra) {
      const { error } = await supabase
        .from("subtask_responsaveis")
        .insert({ subtask_id: subtarefaId, user_id: usuarioId });
      if (error) return falha(`Não foi possível acrescentar: ${error.message}`);
    } else {
      // `.select()` PORQUE O RLS PODE BARRAR EM SILÊNCIO: um `delete` recusado
      // volta sem erro e sem linha, e a tela diria "pronto" à toa.
      const { data, error } = await supabase
        .from("subtask_responsaveis")
        .delete()
        .eq("subtask_id", subtarefaId)
        .eq("user_id", usuarioId)
        .select("user_id");
      if (error) return falha(`Não foi possível tirar: ${error.message}`);
      if (!data || data.length === 0) {
        return falha(
          "O banco recusou. Distribuir trabalho é de quem edita a demanda.",
        );
      }
    }

    revalidatePath(`${ROTA}/${taskId}`);
    anunciar("etapa");
    return sucesso(
      entra ? "Pessoa acrescentada à etapa." : "Pessoa tirada da etapa.",
    );
  });
}

export async function atualizarSubtarefa(
  id: string,
  taskId: string,
  campos: unknown,
): Promise<Resultado> {
  return executarAcao("atualizarSubtarefa", async () => {
    const sessao = await exigirEquipeNaAcao();

    const validacao = esquemaDeSubtarefa.safeParse(campos);
    if (!validacao.success) return falha("Dados inválidos.");
    const entrada = validacao.data;

    const mudancas: EdicaoDeSubtarefa = {};
    if (entrada.titulo !== undefined) mudancas.titulo = entrada.titulo.trim();
    if (entrada.descricao_rica !== undefined)
      mudancas.descricao_rica = (entrada.descricao_rica ?? null) as Json | null;
    if (entrada.descricao_texto !== undefined)
      mudancas.descricao_texto = entrada.descricao_texto;
    if (entrada.data_inicio !== undefined)
      mudancas.data_inicio = vazioParaNulo(entrada.data_inicio);
    if (entrada.prazo !== undefined)
      mudancas.prazo = vazioParaNulo(entrada.prazo);
    if (entrada.responsavel_id !== undefined)
      mudancas.responsavel_id = entrada.responsavel_id;
    if (entrada.prioridade !== undefined)
      mudancas.prioridade = entrada.prioridade;
    if (entrada.estimativa !== undefined)
      mudancas.estimativa_minutos = minutosOuNulo(entrada.estimativa);
    if (entrada.ordem !== undefined) mudancas.ordem = entrada.ordem;

    // O par (requer_aprovacao, tipo_aprovacao) tem check no banco: ou os dois
    // preenchidos, ou os dois vazios. Mandar um sem o outro seria erro de SQL
    // na cara do usuário; aqui vira mensagem.
    if (entrada.requer_aprovacao !== undefined) {
      mudancas.requer_aprovacao = entrada.requer_aprovacao;
      mudancas.tipo_aprovacao = entrada.requer_aprovacao
        ? (entrada.tipo_aprovacao ?? "interna")
        : null;
    } else if (entrada.tipo_aprovacao !== undefined) {
      mudancas.tipo_aprovacao = entrada.tipo_aprovacao;
      mudancas.requer_aprovacao = entrada.tipo_aprovacao !== null;
    }

    if (Object.keys(mudancas).length === 0) return sucesso("Nada a alterar.");

    const supabase = await criarClienteServidor();

    const anterior =
      entrada.responsavel_id !== undefined
        ? await supabase
            .from("subtasks")
            .select("responsavel_id")
            .eq("id", id)
            .maybeSingle()
        : null;

    const { data, error } = await supabase
      .from("subtasks")
      .update(mudancas)
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) return falha(`Não foi possível salvar: ${error.message}`);
    if (!data) return falha(RECUSA_DA_SUBTAREFA);

    if (
      anterior?.data &&
      anterior.data.responsavel_id !== entrada.responsavel_id
    ) {
      await registrar(supabase, {
        task_id: taskId,
        subtask_id: id,
        acao: "responsavel_alterado",
        de_valor: anterior.data.responsavel_id,
        para_valor: entrada.responsavel_id ?? null,
        autor_id: sessao.usuarioId,
      });
    }

    revalidar(taskId);
    return sucesso("Salvo.");
  });
}

/**
 * Mover a subtarefa de status.
 *
 * As transições que o banco recusa (concluir o que exige aprovação, sair de
 * `nao_iniciada` com dependência aberta) chegam aqui como erro de trigger. A
 * mensagem do Postgres já é escrita para ser lida por gente — ela vem com o
 * nome da subtarefa e o que está faltando —, então é ela que vai para a tela.
 */
export async function moverSubtarefa(
  id: string,
  taskId: string,
  destino: SubtaskStatus,
  tempoReal?: number | string | null,
): Promise<Resultado> {
  return executarAcao("moverSubtarefa", async () => {
    const sessao = await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { data: antes } = await supabase
      .from("subtasks")
      .select("status, titulo")
      .eq("id", id)
      .maybeSingle();
    if (!antes) return falha("Subtarefa não encontrada.");

    const mudancas: EdicaoDeSubtarefa = { status: destino };
    if (tempoReal !== undefined)
      mudancas.tempo_real_minutos = minutosOuNulo(tempoReal);

    const { data, error } = await supabase
      .from("subtasks")
      .update(mudancas)
      .eq("id", id)
      .select("id, status")
      .maybeSingle();

    if (error) return falha(error.message);
    if (!data) return falha(RECUSA_DA_SUBTAREFA);

    await registrar(supabase, {
      task_id: taskId,
      subtask_id: id,
      acao: "status_da_subtarefa",
      de_valor: antes.status,
      para_valor: data.status,
      autor_id: sessao.usuarioId,
    });

    revalidar(taskId);
    return sucesso("Salvo.");
  });
}

export async function removerSubtarefa(
  id: string,
  taskId: string,
): Promise<Resultado> {
  return executarAcao("removerSubtarefa", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("subtasks")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) return falha(`Não foi possível remover: ${error.message}`);
    if (!data) return falha(RECUSA_DA_SUBTAREFA);
    revalidar(taskId);
    return sucesso("Subtarefa removida.");
  });
}

export async function reordenarSubtarefas(
  taskId: string,
  ids: string[],
): Promise<Resultado> {
  return executarAcao("reordenarSubtarefas", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    for (const [indice, id] of ids.entries()) {
      const { error } = await supabase
        .from("subtasks")
        .update({ ordem: indice + 1 })
        .eq("id", id);
      if (error) return falha(`Não foi possível reordenar: ${error.message}`);
    }

    revalidar(taskId);
    return sucesso("Ordem salva.");
  });
}

// --- dependências -----------------------------------------------------------

export async function vincularDependencia(
  taskId: string,
  subtaskId: string,
  dependeDeId: string,
): Promise<Resultado> {
  return executarAcao("vincularDependencia", async () => {
    await exigirEquipeNaAcao();
    if (subtaskId === dependeDeId)
      return falha("Uma subtarefa não depende de si mesma.");

    const supabase = await criarClienteServidor();
    // O ciclo é recusado por trigger, com a mensagem por extenso. Aqui ela
    // passa direto para a tela em vez de virar "erro ao salvar".
    const { error } = await supabase
      .from("subtask_dependencies")
      .insert({ subtask_id: subtaskId, depende_de_id: dependeDeId });

    if (error) return falha(error.message);
    revalidar(taskId);
    return sucesso("Dependência criada.");
  });
}

export async function desvincularDependencia(
  taskId: string,
  subtaskId: string,
  dependeDeId: string,
): Promise<Resultado> {
  return executarAcao("desvincularDependencia", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();
    const { error } = await supabase
      .from("subtask_dependencies")
      .delete()
      .eq("subtask_id", subtaskId)
      .eq("depende_de_id", dependeDeId);
    if (error) return falha(`Não foi possível remover: ${error.message}`);
    revalidar(taskId);
    return sucesso("Dependência removida.");
  });
}

// --- referências ------------------------------------------------------------

/**
 * Anexar um link ou um arquivo de apoio à demanda.
 *
 * ---------------------------------------------------------------------------
 * **O QUE ENTRA AQUI FICA NO HISTÓRICO**, e até esta entrega não ficava: a
 * referência nascia em `task_referencias`, a tela se refazia, e a aba
 * Histórico da demanda **não dizia nada** — relato do usuário, *"quando
 * alguém comenta, ou adiciona um link, nn aparece no histórico da task"*.
 *
 * É a decisão da 0121 um bloco abaixo, palavra por palavra: `anexarEntrega`
 * gravava `entrega_anexada` e a remoção não gravava nada, *"então um arquivo
 * que alguém viu numa segunda-feira podia não existir mais na terça, sem nada
 * dizendo quem o tirou"*. Uma referência é o mesmo material, um nível acima —
 * o PDF do briefing do cliente, a arte de inspiração, o link que orienta a
 * produção —, e quem abre o histórico semanas depois está perguntando
 * exatamente de onde aquilo veio.
 *
 * **O `para_valor` LEVA O NOME e não o endereço inteiro**, que é a forma de
 * `entrega_anexada`: `titulo` quando a pessoa escreveu um, o nome do arquivo
 * quando é upload, e a URL só quando não há nenhum dos dois — um link colado
 * sem título é o caso em que o endereço É o nome.
 *
 * ***E ele não é desenhado hoje, dito em vez de escondido:*** a linha do
 * histórico mostra `para_valor` só nas três ações de status (`MOSTRAM_O_VALOR`,
 * em `[id]/historico.tsx`), porque fora delas o valor é enum em inglês. O que
 * a coluna guarda é o registro — a frase na tela diz *"anexou uma
 * referência"*, e o nome está no banco para quem for reconstruir meses depois,
 * que é o que este histórico existe para fazer.
 * ---------------------------------------------------------------------------
 */
export async function adicionarReferencia(
  taskId: string,
  referencia: {
    tipo: "link" | "arquivo";
    url: string;
    titulo?: string;
    arquivo_nome?: string;
  },
): Promise<Resultado> {
  return executarAcao("adicionarReferencia", async () => {
    const sessao = await exigirEquipeNaAcao();

    if (!referencia.url?.trim()) return falha("Informe o endereço.");

    const supabase = await criarClienteServidor();
    const { error } = await supabase.from("task_referencias").insert({
      task_id: taskId,
      tipo: referencia.tipo,
      url: referencia.url.trim(),
      titulo: vazioParaNulo(referencia.titulo),
      arquivo_nome: vazioParaNulo(referencia.arquivo_nome),
      adicionado_por: sessao.usuarioId,
    });

    if (error) return falha(`Não foi possível adicionar: ${error.message}`);

    await registrar(supabase, {
      task_id: taskId,
      acao: "referencia_anexada",
      para_valor:
        vazioParaNulo(referencia.titulo) ??
        vazioParaNulo(referencia.arquivo_nome) ??
        referencia.url.trim(),
      autor_id: sessao.usuarioId,
    });

    revalidar(taskId);
    return sucesso("Referência adicionada.");
  });
}

/**
 * Tirar uma referência da demanda.
 *
 * **A LEITURA VEM ANTES DO `delete`**, e é a forma de `removerEntrega`: depois
 * de apagar não há mais de onde tirar o nome, e *"referência removida"* sem
 * dizer QUAL é uma linha de histórico que não responde nada. Esta tabela não
 * tem policy de UPDATE de propósito — trocar o endereço de uma referência que
 * alguém já abriu é trocar o destino embaixo de quem a leu —, então remover é
 * o único caminho, e é ele que precisa deixar rastro.
 */
export async function removerReferencia(
  id: string,
  taskId: string,
): Promise<Resultado> {
  return executarAcao("removerReferencia", async () => {
    const sessao = await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { data: antes } = await supabase
      .from("task_referencias")
      .select("titulo, arquivo_nome, url")
      .eq("id", id)
      .limit(1);

    const { error } = await supabase
      .from("task_referencias")
      .delete()
      .eq("id", id);
    if (error) return falha(`Não foi possível remover: ${error.message}`);

    const removida = antes?.[0];
    if (removida) {
      await registrar(supabase, {
        task_id: taskId,
        acao: "referencia_removida",
        de_valor: removida.titulo ?? removida.arquivo_nome ?? removida.url,
        autor_id: sessao.usuarioId,
      });
    }

    revalidar(taskId);
    return sucesso("Referência removida.");
  });
}

/**
 * URL temporária para abrir um arquivo de referência.
 *
 * O bucket é privado: material de cliente não pode ficar acessível por link
 * solto. A URL assinada vale uma hora e é gerada sob a sessão de quem pediu,
 * então o RLS do Storage ainda vale.
 */
export async function urlDoArquivo(
  caminho: string,
): Promise<Resultado<string>> {
  return executarAcao("urlDoArquivo", async () => {
    await exigirEquipeNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.storage
      .from("task-arquivos")
      .createSignedUrl(caminho, 60 * 60);

    if (error || !data)
      return falha(`Não foi possível abrir: ${error?.message ?? "erro"}`);
    return sucesso("Link gerado.", data.signedUrl);
  });
}

// --- comentários ------------------------------------------------------------

/**
 * Comentar na task ou numa subtarefa dela.
 *
 * `interno` é true por padrão, e a tela precisa de um gesto explícito para
 * desmarcar: conversa de equipe não vaza para o Portal por esquecimento.
 *
 * ---------------------------------------------------------------------------
 * **E O COMENTÁRIO ENTRA NO HISTÓRICO**, que é a outra metade do relato do
 * usuário: ele nascia em `task_comentarios`, aparecia na aba Trabalho, e a aba
 * Histórico da mesma demanda não registrava que alguém havia falado. Quem abre
 * o histórico está perguntando *quem mexeu nisto* — e uma conversa é a coisa
 * que mais move uma demanda sem mudar status nenhum.
 *
 * **O TEXTO NÃO VAI PARA O `task_history`, e a ausência é decisão.** O
 * comentário É o conteúdo, e ele mora na própria tabela, visível na aba ao
 * lado: um trecho no histórico seria o mesmo texto em dois lugares, e o que
 * divergiria é a cópia — ninguém reescreve um excerto quando o comentário é
 * editado. A linha do histórico responde quem e quando; o que foi dito se lê
 * onde foi dito.
 *
 * **O `subtask_id` VIAJA quando o comentário é de uma etapa**, para a linha
 * ficar pendurada nela e não solta na demanda. *Hoje a tela nunca o manda —
 * `comentarios.tsx` chama sem `subtaskId` —, e é ponte construída esperando a
 * travessia, não motivo para apagar o campo.*
 * ---------------------------------------------------------------------------
 */
export async function comentar(
  taskId: string,
  texto: string,
  opcoes?: {
    respostaA?: string | null;
    subtaskId?: string | null;
    interno?: boolean;
  },
): Promise<Resultado> {
  return executarAcao("comentar", async () => {
    const sessao = await exigirEquipeNaAcao();
    if (texto.trim().length === 0) return falha("Escreva alguma coisa.");
    await exigirCotaDeComentario(sessao.usuarioId);

    const supabase = await criarClienteServidor();
    const { error } = await supabase.from("task_comentarios").insert({
      task_id: taskId,
      subtask_id: opcoes?.subtaskId || null,
      autor_id: sessao.usuarioId,
      texto: texto.trim(),
      interno: opcoes?.interno ?? true,
      resposta_a: opcoes?.respostaA || null,
    });

    if (error) return falha(`Não foi possível comentar: ${error.message}`);

    await registrar(supabase, {
      task_id: taskId,
      subtask_id: opcoes?.subtaskId || null,
      acao: "comentou",
      autor_id: sessao.usuarioId,
    });

    revalidar(taskId);
    return sucesso("Comentário publicado.");
  });
}

/**
 * Apagar um comentário.
 *
 * **O HISTÓRICO É O ÚNICO RASTRO QUE SOBRA, e é por isso que ele grava.** O
 * `delete` leva a linha de `task_comentarios` inteira: sem esta linha, um
 * comentário que alguém leu na segunda simplesmente não existiu mais na
 * terça — o argumento da 0121, aqui na forma mais aguda, porque uma entrega
 * removida ainda deixa o arquivo no bucket e um comentário não deixa nada.
 *
 * **E O TEXTO APAGADO NÃO É COPIADO PARA CÁ**, ao contrário do nome do arquivo
 * em `entrega_removida`. Quem apaga um comentário quase sempre está moderando
 * — é a régua das Recomendações, *"a gestão modera apagando"* —, e guardar o
 * que ele dizia numa linha que toda a equipe lê desfaria o apagamento pelo
 * outro lado. O histórico diz que alguém removeu um comentário e quando; o que
 * ele dizia é o que se perde, que é o que apagar quer dizer.
 */
export async function removerComentario(
  id: string,
  taskId: string,
): Promise<Resultado> {
  return executarAcao("removerComentario", async () => {
    const sessao = await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    // A ETAPA VEM ANTES DO `delete`, pela razão de `removerReferencia`:
    // depois não há de onde tirá-la, e é ela que pendura a linha na etapa
    // certa quando o comentário era de uma.
    const { data: antes } = await supabase
      .from("task_comentarios")
      .select("subtask_id")
      .eq("id", id)
      .limit(1);

    const { error } = await supabase
      .from("task_comentarios")
      .delete()
      .eq("id", id);
    if (error) return falha(`Não foi possível remover: ${error.message}`);

    await registrar(supabase, {
      task_id: taskId,
      subtask_id: antes?.[0]?.subtask_id ?? null,
      acao: "comentario_removido",
      autor_id: sessao.usuarioId,
    });

    revalidar(taskId);
    return sucesso("Comentário removido.");
  });
}

// --- entregas da subtarefa --------------------------------------------------

/**
 * O material produzido: arquivo no bucket privado ou link.
 *
 * O caminho do arquivo segue a convenção `entregas/<subtask_id>/<nome>` — é
 * por ela que a policy do Storage consegue decidir, por subtarefa, se o
 * cliente pode abrir aquele arquivo.
 */
export async function anexarEntrega(
  taskId: string,
  subtaskId: string,
  entrega: {
    tipo: "link" | "arquivo";
    url: string;
    nome?: string | null;
    observacao?: string | null;
  },
): Promise<Resultado> {
  return executarAcao("anexarEntrega", async () => {
    const sessao = await exigirEquipeNaAcao();
    if (!entrega.url?.trim())
      return falha("Informe o endereço ou envie o arquivo.");

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("subtask_entregas")
      .insert({
        subtask_id: subtaskId,
        tipo: entrega.tipo,
        url: entrega.url.trim(),
        nome: vazioParaNulo(entrega.nome),
        // A OBSERVAÇÃO VEM JUNTO NO LINK, e depois no arquivo (0134): quem
        // cola um endereço está digitando, e escrever ali "é este o certo" é
        // a mesma respirada; quem arrasta um arquivo não digita nada, e para
        // ele o campo está na linha que acabou de aparecer. É um campo só,
        // nos dois caminhos — `comentarEntrega` é a mesma coluna.
        observacao: vazioParaNulo(entrega.observacao),
        enviado_por: sessao.usuarioId,
      })
      .select("id")
      .maybeSingle();

    if (error) return falha(`Não foi possível anexar: ${error.message}`);
    if (!data) {
      // A FRASE NOMEIA AS DUAS PESSOAS DA ETAPA desde a 0121: a policy
      // pergunta `faz_a_subtarefa()`, que lê `subtask_responsaveis` — e não
      // mais a coluna `responsavel_id`, que é só a primeira delas.
      return falha(
        "O banco recusou o anexo. Anexar entrega é de quem faz a etapa, do " +
          "Atendimento ou da gestão.",
      );
    }

    await registrar(supabase, {
      task_id: taskId,
      subtask_id: subtaskId,
      acao: "entrega_anexada",
      para_valor: entrega.nome ?? entrega.url,
      autor_id: sessao.usuarioId,
    });

    // O ARQUIVO DA ETAPA VAI PARA A PEÇA DA CAMPANHA, quando a etapa é uma.
    // Só arquivo, nunca link — e a ponte avisa em vez de recusar, porque o
    // anexo já está gravado.
    if (entrega.tipo === "arquivo") {
      const aviso = await levarParaACampanha(
        supabase,
        subtaskId,
        { url: entrega.url.trim(), nome: entrega.nome ?? null },
        sessao.usuarioId,
      );
      revalidatePath("/painel/aprovacoes");
      if (aviso) {
        revalidar(taskId);
        return sucesso(`Entrega anexada. ${aviso}`);
      }
    }

    revalidar(taskId);
    return sucesso("Entrega anexada.");
  });
}

/**
 * O que É este arquivo — a observação de uma entrega (0134).
 *
 * Decisão do usuário: *"quero que quando a pessoa vai fazer uma entrega, ela
 * possa comentar e subir um link, para especificar qual a entrega certa
 * daquela task"*.
 *
 * ---------------------------------------------------------------------------
 * **É UM `update`, E A TABELA GANHOU A PRIMEIRA POLICY DE UPDATE DELA NA
 * 0134.** `subtask_entregas` tinha SELECT, INSERT e DELETE desde a 0007 e
 * mais nada: quem escreve `approval_round_id` é o gatilho do carimbo (0121),
 * que é `security definer` e passa por fora da RLS.
 *
 * **E a edição é o caso comum**: quem sobe o PSD, o PDF e o JPG só sabe dizer
 * *"este é o certo"* depois de ver os três.
 *
 * **O BANCO É QUEM DECIDE QUEM ESCREVE**, e esta função não repete a
 * pergunta: a policy é `enviado_por = auth.uid() or is_gestor()` — a mesma de
 * quem apaga, desde a 0007 —, e uma segunda pergunta aqui seria a 0060 de
 * novo. O `.select()` é o que separa "recusado" de "gravado": sem ele um
 * update barrado pelo RLS volta sem erro e sem linha, e a tela diria "salvo".
 *
 * ***E A OBSERVAÇÃO NÃO ENTRA NO `task_history`, dito em vez de escondido:***
 * ela é uma nota sobre um arquivo que o histórico já registrou quando foi
 * anexado, e gravar cada correção de texto encheria a trilha da demanda com
 * linhas que não contam uma decisão. O que fica registrado é o anexo e a
 * remoção, que é o que muda o material.
 */
export async function comentarEntrega(
  id: string,
  taskId: string,
  observacao: string,
): Promise<Resultado> {
  return executarAcao("comentarEntrega", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("subtask_entregas")
      .update({ observacao: vazioParaNulo(observacao) })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      const dica = (error as { hint?: string | null }).hint;
      return falha(
        dica
          ? `${error.message} ${dica}`
          : `Não foi possível salvar: ${error.message}`,
      );
    }
    if (!data) {
      return falha(
        "O banco recusou a observação. Comentar a entrega é de quem a anexou " +
          "ou da gestão.",
      );
    }

    revalidar(taskId);
    return sucesso(
      observacao.trim() ? "Observação salva." : "Observação apagada.",
    );
  });
}

/**
 * Tirar um arquivo da entrega de uma etapa.
 *
 * **O QUE SAI DAQUI FICA NO HISTÓRICO** (0121). Até aqui a remoção não
 * deixava rastro nenhum: `anexarEntrega` gravava `entrega_anexada` em
 * `task_history` e esta função não gravava nada — então um arquivo que
 * alguém viu numa segunda-feira podia não existir mais na terça, sem nada
 * dizendo quem o tirou. É a decisão da 0048 um módulo ao lado, onde apagar
 * um slide **grava uma versão** com o que restou: remoção se registra, não
 * se apaga.
 *
 * **E o arquivo que já saiu da agência nem chega aqui:** o gatilho
 * `subtask_entregas_nao_apaga_enviada` recusa apagar uma entrega carimbada
 * com uma rodada, nomeando o número dela. A tela já esconde o botão nesse
 * caso; esta mensagem é para quem montar a chamada à mão — e é a recusa do
 * banco que ela mostra, com o `hint` junto, porque ele diz o que fazer no
 * lugar.
 */
export async function removerEntrega(
  id: string,
  taskId: string,
): Promise<Resultado> {
  return executarAcao("removerEntrega", async () => {
    const sessao = await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    // O NOME VEM ANTES DO `delete`, e não há como ser depois: a linha some, e
    // com ela o nome que o histórico precisa. É a mesma ordem do diálogo que
    // conta o que vai junto antes de apagar a campanha.
    const { data: antes } = await supabase
      .from("subtask_entregas")
      .select("nome, url, subtask_id")
      .eq("id", id)
      .maybeSingle();

    const { data, error } = await supabase
      .from("subtask_entregas")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) {
      const dica = (error as { hint?: string | null }).hint;
      return falha(
        dica
          ? `${error.message} ${dica}`
          : `Não foi possível remover: ${error.message}`,
      );
    }
    if (!data) return falha(RECUSA_DO_BANCO);

    if (antes) {
      await registrar(supabase, {
        task_id: taskId,
        subtask_id: antes.subtask_id,
        acao: "entrega_removida",
        de_valor: antes.nome ?? antes.url,
        autor_id: sessao.usuarioId,
      });
    }

    revalidar(taskId);
    return sucesso("Entrega removida.");
  });
}

/**
 * Os dias de quem vai receber o trabalho (migration 0081).
 *
 * **É LEITURA NUMA ACTION, e isso tem precedente:** `buscarPreviaDoLink` das
 * Recomendações faz o mesmo. A convenção manda leitura para `lib/dados/`, que
 * é `server-only` e serve quem renderiza no servidor; aqui quem pergunta é a
 * faixa dentro do painel lateral, que é `"use client"` e troca de mês sem
 * recarregar a página. Ou vira action, ou vira rota de API com guarda escrita
 * à mão.
 *
 * **Ela usa o cliente da própria pessoa**, então `is_staff()` dentro de
 * `disponibilidade()` continua sendo quem decide. A guarda aqui é a primeira
 * barreira, não a única — e ela faz a MESMA pergunta, pela razão escrita no
 * corpo da função.
 *
 * E ela mora NESTE arquivo e não em `acoes.ts`: a pergunta é sobre o
 * responsável de uma ETAPA, e é aqui que as ações da etapa vivem. **Os dois
 * chamadores não são daqui**, e é o que fez a guarda de rota ser errada: o
 * painel da etapa em Gestão de Tasks e a tela de abrir o mês de social.
 */
export async function buscarDisponibilidade(
  userId: string,
  inicio: string,
  fim: string,
): Promise<Resultado<DiaDeDisponibilidade[]>> {
  return executarAcao("buscarDisponibilidade", async () => {
    // ------------------------------------------------------------------
    // A GUARDA É `is_staff()`, E NÃO A ROTA DE GESTÃO DE TASKS.
    //
    // Ela era `exigirRotaNaAcao(ROTA)`, e ROTA é `/painel/gestao-tasks`,
    // que é `GESTAO`. **Esta action tem DOIS chamadores**, e o segundo é a
    // tela de abrir o mês de social — que é `EQUIPE` na rota e
    // `souDoAtendimento()` na porta desde a 0046. Então o colaborador do
    // Atendimento abria o mês, escolhia quem faz a etapa, clicava para ver
    // os dias dela e levava *"Seu perfil não permite esta ação"* — numa
    // tela que o produto diz que é dele.
    //
    // **É a 0059 outra vez, e com o mesmo diagnóstico:** a guarda da action
    // estava mais apertada que o banco. `disponibilidade()` é
    // `security definer` com `is_staff()` na primeira linha (0081), porque
    // quem distribui numa demanda pode ser o colaborador do Atendimento —
    // está escrito lá, em quantas palavras. Uma pergunta a mais aqui não
    // acrescenta trava nenhuma: ela só recusa quem o banco aceita.
    //
    // E a pergunta certa é a MESMA do banco, não uma parecida: `is_staff()`
    // de um lado e `exigirEquipeNaAcao()` do outro são a mesma frase nos
    // dois idiomas da casa.
    // ------------------------------------------------------------------
    await exigirEquipeNaAcao();
    return sucesso("", await disponibilidadeDe(userId, inicio, fim));
  });
}

/**
 * PAUSAR SÓ O CRONÔMETRO (0210, pedido do usuário): a etapa continua "Em
 * andamento", e o relógio para de contar até ser retomado.
 */
export async function pausarCronometro(
  id: string,
  pausar: boolean,
): Promise<Resultado> {
  return executarAcao("pausarCronometro", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("subtasks")
      .update({ cronometro_pausado: pausar })
      .eq("id", id)
      .eq("status", "em_andamento")
      .select("id");

    if (error) return falha(error.message);
    if (!data?.length) return falha("Só dá para pausar o tempo de uma etapa em andamento.");

    revalidatePath("/painel", "layout");
    return sucesso(pausar ? "Cronômetro pausado." : "Cronômetro retomado.");
  });
}
