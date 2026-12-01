"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirSessaoNaAcao } from "@/lib/acoes/guardas";
import {
  executarAcao,
  falha,
  sucesso,
  type Resultado,
} from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { criarClienteServidor } from "@/lib/supabase/server";

/**
 * AS PASTAS DO PORTAL (0193) — pedido do usuário: o cliente organiza as
 * demandas da conta em pastas. Quem decide quem pode é a policy (a conta é do
 * cliente, ou quem pede é da equipe); estas ações só escrevem em português e
 * conferem que uma linha voltou.
 */

const NOME = z
  .string()
  .trim()
  .min(1, "Dê um nome à pasta.")
  .max(80, "O nome da pasta pode ter até 80 caracteres.");

function revalidar() {
  revalidatePath("/portal", "layout");
}

function recusaDeNome(mensagem: string): string {
  return mensagem.includes("portal_pastas_nome_por_conta")
    ? "Já existe uma pasta com esse nome."
    : mensagem;
}

export async function criarPasta(
  clienteId: string,
  nome: string,
): Promise<Resultado<{ id: string }>> {
  return executarAcao("criarPasta", async () => {
    await exigirSessaoNaAcao();
    if (!z.string().uuid().safeParse(clienteId).success)
      return falha("Conta não encontrada.");
    const lido = NOME.safeParse(nome);
    if (!lido.success)
      return falha(
        recusaDeValidacao(
          "criarPasta",
          lido.error,
          nome,
          "Confira o nome da pasta.",
          { "": "nome da pasta" },
        ),
      );

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("portal_pastas")
      .insert({ client_id: clienteId, nome: lido.data })
      .select("id");
    if (error) return falha(recusaDeNome(error.message));
    if (!data || data.length === 0)
      return falha("Você não tem acesso a esta conta.");

    revalidar();
    return sucesso("Pasta criada.", { id: data[0].id });
  });
}

export async function renomearPasta(
  pastaId: string,
  nome: string,
): Promise<Resultado> {
  return executarAcao("renomearPasta", async () => {
    await exigirSessaoNaAcao();
    const lido = NOME.safeParse(nome);
    if (!lido.success)
      return falha(
        recusaDeValidacao(
          "renomearPasta",
          lido.error,
          nome,
          "Confira o nome da pasta.",
          { "": "nome da pasta" },
        ),
      );

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("portal_pastas")
      .update({ nome: lido.data })
      .eq("id", pastaId)
      .select("id");
    if (error) return falha(recusaDeNome(error.message));
    if (!data || data.length === 0) return falha("Pasta não encontrada.");

    revalidar();
    return sucesso("Pasta renomeada.");
  });
}

/** Apaga a pasta. As demandas de dentro voltam para "Sem pasta". */
export async function apagarPasta(pastaId: string): Promise<Resultado> {
  return executarAcao("apagarPasta", async () => {
    await exigirSessaoNaAcao();
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("portal_pastas")
      .delete()
      .eq("id", pastaId)
      .select("id");
    if (error) return falha(error.message);
    if (!data || data.length === 0) return falha("Pasta não encontrada.");

    revalidar();
    return sucesso("Pasta apagada. As demandas dela voltaram para Sem pasta.");
  });
}

/** Põe a demanda numa pasta, ou tira de qualquer pasta (`pastaId` nulo). */
export async function moverDemanda(
  demandaId: string,
  pastaId: string | null,
): Promise<Resultado> {
  return executarAcao("moverDemanda", async () => {
    await exigirSessaoNaAcao();
    const supabase = await criarClienteServidor();

    if (pastaId === null) {
      const { error } = await supabase
        .from("portal_pasta_demandas")
        .delete()
        .eq("task_id", demandaId)
        .select("task_id");
      if (error) return falha(error.message);
      revalidar();
      return sucesso("Demanda tirada da pasta.");
    }

    const { data, error } = await supabase
      .from("portal_pasta_demandas")
      .upsert(
        { task_id: demandaId, pasta_id: pastaId },
        { onConflict: "task_id" },
      )
      .select("task_id");
    if (error) return falha(error.message);
    if (!data || data.length === 0)
      return falha("Você não tem acesso a esta pasta.");

    revalidar();
    return sucesso("Demanda movida.");
  });
}
