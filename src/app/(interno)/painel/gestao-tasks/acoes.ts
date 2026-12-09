"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  exigirAtendimentoNaAcao,
  exigirEquipeNaAcao,
  exigirRotaNaAcao,
} from "@/lib/acoes/guardas";
import {
  executarAcao,
  falha,
  sucesso,
  type Resultado,
} from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { ROTULOS_DE_FUNCAO } from "@/lib/dominio/equipe";
import type { PecasPorEtapa } from "@/lib/dominio/workflows";
import { podeMoverTaskPara } from "@/lib/tasks/state-machine";
import { fluxoDoWorkflow, type FluxoAplicado } from "@/lib/dados/workflows";
import { pastaDaEntregaDaDemanda } from "@/lib/drive/pastas";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/supabase/database.types";

const RECUSA_DO_BANCO =
  "O banco recusou a operação. Normalmente é o RLS: mexer numa task é do " +
  "Atendimento ou da gestão.";

type EdicaoDeTask = Database["public"]["Tables"]["tasks"]["Update"];

const ROTA = "/painel/gestao-tasks";

const prioridade = z.enum(["baixa", "normal", "alta", "urgente"]);
const statusDeTask = z.enum([
  "nao_iniciada",
  "em_andamento",
  "aguardando_informacoes",
  "entregue",
  "em_aprovacao",
  "em_ajustes",
  "concluido",
]);

const ROTULOS_DA_TASK = {
  titulo: "título da demanda",
  client_id: "cliente",
  task_type_id: "workflow",
  vertente_id: "vertente",
  campanha_id: "campanha",
  campanha_pedida: "campanha",
  interna: "demanda interna",
  data_inicio: "data de início",
  data_fim: "data de encerramento",
  prioridade: "prioridade",
  link_entrega: "pasta de entrega",
  briefing_texto: "briefing",
  subtarefas: "subtarefa",
  referencias: "material",
  "subtarefas.titulo": "título da etapa",
  "subtarefas.prazo": "prazo da etapa",
  "referencias.url": "endereço do material",
};

const esquemaDeEdicao = z.object({
  titulo: z.string().optional(),
  client_id: z.string().uuid().optional(),
  // NULAVEL, e e o que permite tirar a vertente de uma demanda que ja tem
  // uma: a conta pode desativar a frente, e o campo volta a "Sem vertente".
  // Quem recusa a vertente de OUTRA conta e o trigger da 0118, nos dois
  // sentidos — nao esta aqui, porque um `uuid()` nao sabe de quem ele e.
  vertente_id: z.string().uuid().nullable().optional(),
  // Em qual item do contrato a demanda conta (0234).
  escopo_item_id: z.string().uuid().nullable().optional(),
  campanha_id: z.string().uuid().nullable().optional(),
  campanha_pedida: z.boolean().optional(),
  // DEMANDA INTERNA (0194): não vai ao cliente nem aparece no portal.
  interna: z.boolean().optional(),
  task_type_id: z.string().uuid().nullable().optional(),
  briefing_rico: z.unknown().optional(),
  briefing_texto: z.string().nullable().optional(),
  // `data_inicio` e `data_fim` saíram: o período é derivado das etapas desde
  // a 0028, e aceitá-los de volta recriaria a segunda verdade.
  prioridade: prioridade.optional(),
  status: statusDeTask.optional(),
  // Na edição dá para TROCAR, nunca para esvaziar: apagar o endereço deixa o
  // material sem paradeiro conhecido, e é uma perda que só aparece quando
  // alguém vai procurar. Quem recusa de verdade é o trigger da 0015.
  link_entrega: z
    .string()
    .trim()
    .min(
      1,
      "A pasta de entrega não se apaga — dá para trocar por outro endereço.",
    )
    .regex(/^https?:\/\/\S+$/, {
      message:
        "A pasta de entrega precisa ser um endereço começando com http:// ou https://.",
    })
    .optional(),
});

/**
 * Edição pontual — o arrastar do board, a edição inline da lista e o detalhe.
 * Recebe só os campos que mudaram.
 */
