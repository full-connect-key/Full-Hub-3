"use server";

import { revalidatePath } from "next/cache";

import {
  exigirAtendimentoNaAcao,
  exigirEquipeNaAcao,
} from "@/lib/acoes/guardas";
import {
  aindaNaoTratado,
  colunasDoConteudo,
  daSubtarefa,
  esquemaDeEnvio,
  ROTULOS_DO_ENVIO,
  type Conteudo,
} from "@/lib/aprovacoes/conteudo";
import { gravarOsOutrosAprovadores } from "@/lib/aprovacoes/aprovadores";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import {
  executarAcao,
  falha,
  sucesso,
  type Resultado,
} from "@/lib/acoes/resultado";
import { situacaoDasRodadas } from "@/lib/tasks/state-machine";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { anunciar } from "@/lib/acoes/ao-vivo";
import { clientesQueQueremReceber } from "@/lib/email/destinatarios";
import { despacharEmail } from "@/lib/email/enviar";
import { materialParaAprovar } from "@/lib/email/mensagens";

const ROTA = "/painel/gestao-tasks";
const FILA = "/painel/gestao-tasks";

type ClienteSupabase = Awaited<ReturnType<typeof criarClienteServidor>>;
type EventoDeHistorico = Database["public"]["Tables"]["task_history"]["Insert"];

function revalidar(taskId: string) {
  revalidatePath(ROTA);
  revalidatePath(`${ROTA}/${taskId}`);
  revalidatePath(FILA);
  revalidatePath("/painel/minhas-tasks");
  anunciar("aprovacao");
}

async function registrar(supabase: ClienteSupabase, evento: EventoDeHistorico) {
  await supabase.from("task_history").insert(evento);
}

type Contexto = {
  subtarefa: {
    id: string;
    task_id: string;
    titulo: string;
    responsavel_id: string | null;
    requer_aprovacao: boolean;
    tipo_aprovacao: "interna" | "cliente" | null;
    status: Database["public"]["Enums"]["subtask_status"];
  };
  rodadas: {
    id: string;
    numero_rodada: number;
    escopo: "interna" | "cliente";
    status: Database["public"]["Enums"]["status_rodada"];
  }[];
};

async function lerSubtarefa(
  supabase: ClienteSupabase,
  id: string,
): Promise<Contexto | null> {
  const { data: subtarefa } = await supabase
    .from("subtasks")
    .select(
      "id, task_id, titulo, responsavel_id, requer_aprovacao, tipo_aprovacao, status",
    )
    .eq("id", id)
    .maybeSingle();
  if (!subtarefa) return null;

  return { subtarefa, rodadas: await rodadasDo(supabase, daSubtarefa(id)) };
}

function etapaDaRodada(rodada: {
  content_type: string;
  content_id: string;
}): string | null {
  return rodada.content_type === "subtask" ? rodada.content_id : null;
}

async function rodadasDo(supabase: ClienteSupabase, conteudo: Conteudo) {
  const { data } = await supabase
    .from("approval_rounds")
    .select("id, numero_rodada, escopo, status")
    .eq("content_type", conteudo.tipo)
    .eq("content_id", conteudo.id)
    .order("numero_rodada", { ascending: false });
  return data ?? [];
}

