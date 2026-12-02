"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirGestorNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { FUNCOES } from "@/lib/dominio/equipe";
import { diasOrdenados, TETO_DE_PECAS } from "@/lib/dominio/workflows";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTA = "/painel/gestao-tasks";

const esquemaDeEtapa = z.object({
  nome: z.string().min(1, "A etapa precisa de um nome."),
  ordem: z.number().int().positive(),
  funcao_padrao: z.enum(FUNCOES).nullable().optional(),
  responsavel_padrao_id: z.string().uuid().nullable().optional(),
  prioridade: z.enum(["baixa", "normal", "alta", "urgente"]).default("normal"),
  prazo_offset_dias: z.number().int().nullable().optional(),
  requer_aprovacao: z.boolean().default(false),
  tipo_aprovacao: z.enum(["interna", "cliente"]).nullable().optional(),
  depende_de_ordem: z.number().int().positive().nullable().optional(),
  /** A POSIÇÃO da etapa de cima, ou null no topo (migration 0108). */
  parent_ordem: z.number().int().positive().nullable().optional(),
  quantidade: z.number().int().min(1).max(TETO_DE_PECAS).default(1),
  dias_da_semana: z.array(z.number().int().min(0).max(6)).default([]),
});

const esquemaDeTipo = z.object({
  nome: z.string().min(2, "Dê um nome ao workflow."),
  descricao: z.string().nullable().optional(),
  client_id: z.string().uuid().nullable().optional(),
  ativo: z.boolean().default(true),
  etapas: z.array(esquemaDeEtapa).default([]),
});

type Etapa = z.infer<typeof esquemaDeEtapa>;

async function regravarEtapas(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  templateId: string,
  etapas: Etapa[],
): Promise<string | null> {
  await supabase.from("workflow_steps").delete().eq("template_id", templateId);
  if (etapas.length === 0) return null;

  const { error } = await supabase.from("workflow_steps").insert(
    etapas.map((etapa) => ({
      template_id: templateId,
      nome: etapa.nome.trim(),
      ordem: etapa.ordem,
      funcao_padrao: etapa.funcao_padrao ?? null,
      responsavel_padrao_id: etapa.responsavel_padrao_id ?? null,
      prioridade: etapa.prioridade,
      prazo_offset_dias: etapa.prazo_offset_dias ?? null,
      requer_aprovacao: etapa.requer_aprovacao,
      tipo_aprovacao: etapa.requer_aprovacao ? (etapa.tipo_aprovacao ?? "interna") : null,
      depende_de_ordem: etapa.depende_de_ordem ?? null,
      parent_ordem: etapa.parent_ordem ?? null,
      quantidade: etapa.quantidade,
      // OS DIAS SÃO ORDENADOS E SEM REPETIÇÃO antes de gravar, e não é zelo:
      // `dias_da_semana_validos()` recusa o repetido, e a ordem é o que faz o
      // rótulo da tela ("Seg, Ter, Qui e Sex") não depender de em que ordem
      // alguém clicou nos chips.
      dias_da_semana: diasOrdenados(etapa.dias_da_semana),
    })),
  );
  return error ? error.message : null;
}