export async function atualizarTask(
  id: string,
  campos: unknown,
): Promise<Resultado> {
  return executarAcao("atualizarTask", async () => {
    const sessao = await exigirEquipeNaAcao();

    const validacao = esquemaDeEdicao.safeParse(campos);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "atualizarTask",
          validacao.error,
          campos,
          "Confira os dados da task.",
          ROTULOS_DA_TASK,
        ),
      );
    }

    const entrada = validacao.data;
    const mudancas: EdicaoDeTask = {};

    if (entrada.titulo !== undefined) mudancas.titulo = entrada.titulo.trim();
    if (entrada.client_id !== undefined) mudancas.client_id = entrada.client_id;
    if (entrada.vertente_id !== undefined)
      mudancas.vertente_id = entrada.vertente_id;
    if (entrada.escopo_item_id !== undefined)
      mudancas.escopo_item_id = entrada.escopo_item_id;
    // A DEMANDA ENTRA NUMA CAMPANHA (0166) — ou sai dela, com `null`.
    if (entrada.campanha_id !== undefined)
      mudancas.campanha_id = entrada.campanha_id;
    // "ISTO É UMA CAMPANHA" (0153): a tela grava SÓ o booleano; quem cria a
    // campanha é o gatilho `tasks_vira_campanha`, na marca ou na publicação.
    if (entrada.campanha_pedida !== undefined)
      mudancas.campanha_pedida = entrada.campanha_pedida;
    if (entrada.interna !== undefined) mudancas.interna = entrada.interna;
    if (entrada.task_type_id !== undefined)
      mudancas.task_type_id = entrada.task_type_id;
    // O conteúdo do editor chega como unknown (é JSON arbitrário do TipTap);
    // o banco guarda em jsonb, então a conversão é declarada aqui, num lugar só.
    if (entrada.briefing_rico !== undefined)
      mudancas.briefing_rico = (entrada.briefing_rico ?? null) as Json | null;
    if (entrada.briefing_texto !== undefined)
      mudancas.briefing_texto = entrada.briefing_texto;
    // O PERÍODO NÃO ENTRA MAIS AQUI. Desde a 0028 ele é derivado das etapas
    // e escrito por trigger; aceitar as duas datas de volta recriaria a
    // segunda verdade que a migration acabou de eliminar — a que a pessoa
    // digitou no topo contra a que as etapas dizem.
    if (entrada.prioridade !== undefined)
      mudancas.prioridade = entrada.prioridade;
    if (entrada.link_entrega !== undefined)
      mudancas.link_entrega = entrada.link_entrega;

    const supabase = await criarClienteServidor();

    if (mudancas.client_id) {
      const { data: atual } = await supabase
        .from("tasks")
        .select("link_entrega, client_id")
        .eq("id", id)
        .maybeSingle();

      if (entrada.link_entrega === undefined && !atual?.link_entrega?.trim()) {
        const { data: padrao } = await supabase
          .from("client_flow_defaults")
          .select("pasta_entrega_url")
          .eq("client_id", mudancas.client_id)
          .maybeSingle();

        if (padrao?.pasta_entrega_url)
          mudancas.link_entrega = padrao.pasta_entrega_url;
      }

      if (
        entrada.vertente_id === undefined &&
        atual?.client_id &&
        atual.client_id !== mudancas.client_id
      ) {
        mudancas.vertente_id = null;
      }
      // O item do contrato é da conta antiga: trocar de conta o solta.
      if (
        entrada.escopo_item_id === undefined &&
        atual?.client_id &&
        atual.client_id !== mudancas.client_id
      ) {
        mudancas.escopo_item_id = null;
      }
    }

    // Escolher o status é sempre escolher À MÃO (migration 0025): os sete são
    // marcáveis, e `status_manual` é o que faz a escolha durar. Sem ele, o
    // recálculo desfaria tudo na próxima mexida numa etapa.
    if (entrada.status !== undefined) {
      const atual = await lerContextoDaTask(supabase, id, sessao.profile.role);
      if (!atual) return falha("Task não encontrada.");

      const veredito = podeMoverTaskPara(atual, entrada.status);
      if (!veredito.ok) return falha(veredito.motivo);

      mudancas.status = entrada.status;
      mudancas.status_manual = true;
    }

    if (Object.keys(mudancas).length === 0) return sucesso("Nada a alterar.");

    // `.select()` no fim porque um update barrado pelo RLS volta sem erro e
    // sem linha: sem conferir, a tela diria "Salvo." sem nada ter mudado.
    const { data, error } = await supabase
      .from("tasks")
      .update(mudancas)
      .eq("id", id)
      .select("id, status")
      .maybeSingle();

    if (error) {
      return falha(
        `Não foi possível salvar: ${error.message}${error.hint ? ` ${error.hint}` : ""}`,
      );
    }
    if (!data) return falha(RECUSA_DO_BANCO);

    if (entrada.status !== undefined) {
      await supabase.from("task_history").insert({
        task_id: id,
        acao: "status_da_task",
        para_valor: data.status,
        autor_id: sessao.usuarioId,
      });
    }

    revalidatePath(ROTA);
    revalidatePath(`${ROTA}/${id}`);

    if (entrada.status !== undefined) {
      return sucesso(
        "Status marcado à mão — o Full Hub deixa de calculá-lo pelas etapas.",
      );
    }
    return sucesso("Salvo.");
  });
}