export async function enviarParaAprovacao(
  subtaskId: string,
  opcoes?: { semArquivo?: boolean },
): Promise<Resultado> {
  return executarAcao("enviarParaAprovacao", async () => {
    const sessao = await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const ctx = await lerSubtarefa(supabase, subtaskId);
    if (!ctx) return falha("Subtarefa não encontrada.");

    const { subtarefa } = ctx;

    if (!subtarefa.requer_aprovacao) {
      return falha(
        "Esta subtarefa não exige aprovação — ela se conclui direto.",
      );
    }
    // O responsável envia a dele. A gestão também pode, para destravar quando
    // a pessoa está fora — é o que o trigger `validar_nova_rodada` já permite,
    // e a tela oferece o botão nos dois casos. Recusar aqui deixaria um botão
    // que só dá erro.
    const souOResponsavel = subtarefa.responsavel_id === sessao.usuarioId;
    const souGestor =
      sessao.profile.role === "desenvolvedor" ||
      sessao.profile.role === "socio";
    if (!souOResponsavel && !souGestor) {
      return falha(
        "Só o responsável pela subtarefa, ou a gestão, envia para aprovação.",
      );
    }

    const situacao = situacaoDasRodadas(ctx.rodadas, subtarefa.tipo_aprovacao);
    if (situacao.rodadaPendente) {
      return falha("Já existe uma rodada esperando decisão nesta subtarefa.");
    }

    // Entrega anexada, ou uma confirmação explícita de que não há arquivo.
    // Enviar em branco sem dizer nada deixa quem vai aprovar sem o que olhar.
    const { count } = await supabase
      .from("subtask_entregas")
      .select("id", { count: "exact", head: true })
      .eq("subtask_id", subtaskId);

    if ((count ?? 0) === 0 && !opcoes?.semArquivo) {
      return falha(
        "Anexe o arquivo ou o link da entrega — ou confirme que esta etapa não gera arquivo.",
      );
    }

    const numero = situacao.rodadaAtual + 1;

    const { data: rodada, error } = await supabase
      .from("approval_rounds")
      .insert({
        ...colunasDoConteudo(daSubtarefa(subtaskId)),
        numero_rodada: numero,
        escopo: "interna",
        // Quem consta como solicitante é sempre quem PRODUZIU: é dele a
        // entrega, e é a ele que a decisão volta. A gestão apertar o botão no
        // lugar dele não muda de quem é o trabalho.
        solicitado_por: subtarefa.responsavel_id ?? sessao.usuarioId,
      })
      .select("id")
      .single();

    if (error || !rodada)
      return falha(error?.message ?? "Não foi possível abrir a rodada.");

    const { data: movida, error: erroDoStatus } = await supabase
      .from("subtasks")
      .update({ status: "enviada_aprovacao" })
      .eq("id", subtaskId)
      .select("id")
      .maybeSingle();

    if (erroDoStatus || !movida) {
      // A rodada sem a subtarefa correspondente deixaria a fila mostrando um
      // item que não existe. Desfaz.
      await supabase.from("approval_rounds").delete().eq("id", rodada.id);
      return falha(
        erroDoStatus?.message ?? "Não foi possível mover a subtarefa.",
      );
    }

    await registrar(supabase, {
      task_id: subtarefa.task_id,
      subtask_id: subtaskId,
      approval_round_id: rodada.id,
      acao: "enviada_para_aprovacao",
      para_valor: `Rodada ${numero}`,
      autor_id: sessao.usuarioId,
    });

    revalidar(subtarefa.task_id);
    // "AVAL INTERNO PEDIDO" e nao "Enviada para aprovacao": esta e a frase de
    // uma ACAO que acabou de acontecer, e o vocabulario de cada acao e um so
    // desde a 0092 — abrir a rodada interna se chama *pedir aval interno*. O
    // rotulo antigo repetia o nome de um STATUS que nem se chama mais assim.
    return sucesso(`Aval interno pedido — rodada ${numero}.`);
  });
}

