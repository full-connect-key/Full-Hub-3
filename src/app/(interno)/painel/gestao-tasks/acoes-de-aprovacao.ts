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

/**
 * O fluxo de aprovação.
 *
 * Quem executa produz e envia. Quem valida internamente é a gestão. Quem envia
 * ao cliente é a gestão. Quem aprova ou pede ajustes lá fora é o cliente.
 *
 * NOTA DE DECISÃO — o papel do Sócio
 *   A regra-mestra diz que aprovar e enviar ao cliente é do Desenvolvedor. O
 *   Sócio também aprova aqui (`exigirGestorNaAcao`, que é desenvolvedor ou
 *   sócio), porque ele tem acesso total ao painel e travá-lo fora da fila
 *   deixaria a agência parada quando o desenvolvedor está fora.
 *   Para restringir só ao desenvolvedor, troque `exigirGestorNaAcao` por uma
 *   checagem de `role === "desenvolvedor"` aqui e `is_gestor()` por
 *   `auth_role() = 'desenvolvedor'` em `pode_aprovar_subtarefa()`, na 0029.
 *
 * NOTA DE DECISÃO — a gestão aprova o próprio trabalho (migration 0029)
 *   Este arquivo recusava, em TypeScript, quem fosse o `responsavel_id` da
 *   etapa. Saiu por decisão do usuário, junto com o trigger
 *   `bloquear_autoaprovacao`; o cabeçalho da 0029 diz o que se ganha e o que
 *   se perde. **Aprovar e enviar são duas decisões, e só a primeira mudou:**
 *   `enviarParaOCliente` mais abaixo continua recusando quem produziu, como o
 *   `validar_nova_rodada` da 0007.
 *
 * Toda regra abaixo existe também no banco, em trigger. Não é redundância
 * inútil: aqui a recusa vira uma frase que a pessoa entende; lá ela vale
 * mesmo para um pedido montado à mão contra a API do Supabase.
 */

const ROTA = "/painel/gestao-tasks";
/**
 * A ROTA DA REVALIDAÇÃO NÃO LEVA A ABA, e a diferença não é cosmética:
 * `revalidatePath` casa por CAMINHO, e uma string com `?aba=` não bate com
 * rota nenhuma — a chamada passa sem erro e não revalida nada. Quem mexesse
 * num workflow veria a tela antiga até recarregar à mão, e não haveria o que
 * investigar: nenhum log, nenhuma recusa.
 *
 * As quatro abas são a MESMA rota, então revalidar o caminho revalida as
 * quatro de uma vez, que é exatamente o certo — mudar um workflow muda a
 * contagem de etapas que a aba de Demandas mostra.
 */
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

/**
 * A etapa de uma rodada — ou null, quando a rodada é de outro tipo.
 *
 * O `null` não é um detalhe: depois da 0030 uma rodada pode ser de post ou de
 * entregável, e o resto desta ação lê `subtasks`. Seguir com o id de um post
 * procuraria em `subtasks` um id que não está lá, e a ação devolveria
 * "Subtarefa não encontrada" — uma mensagem verdadeira sobre a pergunta
 * errada. Quem chama recusa com `aindaNaoTratado`, que diz o que está
 * acontecendo.
 */
function etapaDaRodada(rodada: {
  content_type: string;
  content_id: string;
}): string | null {
  return rodada.content_type === "subtask" ? rodada.content_id : null;
}

/**
 * As rodadas de um conteúdo, da mais nova para a mais antiga.
 *
 * É o único lugar do motor que nomeia as colunas da 0030. Todas as cinco
 * ações passam por aqui, e é isso que faz post e entregável (Sprints 12 e 13)
 * entrarem sem um segundo fluxo ao lado deste.
 */
async function rodadasDo(supabase: ClienteSupabase, conteudo: Conteudo) {
  const { data } = await supabase
    .from("approval_rounds")
    .select("id, numero_rodada, escopo, status")
    .eq("content_type", conteudo.tipo)
    .eq("content_id", conteudo.id)
    .order("numero_rodada", { ascending: false });
  return data ?? [];
}

/**
 * O responsável manda a entrega para validação.
 *
 * A rodada é SEMPRE interna primeiro, mesmo quando o tipo é cliente: "tipo
 * cliente" diz para onde a aprovação vai no fim, não que ela pule a gestão.
 */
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

    // O CARIMBO É DO GATILHO, e este `update` SAIU na 0134.
    //
    // Ele dizia "as entregas soltas passam a pertencer a esta rodada", e isso
    // continua acontecendo — só que quem faz é `carimbar_entregas_da_rodada()`
    // desde a 0121, um gatilho `security definer` no `insert` de
    // `approval_rounds`. **E esta linha não fazia nada desde então:**
    // `subtask_entregas` não tinha policy de UPDATE nenhuma, então ela
    // alcançava ZERO linhas — sem erro, porque um `update` sem `.select()`
    // volta calado quando o RLS barra.
    //
    // **Ela não podia ficar, e a 0134 é a razão:** aquela migration dá à
    // tabela a primeira policy de UPDATE dela (para a observação), e um
    // `update` morto que a policy ressuscita é o interruptor que a 0088
    // deixou para trás — ele voltaria a escrever, pelo caminho que a 0121
    // tirou dele de propósito.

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

    revalidar(ctx.subtarefa.task_id);
    return sucesso(mensagem);
  });
}