type ClienteSupabase = Awaited<ReturnType<typeof criarClienteServidor>>;

async function lerContextoDaTask(
  supabase: ClienteSupabase,
  id: string,
  role: string,
): Promise<{
  status: Database["public"]["Enums"]["task_status"];
  souGestorOuAtendimento: boolean;
} | null> {
  const { data: task } = await supabase
    .from("tasks")
    .select("status")
    .eq("id", id)
    .maybeSingle();
  if (!task) return null;

  // A pessoa do Atendimento pode não ser gestora, e mesmo assim manda na task:
  // é o que `is_atendimento()` diz no banco. Aqui vale a pergunta ao banco.
  const { data: ehDoAtendimento } = await supabase.rpc("is_atendimento");

  return {
    status: task.status,
    souGestorOuAtendimento:
      ehDoAtendimento === true || role === "desenvolvedor" || role === "socio",
  };
}

export async function voltarACalcularStatus(id: string): Promise<Resultado> {
  return executarAcao("voltarACalcularStatus", async () => {
    const sessao = await exigirRotaNaAcao(ROTA);
    const supabase = await criarClienteServidor();

    const atual = await lerContextoDaTask(supabase, id, sessao.profile.role);
    if (!atual) return falha("Task não encontrada.");
    if (!atual.souGestorOuAtendimento) {
      return falha("Mudar o status da Task é da gestão ou do Atendimento.");
    }

    const { data, error } = await supabase
      .from("tasks")
      .update({ status_manual: false })
      .eq("id", id)
      .select("id");

    if (error) return falha(`Não foi possível salvar: ${error.message}`);
    if (!data || data.length === 0) {
      return falha(
        "O banco recusou a mudança — confira se você ainda alcança esta demanda.",
      );
    }

    revalidatePath(ROTA);
    return sucesso("O status voltou a ser calculado pelas etapas.");
  });
}

/** Ações em massa da visão Lista. */
export async function atualizarTasksEmMassa(
  ids: string[],
  campos: unknown,
): Promise<Resultado> {
  return executarAcao("atualizarTasksEmMassa", async () => {
    await exigirRotaNaAcao(ROTA);
    if (ids.length === 0) return falha("Nenhuma task selecionada.");

    const validacao = esquemaDeEdicao.safeParse(campos);
    if (!validacao.success) return falha("Dados inválidos.");

    const entrada = validacao.data;
    const mudancas: EdicaoDeTask = {};
    if (entrada.prioridade !== undefined)
      mudancas.prioridade = entrada.prioridade;
    if (entrada.status !== undefined) {
      mudancas.status = entrada.status;
      mudancas.status_manual = true;
    }

    if (Object.keys(mudancas).length === 0)
      return falha("Escolha o que alterar.");

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("tasks")
      .update(mudancas)
      .in("id", ids)
      .select("id");

    if (error) return falha(`Não foi possível salvar: ${error.message}`);
    if (!data || data.length === 0) return falha(RECUSA_DO_BANCO);
    if (data.length < ids.length) {
      return falha(
        `Só ${data.length} de ${ids.length} task(s) foram alteradas — nas outras seu perfil não permite editar.`,
      );
    }

    revalidatePath(ROTA);
    return sucesso(`${ids.length} task(s) atualizada(s).`);
  });
}