/** A gestão aprova a rodada interna. */
export async function aprovarInterna(
  roundId: string,
  comentario?: string,
): Promise<Resultado> {
  return executarAcao("aprovarInterna", async () => {
    // Atendimento ou gestão (0168). No post quem decide continua sendo a
    // policy `pode_aprovar_post`: zero linhas é recusa.
    const sessao = await exigirAtendimentoNaAcao();
    const supabase = await criarClienteServidor();

    const { data: rodada } = await supabase
      .from("approval_rounds")
      .select("id, content_type, content_id, numero_rodada, escopo, status")
      .eq("id", roundId)
      .maybeSingle();

    if (!rodada) return falha("Rodada não encontrada.");
    if (rodada.status !== "pendente")
      return falha("Esta rodada já foi decidida.");
    if (rodada.escopo !== "interna")
      return falha("Esta rodada é a do cliente, não a interna.");

    // O POST DECIDE POR AQUI TAMBÉM, e antes disto ele não decidia por lugar
    // nenhum: esta função parava em `aindaNaoTratado` e a tela de Social não
    // tinha botão de aprovar. O post ficava em "Revisão" para sempre e, como
    // `podeEnviarAoCliente()` exige o aval, nunca chegava ao cliente.
    if (rodada.content_type === "post") {
      return decidirRodadaDePost(
        supabase,
        sessao.usuarioId,
        rodada,
        "aprovada",
        comentario,
      );
    }

    // A PEÇA DE CAMPANHA DECIDE POR AQUI TAMBÉM, e antes disto ela não decidia
    // por lugar nenhum — pela mesma razão do post um parágrafo acima: a regra
    // estava no banco desde a 0033 e nenhuma tela a alcançava.
    if (rodada.content_type === "deliverable") {
      return decidirRodadaDeEntregavel(
        supabase,
        sessao.usuarioId,
        rodada,
        "aprovada",
        comentario,
      );
    }

    const alvo = etapaDaRodada(rodada);
    if (!alvo) {
      return falha(
        aindaNaoTratado({ tipo: rodada.content_type, id: rodada.content_id }),
      );
    }

    const ctx = await lerSubtarefa(supabase, alvo);
    if (!ctx) return falha("Subtarefa não encontrada.");

    // Aqui havia a trava de autoaprovação, e ela saiu na migration 0029 por
    // decisão do usuário: a gestão decide qualquer rodada interna, inclusive
    // a da etapa que está no próprio nome.
    const { data, error } = await supabase
      .from("approval_rounds")
      .update({
        status: "aprovada",
        decidido_por: sessao.usuarioId,
        decidido_em: new Date().toISOString(),
        comentario: comentario?.trim() || null,
      })
      .eq("id", roundId)
      .select("id")
      .maybeSingle();

    if (error) return falha(error.message);
    if (!data)
      return falha(
        "O banco recusou a aprovação: só a gestão decide rodada interna.",
      );

    // Tipo interna: acabou, a subtarefa conclui.
    // Tipo cliente: ela FICA esperando. O envio ao cliente é um ato
    // deliberado de quem gerencia, não uma consequência automática.
    let mensagem = "Aprovada internamente.";
    if (ctx.subtarefa.tipo_aprovacao === "interna") {
      const { error: erroDoStatus } = await supabase
        .from("subtasks")
        .update({ status: "concluida" })
        .eq("id", alvo)
        .select("id");
      if (erroDoStatus) return falha(erroDoStatus.message);
      mensagem = "Aprovada — subtarefa concluída.";
    } else {
      mensagem =
        'Aprovada internamente. Agora dá para usar "Enviar ao cliente".';
    }

    await registrar(supabase, {
      task_id: ctx.subtarefa.task_id,
      subtask_id: alvo,
      approval_round_id: roundId,
      acao: "aprovacao_interna",
      para_valor: `Rodada ${rodada.numero_rodada}`,
      autor_id: sessao.usuarioId,
    });

    if (comentario?.trim()) {
      await supabase.from("task_comentarios").insert({
        task_id: ctx.subtarefa.task_id,
        subtask_id: alvo,
        approval_round_id: roundId,
        autor_id: sessao.usuarioId,
        texto: comentario.trim(),
        interno: true,
      });
    }

    // A ETAPA QUE O CLIENTE APROVA JÁ SEGUE PARA ELE — ver
    // `enviarSozinhoAoCliente`.
    if (ctx.subtarefa.tipo_aprovacao === "cliente") {
      const { data: demandas } = await supabase
        .from("tasks")
        .select("client_id")
        .eq("id", ctx.subtarefa.task_id)
        .limit(1);
      const envio = await enviarSozinhoAoCliente(
        supabase,
        "subtask",
        alvo,
        demandas?.[0]?.client_id ?? null,
      );
      mensagem = envio.ok
        ? "Aprovada internamente, e a etapa já foi enviada ao cliente."
        : `Aprovada internamente. O envio ao cliente não saiu sozinho: ${envio.motivo}`;
    }

    revalidar(ctx.subtarefa.task_id);
    return sucesso(mensagem);
  });
}

/** A gestão pede ajustes. Sem motivo escrito, a ação é recusada. */
export async function solicitarAjustesInterna(
  roundId: string,
  comentario: string,
  /** A área que faz o ajuste (0238). Só o post usa; sem ela, vale o layout. */
  area?: "conteudo" | "arte" | "ambos",
): Promise<Resultado> {
  return executarAcao("solicitarAjustesInterna", async () => {
    // Atendimento ou gestão (0168). No post quem decide continua sendo a
    // policy `pode_aprovar_post`: zero linhas é recusa.
    const sessao = await exigirAtendimentoNaAcao();

    if (!comentario?.trim()) {
      return falha(
        "Diga o que precisa ser ajustado — pedido sem motivo não ajuda ninguém.",
      );
    }

    const supabase = await criarClienteServidor();

    const { data: rodada } = await supabase
      .from("approval_rounds")
      .select("id, content_type, content_id, numero_rodada, escopo, status")
      .eq("id", roundId)
      .maybeSingle();

    if (!rodada) return falha("Rodada não encontrada.");
    if (rodada.status !== "pendente")
      return falha("Esta rodada já foi decidida.");

    if (rodada.content_type === "post") {
      // A ÁREA VAI ANTES DA DECISÃO: quem abre a etapa de ajuste lê a rodada
      // no instante em que ela muda de status.
      if (area) {
        if (!["conteudo", "arte", "ambos"].includes(area))
          return falha("Escolha a área que faz o ajuste.");
        const { error: erroDaArea } = await supabase.rpc(
          "marcar_escopo_do_ajuste",
          { p_round: roundId, p_escopo: area },
        );
        if (erroDaArea) return falha(erroDaArea.message);
      }
      return decidirRodadaDePost(
        supabase,
        sessao.usuarioId,
        rodada,
        "ajustes_solicitados",
        comentario,
      );
    }

    if (rodada.content_type === "deliverable") {
      return decidirRodadaDeEntregavel(
        supabase,
        sessao.usuarioId,
        rodada,
        "ajustes_solicitados",
        comentario,
      );
    }

    const alvo = etapaDaRodada(rodada);
    if (!alvo) {
      return falha(
        aindaNaoTratado({ tipo: rodada.content_type, id: rodada.content_id }),
      );
    }

    const ctx = await lerSubtarefa(supabase, alvo);
    if (!ctx) return falha("Subtarefa não encontrada.");
    const { data, error } = await supabase
      .from("approval_rounds")
      .update({
        status: "ajustes_solicitados",
        decidido_por: sessao.usuarioId,
        decidido_em: new Date().toISOString(),
        comentario: comentario.trim(),
      })
      .eq("id", roundId)
      .select("id")
      .maybeSingle();

    if (error) return falha(error.message);
    if (!data)
      return falha(
        "O banco recusou a decisão: só a gestão decide rodada interna.",
      );

    const { error: erroDoStatus } = await supabase
      .from("subtasks")
      .update({ status: "em_ajustes" })
      .eq("id", alvo)
      .select("id");
    if (erroDoStatus) return falha(erroDoStatus.message);

    await supabase.from("task_comentarios").insert({
      task_id: ctx.subtarefa.task_id,
      subtask_id: alvo,
      approval_round_id: roundId,
      autor_id: sessao.usuarioId,
      texto: comentario.trim(),
      interno: true,
    });

    await registrar(supabase, {
      task_id: ctx.subtarefa.task_id,
      subtask_id: alvo,
      approval_round_id: roundId,
      acao: "ajustes_solicitados",
      para_valor: `Rodada ${rodada.numero_rodada}`,
      autor_id: sessao.usuarioId,
    });

    revalidar(ctx.subtarefa.task_id);
    return sucesso("Ajustes solicitados. O responsável foi avisado.");
  });
}