export async function salvarWorkflow(
  id: string | null,
  dados: unknown,
): Promise<Resultado<string>> {
  return executarAcao("salvarWorkflow", async () => {
    const sessao = await exigirGestorNaAcao();

    const validacao = esquemaDeTipo.safeParse(dados);
    if (!validacao.success) {
      return falha(recusaDeValidacao("salvarWorkflow", validacao.error, dados, "Confira os dados do workflow."));
    }
    const entrada = validacao.data;

    const comFilha = new Set(
      entrada.etapas
        .map((e) => e.parent_ordem)
        .filter((o): o is number => typeof o === "number"),
    );

    const esperadas = new Map<number, string>();
    for (const etapa of entrada.etapas) {
      if (etapa.depende_de_ordem) esperadas.set(etapa.depende_de_ordem, etapa.nome);
    }

    for (const etapa of entrada.etapas) {
      if (etapa.requer_aprovacao && !etapa.tipo_aprovacao) {
        return falha(`Diga de que tipo é a aprovação de "${etapa.nome}": interna ou do cliente.`);
      }

      if (etapa.quantidade > 1) {
        if (etapa.parent_ordem) {
          return falha(
            `A sub-etapa "${etapa.nome}" não pode entregar mais de uma peça: a quantidade é da etapa de topo, e as peças nascem como as sub-etapas dela.`,
          );
        }
        if (comFilha.has(etapa.ordem)) {
          return falha(
            `"${etapa.nome}" já tem sub-etapas, então ela não pode também entregar várias peças — as peças nascem como as sub-etapas dela. Escolha uma das duas.`,
          );
        }
        if (etapa.depende_de_ordem) {
          return falha(
            `"${etapa.nome}" entrega várias peças e por isso não pode esperar outra etapa. A espera é de cada peça.`,
          );
        }
        const quemEspera = esperadas.get(etapa.ordem);
        if (quemEspera) {
          return falha(
            `"${quemEspera}" não pode esperar "${etapa.nome}": ela entrega várias peças, e o produto não tem como dizer "espere todas".`,
          );
        }
      }

      if (etapa.dias_da_semana.length > 0) {
        if (etapa.parent_ordem) {
          return falha(
            `A sub-etapa "${etapa.nome}" não pode ter dias da semana: os disparos nascem como as sub-etapas da etapa de topo.`,
          );
        }
        if (etapa.quantidade < 2) {
          return falha(
            `"${etapa.nome}" tem dias da semana marcados e entrega uma peça só. Diga quantas peças ela entrega, ou desmarque os dias e use o prazo da etapa.`,
          );
        }
      }

      if (!comFilha.has(etapa.ordem)) continue;

      // A 0022 UM NÍVEL ACIMA: quem entrega é a folha, e quem espera é a
      // folha. `subtasks_agrupadora` recusa a filha de uma etapa que pede aval
      // ou que depende de outra — sem estas duas, o workflow seria gravado e a
      // recusa apareceria no dia em que alguém o aplicasse.
      if (etapa.requer_aprovacao) {
        return falha(
          `"${etapa.nome}" tem sub-etapas e por isso não pode exigir aprovação. Marque a aprovação nas sub-etapas, que são quem entrega.`,
        );
      }
      if (etapa.depende_de_ordem) {
        return falha(
          `"${etapa.nome}" tem sub-etapas e por isso não pode esperar outra etapa. Marque a dependência nas sub-etapas, que são quem espera.`,
        );
      }
    }

    const supabase = await criarClienteServidor();
    const nome = entrada.nome.trim();
    const clientId = entrada.client_id ?? null;

    if (id) {
      const { data: tipo, error } = await supabase
        .from("task_types")
        .update({
          nome,
          descricao: entrada.descricao ?? null,
          client_id: clientId,
          ativo: entrada.ativo,
        })
        .eq("id", id)
        .select("id, workflow_template_id")
        .maybeSingle();

      if (error) return falha(`Não foi possível salvar: ${error.message}`);
      if (!tipo) return falha("O banco recusou. Editar workflow é da gestão.");

      // Um tipo antigo pode não ter fluxo ainda. Nesse caso ele ganha um agora,
      // em vez de as etapas se perderem em silêncio.
      let templateId = tipo.workflow_template_id;
      if (!templateId) {
        const { data: novo, error: erroDoFluxo } = await supabase
          .from("workflow_templates")
          .insert({ nome, client_id: clientId, criado_por: sessao.usuarioId })
          .select("id")
          .single();
        if (erroDoFluxo || !novo) {
          return falha(`Não foi possível criar o fluxo: ${erroDoFluxo?.message ?? "erro"}`);
        }
        templateId = novo.id;
        await supabase
          .from("task_types")
          .update({ workflow_template_id: templateId })
          .eq("id", id);
      } else {
        // O fluxo acompanha o nome e o alcance do tipo: eles são a mesma coisa
        // para quem usa, e um nome divergente só confundiria quem for ler o
        // banco depois.
        await supabase
          .from("workflow_templates")
          .update({ nome, client_id: clientId, ativo: entrada.ativo })
          .eq("id", templateId);
      }

      const erroDasEtapas = await regravarEtapas(supabase, templateId, entrada.etapas);
      if (erroDasEtapas) return falha(`As etapas falharam: ${erroDasEtapas}`);

      revalidatePath(ROTA);
      return sucesso("Tipo salvo. As Tasks já criadas não mudam.", id);
    }

    const { data: fluxo, error: erroDoFluxo } = await supabase
      .from("workflow_templates")
      .insert({
        nome,
        descricao: entrada.descricao ?? null,
        client_id: clientId,
        ativo: entrada.ativo,
        criado_por: sessao.usuarioId,
      })
      .select("id")
      .single();

    if (erroDoFluxo || !fluxo) {
      return falha(`Não foi possível criar: ${erroDoFluxo?.message ?? "erro"}`);
    }

    const erroDasEtapas = await regravarEtapas(supabase, fluxo.id, entrada.etapas);
    if (erroDasEtapas) {
      await supabase.from("workflow_templates").delete().eq("id", fluxo.id);
      return falha(`As etapas falharam, então o tipo não foi criado: ${erroDasEtapas}`);
    }

    const { data: tipo, error } = await supabase
      .from("task_types")
      .insert({
        nome,
        descricao: entrada.descricao ?? null,
        client_id: clientId,
        workflow_template_id: fluxo.id,
        ativo: entrada.ativo,
      })
      .select("id")
      .single();

    if (error || !tipo) {
      await supabase.from("workflow_templates").delete().eq("id", fluxo.id);
      return falha(`Não foi possível criar: ${error?.message ?? "erro"}`);
    }

    revalidatePath(ROTA);
    return sucesso(
      `Tipo "${nome}" criado com ${entrada.etapas.length} etapa(s). Já dá para escolher ao abrir uma task.`,
      tipo.id,
    );
  });
}

