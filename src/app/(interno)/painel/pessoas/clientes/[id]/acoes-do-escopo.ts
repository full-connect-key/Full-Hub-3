"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirGestorNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { escopoDaConta } from "@/lib/dados/escopo";
import { PASSO_DA_ORDEM, type LinhaDoEscopo } from "@/lib/dominio/escopo";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTA = "/painel/pessoas";

const esquemaDoItem = z.object({
  descricao: z
    .string()
    .trim()
    .min(2, "O item precisa de um nome.")
    .max(80, "Um nome acima de oitenta caracteres não cabe na linha do portal."),
  quantidade: z.coerce
    .number()
    .int("A quantidade é um número inteiro.")
    .min(1, "Um item com quantidade zero não dá direito a nada.")
    .max(100000, "Confira a quantidade: esse número parece um zero a mais."),
  unidade: z
    .string()
    .trim()
    .max(20, "A unidade é uma palavra curta — \"horas\", \"GB\".")
    .optional()
    .transform((v) => (v?.trim() ? v.trim() : null)),
});

/** A vertente do item (0234): vazio no formulário quer dizer "da conta toda". */
const vertenteDoItem = z
  .union([z.string().uuid(), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v ? v : null));

const esquemaDeCriacao = esquemaDoItem.extend({
  vertente_id: vertenteDoItem,
  client_id: z.string().uuid(),
});

export async function criarItemDoEscopo(dados: unknown): Promise<Resultado> {
  return executarAcao("criarItemDoEscopo", async () => {
    await exigirGestorNaAcao();

    const validacao = esquemaDeCriacao.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao("criarItemDoEscopo", validacao.error, dados, "Confira o item.", ROTULOS),
      );

    const supabase = await criarClienteServidor();
    const { data: ultimo } = await supabase
      .from("client_scope_items")
      .select("ordem")
      .eq("client_id", validacao.data.client_id)
      .order("ordem", { ascending: false })
      .limit(1);

    const { error } = await supabase.from("client_scope_items").insert({
      client_id: validacao.data.client_id,
      descricao: validacao.data.descricao,
      quantidade: validacao.data.quantidade,
      unidade: validacao.data.unidade,
      vertente_id: validacao.data.vertente_id,
      ordem: (ultimo?.[0]?.ordem ?? 0) + PASSO_DA_ORDEM,
    });

    // O ÍNDICE ÚNICO FALA EM INGLÊS, e a pessoa não tem o que fazer com
    // "duplicate key value violates unique constraint".
    if (error?.code === "23505") {
      return falha(`O contrato desta conta já tem um item chamado "${validacao.data.descricao}".`);
    }
    if (error) return falha(`Não foi possível criar o item: ${error.message}`);

    revalidatePath(ROTA);
    return sucesso("Item do contrato criado.");
  });
}

const esquemaDeEdicao = esquemaDoItem.extend({
  vertente_id: vertenteDoItem,
  id: z.string().uuid(),
});

export async function editarItemDoEscopo(dados: unknown): Promise<Resultado> {
  return executarAcao("editarItemDoEscopo", async () => {
    await exigirGestorNaAcao();

    const validacao = esquemaDeEdicao.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao("editarItemDoEscopo", validacao.error, dados, "Confira o item.", ROTULOS),
      );

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("client_scope_items")
      .update({
        descricao: validacao.data.descricao,
        quantidade: validacao.data.quantidade,
        unidade: validacao.data.unidade,
        vertente_id: validacao.data.vertente_id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", validacao.data.id)
      .select("id");

    if (error?.code === "23505") {
      return falha(`O contrato desta conta já tem um item chamado "${validacao.data.descricao}".`);
    }
    if (error) return falha(`Não foi possível salvar: ${error.message}`);
    if (!data || data.length === 0) {
      return falha("Só sócio e desenvolvedor mexem no escopo do contrato.");
    }

    revalidatePath(ROTA);
    return sucesso("Item salvo.");
  });
}

const esquemaDeAtivacao = z.object({
  id: z.string().uuid(),
  ativo: z.boolean(),
});

export async function alternarItemDoEscopo(dados: unknown): Promise<Resultado> {
  return executarAcao("alternarItemDoEscopo", async () => {
    await exigirGestorNaAcao();

    const validacao = esquemaDeAtivacao.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao("alternarItemDoEscopo", validacao.error, dados, "Confira os dados.", ROTULOS),
      );

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("client_scope_items")
      .update({ ativo: validacao.data.ativo, updated_at: new Date().toISOString() })
      .eq("id", validacao.data.id)
      .select("id");

    if (error) return falha(`Não foi possível salvar: ${error.message}`);
    if (!data || data.length === 0) {
      return falha("Só sócio e desenvolvedor mexem no escopo do contrato.");
    }

    revalidatePath(ROTA);
    return sucesso(validacao.data.ativo ? "Item reativado." : "Item desativado.");
  });
}

const esquemaDoConsumo = z.object({
  item_id: z.string().uuid(),
  /** `YYYY-MM-01`. O gatilho da 0149 carimba o dia 1 de qualquer forma. */
  competencia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "A competência é um mês."),
  usado: z.coerce
    .number()
    .int("O usado é um número inteiro.")
    .min(0, "O usado não é negativo.")
    .max(1000000, "Confira o número: ele parece um zero a mais."),
  observacao: z
    .string()
    .trim()
    .max(280, "A observação é uma frase — o cliente a lê na linha do item.")
    .optional()
    .transform((v) => (v?.trim() ? v.trim() : null)),
});

export async function lancarConsumoDoEscopo(dados: unknown): Promise<Resultado> {
  return executarAcao("lancarConsumoDoEscopo", async () => {
    await exigirGestorNaAcao();

    const validacao = esquemaDoConsumo.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao("lancarConsumoDoEscopo", validacao.error, dados, "Confira o número.", ROTULOS),
      );

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("client_scope_usage")
      .upsert(
        {
          item_id: validacao.data.item_id,
          competencia: validacao.data.competencia,
          usado: validacao.data.usado,
          observacao: validacao.data.observacao,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "item_id,competencia" },
      )
      .select("id");

    if (error) return falha(`Não foi possível salvar: ${error.message}`);
    if (!data || data.length === 0) {
      return falha("Só sócio e desenvolvedor lançam o consumo do contrato.");
    }

    revalidatePath(ROTA);
    return sucesso("Consumo salvo.");
  });
}

export async function buscarEscopoDoMes(
  clienteId: string,
  competencia: string,
): Promise<Resultado<LinhaDoEscopo[]>> {
  return executarAcao("buscarEscopoDoMes", async () => {
    await exigirGestorNaAcao();

    const validacao = z
      .object({
        clienteId: z.string().uuid(),
        competencia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "A competência é um mês."),
      })
      .safeParse({ clienteId, competencia });

    if (!validacao.success)
      return falha(
        recusaDeValidacao(
          "buscarEscopoDoMes",
          validacao.error,
          { clienteId, competencia },
          "Confira o mês.",
          ROTULOS,
        ),
      );

    const linhas = await escopoDaConta(validacao.data.clienteId, validacao.data.competencia);
    return sucesso("", linhas);
  });
}

/** O rótulo de cada campo, para a recusa de validação falar português. */
const ROTULOS: Record<string, string> = {
  client_id: "conta",
  id: "item do contrato",
  item_id: "item do contrato",
  descricao: "nome do item",
  quantidade: "quantidade contratada",
  unidade: "unidade",
  ativo: "situação",
  competencia: "mês",
  clienteId: "conta",
  usado: "quantidade usada",
  observacao: "observação",
};