export async function enviarParaCliente(
  subtaskId: string,
  envio: unknown,
): Promise<Resultado> {
  return executarAcao("enviarParaCliente", async () => {
    // ATENDIMENTO OU GESTÃO (`is_atendimento()`), confirmado pelo usuário.
    const sessao = await exigirAtendimentoNaAcao();

    const validacao = esquemaDeEnvio.safeParse(envio);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "enviarParaCliente",
          validacao.error,
          envio,
          "Confira o envio.",
          ROTULOS_DO_ENVIO,
        ),
      );
    }

    const supabase = await criarClienteServidor();

    const ctx = await lerSubtarefa(supabase, subtaskId);
    if (!ctx) return falha("Subtarefa não encontrada.");

    if (ctx.subtarefa.tipo_aprovacao !== "cliente") {
      return falha("Esta subtarefa não é de aprovação do cliente.");
    }
    // A TRAVA DE "PRÓPRIA ENTREGA" SAIU NA 0060, aqui e no banco, no mesmo
    // commit — ver o comentário gêmeo em `social-media/acoes.ts`.

    const situacao = situacaoDasRodadas(
      ctx.rodadas,
      ctx.subtarefa.tipo_aprovacao,
    );
    if (!situacao.avalInterno) {
      return falha("Esta rodada ainda não passou pelo aval interno.");
    }
    if (situacao.enviadaAoCliente) {
      return falha("Esta rodada já foi enviada ao cliente.");
    }

    const { data: rodada, error } = await supabase
      .from("approval_rounds")
      .insert({
        ...colunasDoConteudo(daSubtarefa(subtaskId)),
        numero_rodada: situacao.rodadaAtual,
        escopo: "cliente",
        solicitado_por: sessao.usuarioId,
        aprovador_id: validacao.data.aprovadorIds[0],
        mensagem: validacao.data.mensagem,
      })
      .select("id")
      .single();

    if (error || !rodada)
      return falha(error?.message ?? "Não foi possível enviar.");

    await registrar(supabase, {
      task_id: ctx.subtarefa.task_id,
      subtask_id: subtaskId,
      approval_round_id: rodada.id,
      acao: "enviada_ao_cliente",
      para_valor: `Rodada ${situacao.rodadaAtual}`,
      autor_id: sessao.usuarioId,
    });

    const { data: demanda } = await supabase
      .from("tasks")
      .select("client_id")
      .eq("id", ctx.subtarefa.task_id)
      .maybeSingle();

    if (demanda?.client_id) {
      despacharEmail(
        await clientesQueQueremReceber(demanda.client_id, "novo_conteudo"),
        materialParaAprovar({
          titulo: ctx.subtarefa.titulo,
          oQueE: "um material",
          rota: "/portal/aprovacoes",
        }),
      );
    }

    // OS OUTROS APROVADORES ENTRAM DEPOIS, e um aviso no lugar de uma recusa:
    // a rodada já está gravada e o cliente já foi avisado.
    const avisoDosOutros = await gravarOsOutrosAprovadores(
      supabase,
      rodada.id,
      validacao.data.aprovadorIds,
    );

    revalidar(ctx.subtarefa.task_id);
    return sucesso(
      avisoDosOutros ?? "Enviada ao cliente. Ela já aparece no Portal.",
    );
  });
}