/**
 * Duplicar — o caminho para dar a um cliente uma variação do fluxo global sem
 * refazer tudo.
 */
export async function duplicarWorkflow(
  id: string,
  paraCliente: string | null,
): Promise<Resultado<string>> {
  return executarAcao("duplicarWorkflow", async () => {
    const sessao = await exigirGestorNaAcao();
    const supabase = await criarClienteServidor();

    const { data: original } = await supabase
      .from("task_types")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (!original) return falha("Workflow não encontrado.");

    const { data: etapas } = original.workflow_template_id
      ? await supabase
          .from("workflow_steps")
          .select("*")
          .eq("template_id", original.workflow_template_id)
          .order("ordem")
      : { data: null };

    const nome = `${original.nome} (cópia)`;

    const { data: fluxo, error: erroDoFluxo } = await supabase
      .from("workflow_templates")
      .insert({
        nome,
        descricao: original.descricao,
        client_id: paraCliente,
        criado_por: sessao.usuarioId,
      })
      .select("id")
      .single();

    if (erroDoFluxo || !fluxo) {
      return falha(`Não foi possível duplicar: ${erroDoFluxo?.message ?? "erro"}`);
    }

    if (etapas && etapas.length > 0) {
      await supabase.from("workflow_steps").insert(
        etapas.map((etapa) => ({
          template_id: fluxo.id,
          nome: etapa.nome,
          ordem: etapa.ordem,
          funcao_padrao: etapa.funcao_padrao,
          responsavel_padrao_id: etapa.responsavel_padrao_id,
          prioridade: etapa.prioridade,
          prazo_offset_dias: etapa.prazo_offset_dias,
          requer_aprovacao: etapa.requer_aprovacao,
          tipo_aprovacao: etapa.tipo_aprovacao,
          depende_de_ordem: etapa.depende_de_ordem,
          parent_ordem: etapa.parent_ordem,
          quantidade: etapa.quantidade,
          dias_da_semana: etapa.dias_da_semana,
        })),
      );
    }

    const { data: copia, error } = await supabase
      .from("task_types")
      .insert({
        nome,
        descricao: original.descricao,
        client_id: paraCliente,
        workflow_template_id: fluxo.id,
      })
      .select("id")
      .single();

    if (error || !copia) {
      await supabase.from("workflow_templates").delete().eq("id", fluxo.id);
      return falha(`Não foi possível duplicar: ${error?.message ?? "erro"}`);
    }

    revalidatePath(ROTA);
    return sucesso("Tipo duplicado.", copia.id);
  });
}

/**
 * Arquivar em vez de apagar: Tasks antigas apontam para o tipo, e o nome
 * precisa continuar legível no histórico delas.
 */
export async function arquivarWorkflow(id: string, ativo: boolean): Promise<Resultado> {
  return executarAcao("arquivarWorkflow", async () => {
    await exigirGestorNaAcao();
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("task_types")
      .update({ ativo })
      .eq("id", id)
      .select("id, workflow_template_id")
      .maybeSingle();

    if (error) return falha(error.message);
    if (!data) return falha("O banco recusou. Arquivar workflow é da gestão.");

    if (data.workflow_template_id) {
      await supabase
        .from("workflow_templates")
        .update({ ativo })
        .eq("id", data.workflow_template_id);
    }

    revalidatePath(ROTA);
    return sucesso(ativo ? "Tipo reativado." : "Tipo arquivado.");
  });
}

