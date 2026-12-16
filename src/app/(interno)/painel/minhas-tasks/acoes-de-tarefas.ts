"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirAtendimentoNaAcao, exigirEquipeNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTA = "/painel/minhas-tasks";

const esquema = z.object({
  titulo: z.string().trim().min(3, "Diga em poucas palavras o que foi feito.").max(200),
  descricao: z.string().trim().max(4000).optional(),
  clienteId: z.string().uuid().nullable().optional(),
  feitoEm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha o dia em que foi feito."),
  minutos: z.number().int().min(1).max(6000).nullable().optional(),
});

/**
 * TAREFAS (0252): a pessoa registra o que fez sem task oficial; o Atendimento
 * decide depois se aquilo vira task ou fica só como registro.
 */
export async function registrarTarefa(dados: unknown): Promise<Resultado> {
  return executarAcao("registrarTarefa", async () => {
    const sessao = await exigirEquipeNaAcao();

    const lido = esquema.safeParse(dados);
    if (!lido.success) {
      return falha(
        recusaDeValidacao("registrarTarefa", lido.error, dados, "Confira o registro.", {
          titulo: "o que foi feito",
          descricao: "a descrição",
          clienteId: "o cliente",
          feitoEm: "o dia",
          minutos: "o tempo",
        }),
      );
    }

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("tarefas_registradas")
      .insert({
        autor_id: sessao.usuarioId,
        titulo: lido.data.titulo,
        descricao: lido.data.descricao || null,
        client_id: lido.data.clienteId ?? null,
        feito_em: lido.data.feitoEm,
        minutos: lido.data.minutos ?? null,
      })
      .select("id");

    if (error) return falha(`Não foi possível registrar: ${error.message}`);
    if (!data || data.length === 0) {
      return falha("O banco recusou. Registrar tarefa é da equipe interna.");
    }

    revalidatePath(ROTA);
    return sucesso("Tarefa registrada. O Atendimento vai avaliar.");
  });
}

/** O Atendimento decide: fica só como registro. */
export async function manterComoRegistro(
  id: string,
  nota: string,
): Promise<Resultado> {
  return executarAcao("manterComoRegistro", async () => {
    await exigirAtendimentoNaAcao("Avaliar tarefa registrada");

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("tarefas_registradas")
      .update({ situacao: "so_registro", nota: nota.trim() || null })
      .eq("id", id)
      .eq("situacao", "esperando")
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha("Esta tarefa já foi avaliada, ou o seu acesso não a alcança.");
    }

    revalidatePath(ROTA);
    return sucesso("Ficou como registro.");
  });
}

/**
 * O Atendimento decide: vira task. Abre um RASCUNHO de demanda com o título e
 * a conta do registro, para completar e publicar na Gestão de Tasks.
 */
export async function transformarEmTask(id: string): Promise<Resultado<string>> {
  return executarAcao("transformarEmTask", async () => {
    const sessao = await exigirAtendimentoNaAcao("Avaliar tarefa registrada");
    const supabase = await criarClienteServidor();

    const { data: tarefas } = await supabase
      .from("tarefas_registradas")
      .select("id, titulo, client_id, situacao")
      .eq("id", id)
      .limit(1);
    const tarefa = tarefas?.[0];
    if (!tarefa) return falha("Tarefa não encontrada.");
    if (tarefa.situacao !== "esperando") {
      return falha("Esta tarefa já foi avaliada.");
    }

    const { data: novas, error: erroDaTask } = await supabase
      .from("tasks")
      .insert({
        titulo: tarefa.titulo,
        client_id: tarefa.client_id,
        criado_por: sessao.usuarioId,
        // Rascunho: quem avalia completa e publica (mesma regra de `criarRascunho`).
        publicada_em: null,
      })
      .select("id");

    if (erroDaTask || !novas || novas.length === 0) {
      return falha(
        `Não foi possível abrir a demanda: ${erroDaTask?.message ?? "o banco recusou a criação."}`,
      );
    }

    const { data, error } = await supabase
      .from("tarefas_registradas")
      .update({ situacao: "virou_task", task_id: novas[0].id })
      .eq("id", id)
      .eq("situacao", "esperando")
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha(
        "O rascunho foi aberto, mas o registro não foi marcado: confira na Gestão de Tasks.",
      );
    }

    revalidatePath(ROTA);
    revalidatePath("/painel/gestao-tasks");
    return sucesso("Rascunho de task aberto com este registro.", novas[0].id);
  });
}