async function decidirRodadaDePost(
  supabase: ClienteSupabase,
  usuarioId: string,
  rodada: { id: string; content_id: string; numero_rodada: number },
  decisao: "aprovada" | "ajustes_solicitados",
  comentario?: string,
): Promise<Resultado> {
  const { data: post } = await supabase
    .from("posts")
    .select("id, tema, responsavel_id, client_id, data_publicacao, versao_atual, task_extra_id")
    .eq("id", rodada.content_id)
    .maybeSingle();

  if (!post) return falha("Post não encontrado.");

  const { data, error } = await supabase
    .from("approval_rounds")
    .update({
      status: decisao,
      decidido_por: usuarioId,
      decidido_em: new Date().toISOString(),
      comentario: comentario?.trim() || null,
    })
    .eq("id", rodada.id)
    .select("id")
    .maybeSingle();

  if (error) return falha(error.message);
  // `.select()` porque uma escrita barrada pelo RLS volta sem erro e sem
  // linha. Quem barraria aqui é `approval_rounds_decide`, que desde a 0033 já
  // aceita post — por `pode_aprovar_post()`, que é `is_gestor()`.
  if (!data) {
    return falha(
      "O banco recusou a decisão: só a gestão decide rodada interna.",
    );
  }

  if (post.responsavel_id) {
    const { error: erroDoAviso } = await supabase.rpc("notificar", {
      p_user_id: post.responsavel_id,
      p_tipo: "aprovacao",
      p_titulo:
        decisao === "aprovada"
          ? `Aval interno aprovado: "${post.tema}"`
          : `Ajustes pedidos em "${post.tema}"`,
      p_corpo: comentario?.trim() || null,
      p_link: "/painel/social-media",
    });
    if (erroDoAviso) {
      console.error("[decidirRodadaDePost] o sino não tocou:", erroDoAviso);
    }
  }

  // O AVAL INTERNO JÁ ENVIA AO CLIENTE (pedido do usuário, para todo tipo de
  // demanda): aprovar e enviar eram dois cliques, e o segundo ficava esquecido
  // com o material pronto. O envio é o mesmo de sempre — mesmas travas, mesmo
  // aviso —, só não espera alguém apertar.
  const envio =
    decisao === "aprovada"
      ? await enviarSozinhoAoCliente(supabase, "post", post.id, post.client_id)
      : null;
  const foiJunto = envio?.ok === true;

  revalidatePath("/painel/social-media");
  revalidatePath("/painel/gestao-tasks");
  if (foiJunto) revalidatePath("/portal", "layout");
  anunciar("post");

  return sucesso(
    decisao === "aprovada"
      ? foiJunto
        ? "Aval interno dado, e o post já foi enviado ao cliente."
        : `Aval interno dado. O envio ao cliente não saiu sozinho: ${
            envio && !envio.ok ? envio.motivo : "use o botão Enviar ao cliente"
          }`
      : "Ajustes pedidos. O post voltou para quem produziu.",
  );
}

/**
 * ENVIA AO CLIENTE LOGO DEPOIS DO AVAL INTERNO, sem ninguém apertar o botão.
 *
 * Usa as MESMAS ações do envio manual (post, peça de campanha, etapa de
 * demanda): tudo o que elas conferem e avisam continua valendo. Quem recebe
 * são todas as pessoas que aprovam pela conta; a conta sem ninguém no portal
 * vai com a lista vazia, como no envio manual.
 *
 * Falhar aqui NÃO desfaz o aval: o material fica em "prontos para enviar",
 * com o botão, e a mensagem diz o motivo.
 */
async function enviarSozinhoAoCliente(
  supabase: ClienteSupabase,
  tipo: "post" | "deliverable" | "subtask",
  id: string,
  clienteId: string | null,
): Promise<{ ok: true } | { ok: false; motivo: string }> {
  let aprovadorIds: string[] = [];
  if (clienteId) {
    const { data: aprovadores } = await supabase.rpc("aprovadores_da_conta", {
      p_client_id: clienteId,
    });
    aprovadorIds = (aprovadores ?? []).map((a) => a.user_id);
  }
  const envio = { aprovadorIds, mensagem: null };

  try {
    const r =
      tipo === "post"
        ? await (
            await import("@/app/(interno)/painel/social-media/acoes")
          ).enviarAoCliente(id, envio)
        : tipo === "deliverable"
          ? await (
              await import("@/app/(interno)/painel/aprovacoes/acoes-de-campanha")
            ).enviarEntregavelAoCliente(id, envio)
          : await enviarParaCliente(id, envio);
    return r.ok ? { ok: true } : { ok: false, motivo: r.error };
  } catch (erro) {
    console.error("[envio depois do aval]", erro);
    return { ok: false, motivo: "o envio falhou; use o botão Enviar ao cliente" };
  }
}