/** A gestão pede ajustes. Sem motivo escrito, a ação é recusada. */
export async function solicitarAjustesInterna(
  roundId: string,
  comentario: string,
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

/**
 * A gestão envia ao cliente.
 *
 * Nunca automático: aprovar internamente diz que o material está bom, enviar
 * diz que é agora. As duas decisões são de pessoas diferentes em momentos
 * diferentes, e juntá-las já mandou peça errada para cliente em muita agência.
 *
 * **E DESDE A 0128 ELE LEVA QUEM RECEBE** — desde a 0129, uma pessoa ou
 * várias. Elas são do lado do CLIENTE, separadas do responsável de PRODUÇÃO,
 * que é `subtasks.responsavel_id` e diz quem faz. Quem recusa o envio sem
 * ninguém é `validar_nova_rodada`, no banco; o esquema aqui existe para a frase
 * ser portuguesa antes de a ida ao Postgres acontecer, que é a decisão da
 * máquina de estados ao lado dos gatilhos da 0007.
 *
 * **A PRIMEIRA DA LISTA VAI NA COLUNA e as outras vêm depois**, por
 * `gravarOsOutrosAprovadores` — a razão de serem duas escritas, e de a segunda
 * avisar em vez de recusar, está escrita lá.
 */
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

    // O MESMO DISPARO DO POST, e de propósito a mesma mensagem: para quem
    // recebe, um post e uma etapa de demanda são a mesma coisa — material
    // esperando a decisão dele. Duas mensagens diferentes para o mesmo fato
    // seriam duas vozes da agência na caixa de entrada do cliente.
    //
    // `task_id` está em mãos e `client_id` não: `lerSubtarefa` lê a etapa, e
    // a empresa é da demanda. Uma consulta a mais aqui é mais barata que
    // engordar um `select` que outras quatro ações usam sem precisar dele.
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

/**
 * A decisão da gestão sobre a rodada interna de um POST.
 *
 * ---------------------------------------------------------------------------
 * **O QUE ELA NÃO FAZ É O QUE MAIS IMPORTA: ela não mexe em `posts.status`.**
 *
 * A tentação, no pedido de ajustes, é marcar o post como `ajustes` — parece o
 * espelho do `em_ajustes` que a etapa recebe. Seria errado por um caminho que
 * ninguém veria no código desta função: `posts_corrente_do_cliente` (0045)
 * dispara nesse status e faz duas coisas que aqui são mentira — cria uma etapa
 * **"Ajustes"** na corrente e manda uma notificação dizendo *"o cliente pediu
 * ajustes"*. O cliente não pediu nada; ele nem viu o post ainda.
 *
 * O aval interno é um passo ANTES do cliente. A rodada recusada já devolve o
 * post para produção sozinha: `avalInterno` volta a ser falso, e
 * `maoDoPost()` responde "produção" de novo — a mão volta para quem fez, que
 * é exatamente o que se quer dizer.
 * ---------------------------------------------------------------------------
 *
 * **Quem produziu precisa SABER, e por isso o aviso é explícito.** A etapa de
 * demanda tem `task_comentarios` e o histórico da task; o post não tem nada
 * equivalente do lado interno — o comentário fica na rodada, e a rodada não
 * aparece na tela dele. Sem o sino, um pedido de ajustes escrito na sexta
 * espera a pessoa abrir o Social por acaso.
 *
 * `notificar()` nunca avisa quem causou o aviso, então a gestão que decide o
 * próprio post não recebe nada — e está certo.
 */
async function decidirRodadaDePost(
  supabase: ClienteSupabase,
  usuarioId: string,
  rodada: { id: string; content_id: string; numero_rodada: number },
  decisao: "aprovada" | "ajustes_solicitados",
  comentario?: string,
): Promise<Resultado> {
  const { data: post } = await supabase
    .from("posts")
    .select("id, tema, responsavel_id")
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
    // O RESULTADO NÃO É DESCARTADO, e descartá-lo era o bug irmão do que a
    // 0079 consertou: `rpc` devolve `{ error }`, e com o retorno jogado fora
    // uma recusa de `notificar()` não aparecia em lugar nenhum — nem na tela,
    // nem no log. "As notificações não funcionam" é exatamente o sintoma, e
    // não haveria o que investigar. O aviso não derruba a decisão (ela já foi
    // gravada, e é ela que importa), mas o log diz que ele não saiu.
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

  revalidatePath("/painel/social-media");
  revalidatePath("/painel/gestao-tasks");
  anunciar("post");

  return sucesso(
    decisao === "aprovada"
      ? 'Aval interno dado. Agora dá para usar "Enviar ao cliente".'
      : "Ajustes pedidos. O post voltou para quem produziu.",
  );
}

/**
 * A decisão interna de uma PEÇA DE CAMPANHA.
 *
 * ---------------------------------------------------------------------------
 * **Função própria, e não um `if` dentro da do post**, pela razão que separou
 * as três leituras da fila: tabelas diferentes, nomes diferentes para a mesma
 * coisa, telas diferentes para voltar.
 *
 * **ELA GRAVA A DECISÃO, E MAIS NADA — o resto é do trigger da 0079.** E essa
 * divisão nasceu de um bug meu: a primeira versão desta função não mexia em
 * `deliverables.status`, copiando a regra do post, e eu copiei a regra sem
 * conferir se o motivo dela valia aqui. Lá ele vale — marcar `ajustes` num
 * post dispara `posts_corrente_do_cliente` (0045), que cria uma etapa
 * "Ajustes" e manda um aviso dizendo que o cliente pediu, o que é mentira.
 * Em `deliverables` não existe trigger nenhum falando do cliente, então o que
 * sobrou foi uma decisão sem consequência: a rodada virava
 * `ajustes_solicitados`, a peça ficava onde estava, a etapa ficava onde
 * estava, e quem produziu não via diferença nenhuma — e, pior, o botão
 * "Pedir aval interno" aparecia habilitado e o banco recusava o clique.
 * Era o relato do usuário, palavra por palavra: *"ela não está voltando"*.
 *
 * Hoje a devolução inteira — status da peça, status da etapa, o pedido como
 * comentário na demanda e o sino de quem produziu — mora em
 * `approval_rounds_devolve_o_entregavel`, na mesma transação da decisão. O
 * cabeçalho da 0079 diz por que `em_producao` e nunca `ajustes`.
 * ---------------------------------------------------------------------------
 */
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

  // O AVISO E A DEVOLUÇÃO SÃO DO BANCO, pelo trigger
  // `approval_rounds_devolve_o_entregavel` (0079) — e não desta função, que
  // é o que eles eram e o que não funcionava. Ele faz, na mesma transação da
  // decisão: a peça volta para `em_producao`, a etapa da 0051 volta para
  // `em_andamento` (e é isso que a põe no "Minhas Tasks" de quem a produziu),
  // o pedido de ajuste vira comentário na demanda, e o sino toca.
  //
  // No trigger pela razão da 0045: esta action já foi reescrita e vai ser de
  // novo, e cada reescrita é uma chance de o trecho ficar para trás. De
  // quebra, ele pega todo caminho que decida a rodada — inclusive um PATCH
  // montado à mão contra o PostgREST.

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
      ? 'Aval interno dado. Agora dá para usar "Enviar ao cliente".'
      : "Ajustes pedidos. O material voltou para quem o produziu, com o seu recado.",
  );
}