export async function excluirTask(id: string): Promise<Resultado> {
  return executarAcao("excluirTask", async () => {
    await exigirRotaNaAcao(ROTA);
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("tasks")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) return falha(`Não foi possível excluir: ${error.message}`);
    if (!data) return falha(RECUSA_DO_BANCO);
    revalidatePath(ROTA);
    return sucesso("Task excluída.");
  });
}

function mensagemDoFluxo(aplicado: FluxoAplicado): string {
  const quantas = aplicado.etapas.length;
  const base = `${quantas} etapa${quantas === 1 ? "" : "s"} do fluxo ${quantas === 1 ? "entrou" : "entraram"}.`;

  if (aplicado.semDono.length === 0) return base;

  const nomes = aplicado.semDono
    .map((funcao) => ROTULOS_DE_FUNCAO[funcao])
    .join(", ");
  return `${base} Esta conta não tem ninguém em ${nomes}: estas etapas nasceram sem responsável.`;
}

export async function criarRascunho(): Promise<Resultado<string>> {
  return executarAcao("criarRascunho", async () => {
    // A TELA É DE TODOS (0225), MAS ABRIR TASK É DO ATENDIMENTO E DA GESTÃO.
    const sessao = await exigirAtendimentoNaAcao("Abrir task");
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("tasks")
      .insert({
        titulo: "",
        client_id: null,
        criado_por: sessao.usuarioId,
        // O explícito que faz dela um rascunho. O default do banco é
        // publicada: esquecer aqui criaria uma demanda visível, não uma
        // demanda invisível — que é o erro seguro dos dois.
        publicada_em: null,
      })
      .select("id")
      .single();

    if (error || !data) {
      return falha(
        `Não foi possível abrir a demanda: ${error?.message ?? "o banco recusou a criação."}`,
      );
    }

    revalidatePath(ROTA);
    return sucesso("Rascunho aberto.", data.id);
  });
}

export async function publicarTask(id: string): Promise<Resultado> {
  return executarAcao("publicarTask", async () => {
    const sessao = await exigirRotaNaAcao(ROTA);
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("tasks")
      .update({ publicada_em: new Date().toISOString() })
      .eq("id", id)
      .is("publicada_em", null)
      .select("id, titulo");

    if (error) {
      return falha(`${error.message}${error.hint ? ` ${error.hint}` : ""}`);
    }
    if (!data || data.length === 0) {
      return falha("Este rascunho não existe mais, ou já foi criado.");
    }

    const { data: etapas } = await supabase
      .from("subtasks")
      .select("responsavel_id")
      .eq("task_id", id);

    const aAvisar = [
      ...new Set(
        (etapas ?? [])
          .map((e) => e.responsavel_id)
          .filter(
            (quem): quem is string =>
              Boolean(quem) && quem !== sessao.usuarioId,
          ),
      ),
    ];

    // Uma chamada por pessoa, e não por etapa: quem tem três etapas na mesma
    // demanda recebe um aviso, não três.
    for (const quem of aAvisar) {
      await supabase.rpc("notificar", {
        p_user_id: quem,
        p_tipo: "task",
        p_titulo: "Você tem etapa numa demanda nova",
        p_corpo: data[0].titulo,
        p_link: `/painel/gestao-tasks/${id}`,
      });
    }

    revalidatePath(ROTA);
    revalidatePath(`${ROTA}/${id}`);
    return sucesso(
      aAvisar.length === 0
        ? "Demanda criada."
        : `Demanda criada, e ${aAvisar.length} pessoa${aAvisar.length === 1 ? " foi avisada" : "s foram avisadas"}.`,
    );
  });
}

export async function descartarRascunho(id: string): Promise<Resultado> {
  return executarAcao("descartarRascunho", async () => {
    await exigirRotaNaAcao(ROTA);
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("tasks")
      .delete()
      .eq("id", id)
      .is("publicada_em", null)
      .select("id");

    if (error) return falha(`Não foi possível descartar: ${error.message}`);
    if (!data || data.length === 0) {
      return falha("Este rascunho não existe mais, ou já virou uma demanda.");
    }

    revalidatePath(ROTA);
    return sucesso("Rascunho descartado.");
  });
}

