"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirAtendimentoNaAcao } from "@/lib/acoes/guardas";
import { falha, executarAcao, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { FUNCOES } from "@/lib/dominio/equipe";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTA = "/painel/pessoas";

const esquemaDosPadroes = z.object({
  client_id: z.string().uuid(),
  aprovador_interno_id: z.string().uuid().nullable().optional(),
  pasta_entrega_url: z
    .union([
      z
        .string()
        .regex(/^https?:\/\//i, "A pasta de entrega precisa começar com http:// ou https://."),
      z.literal(""),
    ])
    .optional()
    .nullable(),
  prazo_aprovacao_cliente_dias: z
    .number()
    .int()
    .min(1, "O prazo de aprovação é de pelo menos um dia.")
    .max(365, "Um prazo acima de um ano deixaria a conta fora de qualquer alerta."),
  social_flow_id: z.string().uuid().nullable().optional(),
});

const ROTULOS_DOS_PADROES: Record<string, string> = {
  client_id: "cliente",
  aprovador_interno_id: "aprovador interno",
  pasta_entrega_url: "pasta de entrega",
  prazo_aprovacao_cliente_dias: "prazo de aprovação do cliente",
  social_flow_id: "fluxo de social desta conta",
};

export async function salvarPadroesDaConta(dados: unknown): Promise<Resultado> {
  return executarAcao("salvarPadroesDaConta", async () => {
    await exigirAtendimentoNaAcao("Configurar os padrões de uma conta");

    const lido = esquemaDosPadroes.safeParse(dados);
    if (!lido.success) {
      return falha(
        recusaDeValidacao(
          "salvarPadroesDaConta",
          lido.error,
          dados,
          "Confira os padrões desta conta.",
          ROTULOS_DOS_PADROES,
        ),
      );
    }

    const entrada = lido.data;
    const supabase = await criarClienteServidor();

    // `.select()` no fim porque a policy pode barrar: sem ele um update
    // recusado volta sem erro e sem linha, e a tela diz "salvo" à toa.
    const { data, error } = await supabase
      .from("client_flow_defaults")
      .upsert(
        {
          client_id: entrada.client_id,
          aprovador_interno_id: entrada.aprovador_interno_id ?? null,
          pasta_entrega_url: entrada.pasta_entrega_url?.trim() || null,
          prazo_aprovacao_cliente_dias: entrada.prazo_aprovacao_cliente_dias,
          social_flow_id: entrada.social_flow_id ?? null,
        },
        { onConflict: "client_id" },
      )
      .select("id");

    if (error) return falha(`Não foi possível salvar: ${error.message}`);
    if (!data || data.length === 0) {
      return falha("Seu perfil não permite configurar os padrões desta conta.");
    }

    revalidatePath(`${ROTA}/clientes/${entrada.client_id}`);
    return sucesso("Padrões da conta salvos.");
  });
}

const esquemaDaFuncao = z.object({
  client_id: z.string().uuid(),
  funcao: z.enum(FUNCOES),
  /** Nulo tira a função da conta. */
  user_id: z.string().uuid().nullable(),
});

export async function definirFuncaoDaConta(dados: unknown): Promise<Resultado> {
  return executarAcao("definirFuncaoDaConta", async () => {
    await exigirAtendimentoNaAcao("Definir a equipe de uma conta");

    const lido = esquemaDaFuncao.safeParse(dados);
    if (!lido.success) {
      return falha(
        recusaDeValidacao("definirFuncaoDaConta", lido.error, dados, "Confira a função e a pessoa.", {
          client_id: "cliente",
          funcao: "função",
          user_id: "pessoa",
        }),
      );
    }

    const { client_id, funcao, user_id } = lido.data;
    const supabase = await criarClienteServidor();

    if (user_id === null) {
      const { data, error } = await supabase
        .from("client_function_defaults")
        .delete()
        .eq("client_id", client_id)
        .eq("funcao", funcao)
        .select("id");

      if (error) return falha(`Não foi possível tirar: ${error.message}`);
      revalidatePath(`${ROTA}/clientes/${client_id}`);
      return sucesso(
        data && data.length > 0
          ? `${funcao} saiu dos padrões desta conta.`
          : `Esta conta já não tinha ninguém em ${funcao}.`,
      );
    }

    const { data, error } = await supabase
      .from("client_function_defaults")
      .upsert({ client_id, funcao, user_id }, { onConflict: "client_id,funcao" })
      .select("id");

    if (error) return falha(`Não foi possível salvar: ${error.message}`);
    if (!data || data.length === 0) {
      return falha("Seu perfil não permite definir a equipe desta conta.");
    }

    revalidatePath(`${ROTA}/clientes/${client_id}`);
    return sucesso(`${funcao} definido para esta conta.`);
  });
}

export async function duplicarFluxoParaAConta(
  tipoId: string,
  clienteId: string,
): Promise<Resultado<string>> {
  const { duplicarWorkflow } = await import("../../../gestao-tasks/workflows/acoes");
  const resultado = await duplicarWorkflow(tipoId, clienteId);

  if (resultado.ok) revalidatePath(`${ROTA}/clientes/${clienteId}`);
  return resultado;
}