/**
 * A ETAPA CONCLUÍDA VAI AO ATENDIMENTO, QUE ENVIA AO CLIENTE.
 *
 * Um clique faz as três coisas que antes eram três telas: liga a aprovação do
 * cliente na etapa, reabre-a e abre a rodada interna. Cada passo é uma escrita
 * conferida — se o banco recusar um, a pessoa lê qual.
 */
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

/**
 * O AJUSTE VOLTA PARA O FLUXO COMO UMA V2 — decisão do usuário:
 *
 *   "vai para quem precisa refazer, a pessoa seleciona, se o erro é de
 *   conteúdo, de arte, ou de conteúdo e arte, e assim ele volta para o fluxo,
 *   como uma V2 — de ambas as etapas. Se for conteúdo e arte, o conteúdo vem
 *   primeiro, e depois a arte; se forem individuais, a pessoa corrige, e
 *   libera para validação do atendimento, que faz a entrega"
 *
 * **O AJUSTE NASCE DENTRO DA ETAPA** ("nasce como filha então"). A etapa que
 * recebeu o pedido vira o GRUPO das versões dela: perde a exigência de
 * aprovação — o banco recusa agrupadora que exige aprovação (0022), porque
 * quem exige é quem entrega — e o status dela passa a ser calculado pelas
 * etapas de ajuste. As rodadas, os arquivos e as marcas da V1 continuam nela.
 *
 * **QUANDO A ETAPA JÁ É UMA SUB-ETAPA**, o ajuste entra no MESMO grupo, ao
 * lado dela, e ela é encerrada. São três níveis no produto inteiro (o banco
 * recusa o quarto e as telas não o desenham), e é assim que a V3 de um ajuste
 * fica junto da V2: dentro da etapa original.
 */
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

/**
 * A ENTREGA POR FORA DO PORTAL — pedido do usuário:
 *
 *   "quando não tenha ninguém cadastrado, apareça a opção de entregar
 *   externamente, e permita concluir, e adicionar alterações normalmente"
 *
 * A conta sem ninguém no portal não tem para quem enviar: o banco recusa a
 * rodada do cliente (0128), e a etapa que a exige nunca concluía — nem a
 * demanda chegava a "Entregue". Aqui a etapa deixa de exigir a aprovação do
 * cliente, o aval interno que estiver pendente é dado por quem entrega, e a
 * etapa conclui. Depois ela se reabre e se altera como qualquer outra.
 *
 * SÓ VALE PARA A CONTA SEM PORTAL: havendo alguém cadastrado, o caminho é o
 * envio, e a recusa diz isso.
 */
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