export async function aplicarWorkflowNaTask(
  taskId: string,
  tipoId: string | null,
  pecas?: PecasPorEtapa,
): Promise<Resultado> {
  return executarAcao("aplicarWorkflowNaTask", async () => {
    await exigirRotaNaAcao(ROTA);
    const supabase = await criarClienteServidor();

    if (tipoId === null) {
      const { error } = await supabase
        .from("tasks")
        .update({ task_type_id: null, workflow_snapshot: null })
        .eq("id", taskId);
      if (error) return falha(`Não foi possível salvar: ${error.message}`);
      revalidatePath(`${ROTA}/${taskId}`);
      return sucesso(
        "Workflow removido. As etapas que estavam lá continuam onde estão.",
      );
    }

    const { data: task } = await supabase
      .from("tasks")
      .select("data_inicio, client_id")
      .eq("id", taskId)
      .maybeSingle();
    if (!task) return falha("Task não encontrada.");

    // O CLIENTE VAI JUNTO, e é o que liga os padrões da conta (0064): sem ele a
    // resolução não acontece e a etapa que dependia da função nasce órfã.
    const aplicado = await fluxoDoWorkflow(
      tipoId,
      task.data_inicio,
      task.client_id,
      pecas,
    );

    const { error: erroDaTask } = await supabase
      .from("tasks")
      .update({
        task_type_id: tipoId,
        workflow_snapshot: (aplicado?.snapshot ?? null) as Json,
      })
      .eq("id", taskId);
    if (erroDaTask)
      return falha(`Não foi possível salvar: ${erroDaTask.message}`);

    if (!aplicado || aplicado.etapas.length === 0) {
      revalidatePath(`${ROTA}/${taskId}`);
      return sucesso("Este workflow não tem etapas — monte-as à mão.");
    }

    // Fora as antigas. A pergunta já foi feita na tela; aqui só se executa.
    await supabase.from("subtasks").delete().eq("task_id", taskId);

    const linha = (etapa: (typeof aplicado.etapas)[number], ordem: number) => ({
      task_id: taskId,
      titulo: etapa.titulo,
      prazo: etapa.prazo,
      responsavel_id: etapa.responsavel_id,
      prioridade: etapa.prioridade,
      requer_aprovacao: etapa.requer_aprovacao,
      tipo_aprovacao: etapa.requer_aprovacao
        ? (etapa.tipo_aprovacao ?? "interna")
        : null,
      ordem,
    });

    const posicoes = aplicado.etapas.map((etapa, indice) => ({
      etapa,
      posicao: indice + 1,
    }));
    const topo = posicoes.filter(({ etapa }) => etapa.parent_de === null);
    const filhas = posicoes.filter(({ etapa }) => etapa.parent_de !== null);

    const { data: deTopo, error: erroDasEtapas } = await supabase
      .from("subtasks")
      .insert(topo.map(({ etapa }, indice) => linha(etapa, indice + 1)))
      .select("id");

    if (erroDasEtapas) {
      return falha(`As etapas não entraram: ${erroDasEtapas.message}`);
    }

    // O `insert` do PostgREST devolve na ORDEM em que as linhas foram
    // mandadas, e é isso que liga cada posição ao uuid que acabou de nascer.
    const idPorPosicao = new Map<number, string>();
    topo.forEach(({ posicao }, indice) => {
      const id = deTopo?.[indice]?.id;
      if (id) idPorPosicao.set(posicao, id);
    });

    if (filhas.length > 0) {
      // A ORDEM DA SUB-ETAPA É DENTRO DA MÃE, de 1 em diante: `subtasks.ordem`
      // não é único por demanda (só indexado), e a lista de cada mãe é
      // desenhada por ela mesma.
      const ordemNaMae = new Map<number, number>();
      const linhasDasFilhas = filhas.flatMap(({ etapa }) => {
        const pai = idPorPosicao.get(etapa.parent_de as number);
        // SEM PAI A FILHA NÃO VIRA ÓRFÃ DE TOPO: ela entra sem `parent_id`
        // seria uma etapa que o modelo diz ser parte de outra aparecendo solta
        // no board. Isso só acontece se o pai não tiver nascido, e aí o que
        // falta é visível — a etapa não aparece, em vez de aparecer errada.
        if (!pai) return [];
        const proxima = (ordemNaMae.get(etapa.parent_de as number) ?? 0) + 1;
        ordemNaMae.set(etapa.parent_de as number, proxima);
        return [{ ...linha(etapa, proxima), parent_id: pai }];
      });

      if (linhasDasFilhas.length > 0) {
        const { error: erroDasFilhas } = await supabase
          .from("subtasks")
          .insert(linhasDasFilhas)
          .select("id");

        if (erroDasFilhas) {
          return falha(`As sub-etapas não entraram: ${erroDasFilhas.message}`);
        }
      }
    }

    const vinculos = topo.flatMap(({ etapa, posicao }) => {
      if (etapa.depende_de === null) return [];
      const subtask_id = idPorPosicao.get(posicao);
      const depende_de_id = idPorPosicao.get(etapa.depende_de);
      if (!subtask_id || !depende_de_id || subtask_id === depende_de_id)
        return [];
      return [{ subtask_id, depende_de_id }];
    });

    if (vinculos.length > 0) {
      // ELA NÃO DERRUBA AS ETAPAS, e a assimetria é a da 0052: as subtarefas
      // já estão gravadas, e recusar aqui apagaria o trabalho inteiro por
      // causa de um ciclo que o modelo declarou. O trigger da 0007 recusa o
      // ciclo; o que a pessoa vê é o aviso, com as etapas de pé.
      const { error: erroDosVinculos } = await supabase
        .from("subtask_dependencies")
        .insert(vinculos)
        .select("subtask_id");

      if (erroDosVinculos) {
        revalidatePath(`${ROTA}/${taskId}`);
        return sucesso(
          `${mensagemDoFluxo(aplicado)} As dependências não entraram (${erroDosVinculos.message}) — marque-as à mão.`,
        );
      }
    }

    revalidatePath(`${ROTA}/${taskId}`);
    return sucesso(`${mensagemDoFluxo(aplicado)} Dá para editar tudo.`);
  });
}

