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
import type { TaskPrioridade } from "@/lib/supabase/database.types";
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

const ROTA = "/painel/gestao-tasks";

function revalidar(taskId: string) {
  revalidatePath(ROTA);
  // Quem executa mexe por Minhas Tasks, e é lá que a etapa precisa mudar.
  revalidatePath("/painel/minhas-tasks");
  revalidatePath(`${ROTA}/${taskId}`);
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

    // A ETAPA QUE GANHA A PRIMEIRA SUB-ETAPA VIRA GRUPO, e grupo não aparece
    // no calendário nem nas tasks de ninguém. Se ela tinha dono, o trabalho
    // dele sumia (relato do usuário, 10/12/2026: a Marcela atrasou por isso).
    // Guardamos a mãe ANTES de inserir, para devolver o trabalho dela como
    // sub-etapa logo abaixo.
    let trabalhoDaMae: {
      titulo: string;
      responsavel_id: string;
      prazo: string | null;
      data_inicio: string | null;
      prioridade: TaskPrioridade;
      estimativa_minutos: number | null;
    } | null = null;
    if (entrada.parent_id) {
      const [{ data: maes }, { data: irmas }] = await Promise.all([
        supabase
          .from("subtasks")
          .select(
            "titulo, responsavel_id, prazo, data_inicio, prioridade, estimativa_minutos, status, social_papel",
          )
          .eq("id", entrada.parent_id)
          .limit(1),
        supabase
          .from("subtasks")
          .select("id")
          .eq("parent_id", entrada.parent_id)
          .limit(1),
      ]);
      const mae = maes?.[0];
      if (
        mae &&
        (irmas ?? []).length === 0 &&
        mae.responsavel_id &&
        mae.status !== "concluida" &&
        mae.social_papel === null &&
        mae.responsavel_id !== (entrada.responsavel_id || null)
      ) {
        trabalhoDaMae = { ...mae, responsavel_id: mae.responsavel_id };
      }
    }

    // A ETAPA QUE ESPERA OUTRA NÃO PODE VIRAR GRUPO (trigger
    // `subtasks_agrupadora`), e a pessoa lia uma recusa sem saída. A espera
    // muda de lugar: sai da mãe e vai para as sub-etapas, que são quem espera.
    let esperasDaMae: string[] = [];
    if (entrada.parent_id) {
      const { data: esperas } = await supabase
        .from("subtask_dependencies")
        .select("depende_de_id")
        .eq("subtask_id", entrada.parent_id);
      esperasDaMae = (esperas ?? []).map((e) => e.depende_de_id);
      if (esperasDaMae.length > 0) {
        await supabase
          .from("subtask_dependencies")
          .delete()
          .eq("subtask_id", entrada.parent_id);
      }
    }
    const devolverEsperas = async (para: string[]) => {
      const linhas = para.flatMap((subtask_id) =>
        esperasDaMae.map((depende_de_id) => ({ subtask_id, depende_de_id })),
      );
      if (linhas.length > 0)
        await supabase.from("subtask_dependencies").insert(linhas);
    };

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
      // Não criou: a espera volta para a mãe, como estava.
      if (entrada.parent_id) await devolverEsperas([entrada.parent_id]);
      return falha(
        `Não foi possível criar a subtarefa: ${error?.message ?? RECUSA_DO_BANCO}`,
      );
    }
    await devolverEsperas([data.id]);

    await registrar(supabase, {
      task_id: taskId,
      subtask_id: data.id,
      acao: "subtarefa_criada",
      para_valor: entrada.titulo.trim(),
      autor_id: sessao.usuarioId,
    });

    if (trabalhoDaMae) {
      const { data: propria, error: erroDaPropria } = await supabase
        .from("subtasks")
        .insert({
          task_id: taskId,
          parent_id: entrada.parent_id,
          titulo: trabalhoDaMae.titulo,
          responsavel_id: trabalhoDaMae.responsavel_id,
          prazo: trabalhoDaMae.prazo,
          data_inicio: trabalhoDaMae.data_inicio,
          prioridade: trabalhoDaMae.prioridade,
          estimativa_minutos: trabalhoDaMae.estimativa_minutos,
          ordem: (ultima?.ordem ?? 0) + 2,
        })
        .select("id");
      if (propria?.[0]) await devolverEsperas([propria[0].id]);
      revalidar(taskId);
      if (erroDaPropria || !propria || propria.length === 0) {
        return sucesso(
          "Subtarefa criada. Atenção: a etapa de cima virou grupo e saiu do calendário de quem a fazia; crie uma sub-etapa para essa pessoa.",
          data.id,
        );
      }
      return sucesso(
        "Subtarefa criada. O trabalho de quem fazia a etapa de cima continua, como sub-etapa logo abaixo.",
        data.id,
      );
    }

    revalidar(taskId);
    return sucesso("Subtarefa criada.", data.id);
  });
}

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
      .select("status, titulo, social_papel, ordem")
      .eq("id", id)
      .maybeSingle();
    if (!antes) return falha("Subtarefa não encontrada.");

    // DAR OK NA FASE DO MÊS DE SOCIAL MARCA TODAS AS PEÇAS DELA — pedido do
    // usuário: concluir "Layout" era recusado com "ainda tem 10 de 10 peças
    // por marcar", e a pessoa tinha de abrir post por post. A ordem da
    // corrente continua valendo (o banco recusa a peça cuja fase anterior não
    // foi feita, e diz qual).
    let avisoDoAval: string | null = null;

    // NA FASE QUE É A ENTREGA AO CLIENTE (em alguns fluxos o próprio "Layout"),
    // encerrar pede o aval interno de todas as peças — e a fase ENCERRA, por
    // quem a faz (0236): o trabalho da pessoa termina ali. O envio das peças
    // segue sozinho depois do aval, e não reabre a fase.
    if (destino === "concluida" && antes.social_papel === "entrega") {
      const { pedirAvalDoMes } = await import(
        "@/app/(interno)/painel/social-media/acoes"
      );
      const aval = await pedirAvalDoMes(taskId);
      avisoDoAval = aval.ok
        ? " O aval interno foi pedido para as peças do mês."
        : ` Sobre o aval interno: ${aval.error}`;
    }

    if (destino === "concluida" && antes.social_papel === "producao") {
      const { error: erroDasPecas } = await supabase
        .from("post_etapa_progresso")
        .update({ concluido: true })
        .eq("subtask_id", id)
        .eq("concluido", false)
        .select("id");
      if (erroDasPecas) {
        return falha(
          [erroDasPecas.message, erroDasPecas.hint].filter(Boolean).join(" "),
        );
      }

      // FECHOU A ÚLTIMA FASE DE PRODUÇÃO (o Layout, no fluxo padrão): o aval
      // interno é pedido sozinho, para todas as peças do mês.
      const { data: seguinte } = await supabase
        .from("subtasks")
        .select("social_papel")
        .eq("task_id", taskId)
        .not("social_papel", "is", null)
        .gt("ordem", antes.ordem)
        .order("ordem")
        .limit(1);
      if (seguinte?.[0]?.social_papel === "entrega") {
        const { pedirAvalDoMes } = await import(
          "@/app/(interno)/painel/social-media/acoes"
        );
        const aval = await pedirAvalDoMes(taskId);
        avisoDoAval = aval.ok
          ? " O aval interno foi pedido para as peças do mês."
          : ` O aval interno não foi pedido sozinho: ${aval.error}`;
      }
    }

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
    return sucesso(`Salvo.${avisoDoAval ?? ""}`);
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

export async function buscarDisponibilidade(
  userId: string,
  inicio: string,
  fim: string,
): Promise<Resultado<DiaDeDisponibilidade[]>> {
  return executarAcao("buscarDisponibilidade", async () => {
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