async function decidirRodadaDeEntregavel(
  supabase: ClienteSupabase,
  usuarioId: string,
  rodada: { id: string; content_id: string; numero_rodada: number },
  decisao: "aprovada" | "ajustes_solicitados",
  comentario?: string,
): Promise<Resultado> {
  const { data: peca } = await supabase
    .from("deliverables")
    .select("id, nome, responsavel_id, campaign_id")
    .eq("id", rodada.content_id)
    .maybeSingle();

  if (!peca) return falha("Material de campanha não encontrado.");

  const { data, error } = await supabase
    .from("approval_rounds")
    .update({
      status: decisao,
      decidido_por: usuarioId,
      decidido_em: new Date().toISOString(),
      comentario: comentario?.trim() || null,
    })
    .eq("id", rodada.id)
    .select("id")
    .maybeSingle();

  if (error) return falha(error.message);
  // `.select()` porque uma escrita barrada pelo RLS volta sem erro e sem
  // linha. Quem barraria aqui é `approval_rounds_decide`, que desde a 0033 já
  // aceita entregável — por `pode_aprovar_entregavel()`.
  if (!data) {
    return falha(
      "O banco recusou a decisão: só a gestão decide rodada interna.",
    );
  }

  // O AVAL JÁ ENVIA AO CLIENTE, como no post — ver `enviarSozinhoAoCliente`.
  let envioDaPeca: { ok: true } | { ok: false; motivo: string } | null = null;
  if (decisao === "aprovada") {
    const { data: campanhas } = await supabase
      .from("campaigns")
      .select("client_id")
      .eq("id", peca.campaign_id)
      .limit(1);
    envioDaPeca = await enviarSozinhoAoCliente(
      supabase,
      "deliverable",
      peca.id,
      campanhas?.[0]?.client_id ?? null,
    );
    if (envioDaPeca.ok) revalidatePath("/portal", "layout");
  }

  revalidatePath("/painel/aprovacoes");
  revalidatePath(`/painel/aprovacoes/campanhas/${peca.campaign_id}`);
  revalidatePath("/painel/gestao-tasks");
  // A ETAPA MUDOU DE STATUS, então Minhas Tasks mudou. Sem esta linha, quem
  // produziu veria a lista de ontem até recarregar à mão — e a peça que voltou
  // é justamente a que ele está procurando ali.
  revalidatePath("/painel/minhas-tasks");
  anunciar("aprovacao");

  return sucesso(
    decisao === "aprovada"
      ? envioDaPeca?.ok
        ? "Aval interno dado, e a peça já foi enviada ao cliente."
        : `Aval interno dado. O envio ao cliente não saiu sozinho: ${
            envioDaPeca && !envioDaPeca.ok
              ? envioDaPeca.motivo
              : "use o botão Enviar ao cliente"
          }`
      : "Ajustes pedidos. O material voltou para quem o produziu, com o seu recado.",
  );
}

export async function enviarConcluidaAoAtendimento(
  subtaskId: string,
): Promise<Resultado> {
  return executarAcao("enviarConcluidaAoAtendimento", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { data: linhas, error: erroDaLeitura } = await supabase
      .from("subtasks")
      .select("id, status, requer_aprovacao, tipo_aprovacao")
      .eq("id", subtaskId)
      .limit(1);
    if (erroDaLeitura) return falha(erroDaLeitura.message);
    const sub = linhas?.[0];
    if (!sub) return falha("Subtarefa não encontrada.");

    if (!sub.requer_aprovacao || sub.tipo_aprovacao !== "cliente") {
      const { data, error } = await supabase
        .from("subtasks")
        .update({ requer_aprovacao: true, tipo_aprovacao: "cliente" })
        .eq("id", subtaskId)
        .select("id");
      if (error) return falha(error.message);
      if (!data || data.length === 0)
        return falha("O banco recusou ligar a aprovação do cliente nesta etapa.");
    }

    if (sub.status === "concluida") {
      const { data, error } = await supabase
        .from("subtasks")
        .update({ status: "em_andamento" })
        .eq("id", subtaskId)
        .select("id");
      if (error) return falha(error.message);
      if (!data || data.length === 0)
        return falha("O banco recusou reabrir esta etapa.");
    }

    const envio = await enviarParaAprovacao(subtaskId);
    if (!envio.ok) return envio;
    return sucesso(
      "Enviada ao atendimento. Depois do aval, ela segue para o cliente.",
    );
  });
}