export async function criarPastaDeEntrega(
  id: string,
): Promise<Resultado<string>> {
  return executarAcao("criarPastaDeEntrega", async () => {
    await exigirRotaNaAcao(ROTA);

    const supabase = await criarClienteServidor();
    const { data: task, error } = await supabase
      .from("tasks")
      .select("titulo, client_id, link_entrega")
      .eq("id", id)
      .maybeSingle();

    if (error) return falha(error.message);
    if (!task) return falha("Task não encontrada.");
    if (!task.client_id) {
      return falha(
        "Escolha o cliente antes — a pasta nasce dentro da pasta dele.",
      );
    }
    if (!task.titulo.trim()) {
      return falha("Dê um título à demanda antes: é ele que nomeia a pasta.");
    }

    const { url, clienteNasceuAgora } = await pastaDaEntregaDaDemanda(
      task.client_id,
      task.titulo,
    );

    // A ESCRITA VEM DEPOIS DA CRIAÇÃO, e é o que fecha o ciclo: sem ela a
    // pasta existiria no Drive e o campo continuaria vazio, que é o pior dos
    // dois estados — o trabalho feito e nenhum sinal dele.
    const { data: gravado, error: erroGravar } = await supabase
      .from("tasks")
      .update({ link_entrega: url })
      .eq("id", id)
      .select("id");

    if (erroGravar) return falha(erroGravar.message);
    if (!gravado || gravado.length === 0) {
      return falha(
        `A pasta foi criada (${url}), mas não deu para gravá-la nesta demanda. ` +
          "Cole o endereço no campo.",
      );
    }

    revalidatePath(`${ROTA}/${id}`);
    return sucesso(
      clienteNasceuAgora
        ? "Pasta criada. O cliente também ganhou a dele, no Drive da agência."
        : "Pasta criada dentro da pasta do cliente.",
      url,
    );
  });
}