export async function excluirWorkflow(id: string): Promise<Resultado> {
  return executarAcao("excluirWorkflow", async () => {
    await exigirGestorNaAcao();
    const supabase = await criarClienteServidor();

    // O id do template ANTES de apagar o tipo: depois do delete não há de
    // onde lê-lo, e o template ficaria órfão na tabela para sempre.
    const { data: tipo } = await supabase
      .from("task_types")
      .select("id, nome, workflow_template_id")
      .eq("id", id)
      .maybeSingle();

    if (!tipo) return falha("Este workflow não existe mais.");

    const { data, error } = await supabase
      .from("task_types")
      .delete()
      .eq("id", id)
      .select("id");

    if (error) return falha(error.message);

    // `.select()` porque uma exclusão barrada pelo RLS volta sem erro e sem
    // linha: sem isto a tela diria "apagado" para um workflow que continua lá.
    if (!data || data.length === 0) {
      return falha("O banco recusou. Apagar workflow é da gestão.");
    }

    if (tipo.workflow_template_id) {
      await supabase
        .from("workflow_templates")
        .delete()
        .eq("id", tipo.workflow_template_id);
    }

    revalidatePath(ROTA);
    return sucesso(`Workflow "${tipo.nome}" apagado.`);
  });
}

export async function salvarTaskComoTipo(
  taskId: string,
  nome: string,
  paraCliente: string | null,
): Promise<Resultado<string>> {
  return executarAcao("salvarTaskComoTipo", async () => {
    const sessao = await exigirGestorNaAcao();
    if (nome.trim().length < 2) return falha("Dê um nome ao workflow.");

    const supabase = await criarClienteServidor();

    const { data: task } = await supabase
      .from("tasks")
      .select("id, data_inicio")
      .eq("id", taskId)
      .maybeSingle();
    if (!task) return falha("Task não encontrada.");

    const { data: subtarefas } = await supabase
      .from("subtasks")
      .select(
        "id, titulo, ordem, prazo, responsavel_id, prioridade, requer_aprovacao, tipo_aprovacao",
      )
      .eq("task_id", taskId)
      .order("ordem");

    if (!subtarefas || subtarefas.length === 0) {
      return falha("Esta task não tem subtarefas para virar modelo.");
    }

    const { data: dependencias } = await supabase
      .from("subtask_dependencies")
      .select("subtask_id, depende_de_id")
      .in(
        "subtask_id",
        subtarefas.map((s) => s.id),
      );

    const { data: fluxo, error: erroDoFluxo } = await supabase
      .from("workflow_templates")
      .insert({
        nome: nome.trim(),
        descricao: "Criado a partir de uma task existente.",
        client_id: paraCliente,
        criado_por: sessao.usuarioId,
      })
      .select("id")
      .single();

    if (erroDoFluxo || !fluxo) {
      return falha(`Não foi possível criar: ${erroDoFluxo?.message ?? "erro"}`);
    }

    const ordemPorId = new Map(subtarefas.map((s, indice) => [s.id, indice + 1]));

    const { error: erroDasEtapas } = await supabase.from("workflow_steps").insert(
      subtarefas.map((sub, indice) => {
        const dependencia = (dependencias ?? []).find((d) => d.subtask_id === sub.id);
        return {
          template_id: fluxo.id,
          nome: sub.titulo,
          ordem: indice + 1,
          responsavel_padrao_id: sub.responsavel_id,
          prioridade: sub.prioridade,
          prazo_offset_dias: sub.prazo ? diasEntre(task.data_inicio, sub.prazo) : null,
          requer_aprovacao: sub.requer_aprovacao,
          tipo_aprovacao: sub.tipo_aprovacao,
          depende_de_ordem: dependencia
            ? (ordemPorId.get(dependencia.depende_de_id) ?? null)
            : null,
        };
      }),
    );

    if (erroDasEtapas) {
      await supabase.from("workflow_templates").delete().eq("id", fluxo.id);
      return falha(`As etapas falharam, então o tipo não foi criado: ${erroDasEtapas.message}`);
    }

    const { data: tipo, error } = await supabase
      .from("task_types")
      .insert({
        nome: nome.trim(),
        descricao: "Criado a partir de uma task existente.",
        client_id: paraCliente,
        workflow_template_id: fluxo.id,
      })
      .select("id")
      .single();

    if (error || !tipo) {
      await supabase.from("workflow_templates").delete().eq("id", fluxo.id);
      return falha(`Não foi possível criar: ${error?.message ?? "erro"}`);
    }

    revalidatePath(ROTA);
    return sucesso(
      `Tipo "${nome.trim()}" criado com ${subtarefas.length} etapa(s).`,
      tipo.id,
    );
  });
}

function diasEntre(inicio: string, fim: string): number {
  const [a1, m1, d1] = inicio.split("-").map(Number);
  const [a2, m2, d2] = fim.split("-").map(Number);
  const umDia = 24 * 60 * 60 * 1000;
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / umDia);
}