export async function abrirAjuste(
  subtaskId: string,
  pedido: {
    escopo: "conteudo" | "arte" | "ambos";
    conteudoId?: string | null;
    arteId?: string | null;
  },
): Promise<Resultado> {
  return executarAcao("abrirAjuste", async () => {
    await exigirAtendimentoNaAcao();

    const querConteudo = pedido.escopo !== "arte";
    const querArte = pedido.escopo !== "conteudo";
    if (querConteudo && !pedido.conteudoId) {
      return falha("Escolha quem refaz o conteúdo.");
    }
    if (querArte && !pedido.arteId) {
      return falha("Escolha quem refaz a arte.");
    }

    const supabase = await criarClienteServidor();
    const { data: linhas, error: erroDaLeitura } = await supabase
      .from("subtasks")
      .select(
        "id, task_id, parent_id, titulo, status, prioridade, requer_aprovacao, tipo_aprovacao",
      )
      .eq("id", subtaskId)
      .limit(1);
    if (erroDaLeitura) return falha(erroDaLeitura.message);
    const original = linhas?.[0];
    if (!original) return falha("Subtarefa não encontrada.");

    // A ETAPA VIRA GRUPO SEMPRE QUE AINDA CABE TER FILHA (0174): a de primeiro
    // nível e a sub-etapa. Só a do último nível recebe o ajuste ao lado.
    let viraGrupo = original.parent_id === null;
    if (!viraGrupo) {
      const { data: mae } = await supabase
        .from("subtasks")
        .select("parent_id")
        .eq("id", original.parent_id!)
        .limit(1);
      viraGrupo = mae?.[0]?.parent_id === null;
    }
    const grupoId = viraGrupo ? original.id : original.parent_id!;
    const aprovacaoDoAjuste = original.tipo_aprovacao ?? "cliente";

    // O nome sem o prefixo de um ajuste anterior: o ajuste do ajuste é a V3
    // da mesma peça.
    const base = original.titulo.replace(/^Ajuste V\d+ · [^—]+ — /, "");

    const { data: doGrupo, error: erroDoGrupo } = await supabase
      .from("subtasks")
      .select("titulo, ordem")
      .eq("parent_id", grupoId);
    if (erroDoGrupo) return falha(erroDoGrupo.message);

    const versoes = (doGrupo ?? [])
      .map((s) => s.titulo.match(/^Ajuste V(\d+) · /))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => Number(m[1]));
    const versao = Math.max(1, ...versoes) + 1;
    let ordem = Math.max(0, ...(doGrupo ?? []).map((s) => s.ordem ?? 0));

    // A ETAPA VIRA GRUPO: sai a exigência de aprovação ANTES da primeira
    // filha, que é a ordem que o gatilho `subtasks_agrupadora` aceita.
    if (viraGrupo && original.requer_aprovacao) {
      const { data, error } = await supabase
        .from("subtasks")
        .update({ requer_aprovacao: false, tipo_aprovacao: null })
        .eq("id", subtaskId)
        .select("id");
      if (error) return falha(error.message);
      if (!data || data.length === 0) {
        return falha("O banco recusou preparar a etapa para receber o ajuste.");
      }
    }

    const desfazer = async () => {
      if (viraGrupo && original.requer_aprovacao) {
        await supabase
          .from("subtasks")
          .update({
            requer_aprovacao: true,
            tipo_aprovacao: original.tipo_aprovacao,
          })
          .eq("id", subtaskId)
          .select("id");
      }
    };

    const criar = async (parte: "Conteúdo" | "Arte", responsavel: string) => {
      ordem += 1;
      const { data, error } = await supabase
        .from("subtasks")
        .insert({
          task_id: original.task_id,
          parent_id: grupoId,
          titulo: `Ajuste V${versao} · ${parte} — ${base}`,
          responsavel_id: responsavel,
          prioridade: original.prioridade,
          requer_aprovacao: true,
          tipo_aprovacao: aprovacaoDoAjuste,
          ordem,
        })
        .select("id");
      if (error) return { erro: error.message, id: null };
      if (!data || data.length === 0) {
        return { erro: "O banco recusou criar a etapa de ajuste.", id: null };
      }
      return { erro: null, id: data[0].id as string };
    };

    let conteudoCriado: string | null = null;
    if (querConteudo) {
      const r = await criar("Conteúdo", pedido.conteudoId!);
      if (r.erro) {
        await desfazer();
        return falha(r.erro);
      }
      conteudoCriado = r.id;
    }
    let arteCriada: string | null = null;
    if (querArte) {
      const r = await criar("Arte", pedido.arteId!);
      if (r.erro) {
        // Com o conteúdo já criado a etapa JÁ é grupo: não se desfaz.
        if (!conteudoCriado) await desfazer();
        return falha(r.erro);
      }
      arteCriada = r.id;
    }

    const avisos: string[] = [];

    // CONTEÚDO PRIMEIRO, ARTE DEPOIS: a arte espera o conteúdo.
    if (conteudoCriado && arteCriada) {
      const { error } = await supabase
        .from("subtask_dependencies")
        .insert({ subtask_id: arteCriada, depende_de_id: conteudoCriado });
      if (error) {
        avisos.push("a ordem entre conteúdo e arte não foi gravada");
      }
    }

    // A SUB-ETAPA QUE RECEBEU O PEDIDO SE ENCERRA: a versão dela já foi
    // julgada, e o que segue é a nova, ao lado. (Quando a etapa virou grupo
    // não há o que encerrar: o status dela passa a ser o das filhas.)
    if (!viraGrupo && original.status === "em_ajustes") {
      const reabrir = await supabase
        .from("subtasks")
        .update({
          status: "em_andamento",
          requer_aprovacao: false,
          tipo_aprovacao: null,
        })
        .eq("id", subtaskId)
        .select("id");
      const encerrar =
        reabrir.error || !reabrir.data?.length
          ? reabrir
          : await supabase
              .from("subtasks")
              .update({ status: "concluida" })
              .eq("id", subtaskId)
              .select("id");
      if (encerrar.error || !encerrar.data?.length) {
        avisos.push(
          "a versão anterior continua em ajustes — encerre-a à mão quando quiser",
        );
      }
    }

    revalidatePath("/painel/gestao-tasks", "layout");
    revalidatePath("/painel/minhas-tasks");
    return sucesso(
      `Ajuste V${versao} aberto dentro da etapa.` +
        (avisos.length > 0 ? ` Atenção: ${avisos.join("; ")}.` : ""),
    );
  });
}

export async function entregarPorFora(subtaskId: string): Promise<Resultado> {
  return executarAcao("entregarPorFora", async () => {
    const sessao = await exigirAtendimentoNaAcao();
    const supabase = await criarClienteServidor();

    const { data: linhas, error: erroDaLeitura } = await supabase
      .from("subtasks")
      .select("id, task_id, status, requer_aprovacao")
      .eq("id", subtaskId)
      .limit(1);
    if (erroDaLeitura) return falha(erroDaLeitura.message);
    const sub = linhas?.[0];
    if (!sub) return falha("Subtarefa não encontrada.");

    const { data: tasks, error: erroDaTask } = await supabase
      .from("tasks")
      .select("client_id")
      .eq("id", sub.task_id)
      .limit(1);
    if (erroDaTask) return falha(erroDaTask.message);
    const clienteId = tasks?.[0]?.client_id ?? null;

    if (clienteId) {
      const { data: comAcesso, error: erroDoAcesso } = await supabase
        .from("client_users")
        .select("user_id")
        .eq("client_id", clienteId)
        .limit(1);
      if (erroDoAcesso) return falha(erroDoAcesso.message);
      if (comAcesso && comAcesso.length > 0) {
        return falha(
          "Esta conta tem gente com acesso ao portal: envie ao cliente por lá, para a aprovação ficar registrada.",
        );
      }
    }

    // O aval interno pendente é dado por quem entrega: a etapa não pode
    // concluir com uma rodada aberta para trás.
    const { error: erroDasRodadas } = await supabase
      .from("approval_rounds")
      .update({
        status: "aprovada",
        decidido_por: sessao.usuarioId,
        decidido_em: new Date().toISOString(),
        comentario: "Entregue por fora do portal.",
      })
      .eq("content_type", "subtask")
      .eq("content_id", subtaskId)
      .eq("status", "pendente")
      .select("id");
    if (erroDasRodadas) return falha(erroDasRodadas.message);

    if (sub.requer_aprovacao) {
      const { data, error } = await supabase
        .from("subtasks")
        .update({ requer_aprovacao: false, tipo_aprovacao: null })
        .eq("id", subtaskId)
        .select("id");
      if (error) return falha(error.message);
      if (!data || data.length === 0) {
        return falha("O banco recusou liberar a etapa da aprovação do cliente.");
      }
    }

    // Até "concluída" pelo caminho que a máquina de estados aceita.
    const passos: ("em_andamento" | "concluida")[] =
      sub.status === "concluida"
        ? []
        : sub.status === "em_andamento" || sub.status === "enviada_aprovacao"
          ? ["concluida"]
          : ["em_andamento", "concluida"];
    for (const destino of passos) {
      const { data, error } = await supabase
        .from("subtasks")
        .update({ status: destino })
        .eq("id", subtaskId)
        .select("id");
      if (error) return falha(error.message);
      if (!data || data.length === 0) {
        return falha("O banco recusou concluir a etapa.");
      }
    }

    revalidatePath("/painel/gestao-tasks", "layout");
    revalidatePath("/painel/minhas-tasks");
    return sucesso(
      "Entrega registrada por fora do portal. A etapa foi concluída e pode ser reaberta para alterações.",
    );
  });
}
