"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirGestorNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { PASSO_DA_ORDEM } from "@/lib/dominio/vertentes";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTA = "/painel/pessoas";

const esquemaDeCriacao = z.object({
  client_id: z.string().uuid(),
  nome: z
    .string()
    .trim()
    .min(2, "A vertente precisa de um nome.")
    .max(60, "Um nome acima de sessenta caracteres não cabe no seletor da task."),
});

export async function criarVertente(dados: unknown): Promise<Resultado> {
  return executarAcao("criarVertente", async () => {
    await exigirGestorNaAcao();

    const validacao = esquemaDeCriacao.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao("criarVertente", validacao.error, dados, "Confira o nome da vertente.", ROTULOS),
      );

    const supabase = await criarClienteServidor();
    const { data: ultima } = await supabase
      .from("client_vertentes")
      .select("ordem")
      .eq("client_id", validacao.data.client_id)
      .order("ordem", { ascending: false })
      .limit(1);

    const { error } = await supabase.from("client_vertentes").insert({
      client_id: validacao.data.client_id,
      nome: validacao.data.nome,
      ordem: (ultima?.[0]?.ordem ?? 0) + PASSO_DA_ORDEM,
    });

    // O ÍNDICE ÚNICO FALA EM INGLÊS, e a pessoa não tem o que fazer com
    // "duplicate key value violates unique constraint". A frase diz o que
    // aconteceu e o que fazer.
    if (error?.code === "23505") {
      return falha(`Esta conta já tem uma vertente chamada "${validacao.data.nome}".`);
    }
    if (error) return falha(`Não foi possível criar a vertente: ${error.message}`);

    revalidatePath(ROTA);
    return sucesso("Vertente criada.");
  });
}

const esquemaDeRenomear = z.object({
  id: z.string().uuid(),
  nome: z
    .string()
    .trim()
    .min(2, "A vertente precisa de um nome.")
    .max(60, "Um nome acima de sessenta caracteres não cabe no seletor da task."),
});

export async function renomearVertente(dados: unknown): Promise<Resultado> {
  return executarAcao("renomearVertente", async () => {
    await exigirGestorNaAcao();

    const validacao = esquemaDeRenomear.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao("renomearVertente", validacao.error, dados, "Confira o nome da vertente.", ROTULOS),
      );

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("client_vertentes")
      .update({ nome: validacao.data.nome })
      .eq("id", validacao.data.id)
      .select("id");

    if (error?.code === "23505") {
      return falha(`Esta conta já tem uma vertente chamada "${validacao.data.nome}".`);
    }
    if (error) return falha(`Não foi possível renomear: ${error.message}`);
    if (!data || data.length === 0) {
      return falha("Só sócio e desenvolvedor mexem nas vertentes de uma conta.");
    }

    revalidatePath(ROTA);
    return sucesso("Nome trocado.");
  });
}

const esquemaDeAtivacao = z.object({
  id: z.string().uuid(),
  ativa: z.boolean(),
});

export async function alternarVertente(dados: unknown): Promise<Resultado> {
  return executarAcao("alternarVertente", async () => {
    await exigirGestorNaAcao();

    const validacao = esquemaDeAtivacao.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao("alternarVertente", validacao.error, dados, "Confira os dados.", ROTULOS),
      );

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("client_vertentes")
      .update({ ativa: validacao.data.ativa })
      .eq("id", validacao.data.id)
      .select("id");

    if (error) return falha(`Não foi possível salvar: ${error.message}`);
    if (!data || data.length === 0) {
      return falha("Só sócio e desenvolvedor mexem nas vertentes de uma conta.");
    }

    revalidatePath(ROTA);
    return sucesso(validacao.data.ativa ? "Vertente reativada." : "Vertente desativada.");
  });
}

const esquemaDaOrdem = z.object({
  client_id: z.string().uuid(),
  ids: z.array(z.string().uuid()).min(2, "Reordenar uma lista de um item não muda nada."),
});

export async function reordenarVertentes(dados: unknown): Promise<Resultado> {
  return executarAcao("reordenarVertentes", async () => {
    await exigirGestorNaAcao();

    const validacao = esquemaDaOrdem.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao("reordenarVertentes", validacao.error, dados, "Confira a ordem.", ROTULOS),
      );

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("client_vertentes")
      .upsert(
        validacao.data.ids.map((id, i) => ({
          id,
          client_id: validacao.data.client_id,
          // O `nome` não viaja: `upsert` sem ele deixaria a coluna `not null`
          // sem valor num INSERT. Como todos os ids já existem, o caminho é
          // sempre o UPDATE do `on conflict` — e é por isso que a ação exige
          // os ids em vez de aceitar linhas novas.
          ordem: (i + 1) * PASSO_DA_ORDEM,
        })) as never,
        { onConflict: "id" },
      )
      .select("id");

    if (error) return falha(`Não foi possível reordenar: ${error.message}`);
    if (!data || data.length === 0) {
      return falha("Só sócio e desenvolvedor mexem nas vertentes de uma conta.");
    }

    revalidatePath(ROTA);
    return sucesso("Ordem salva.");
  });
}

/** O rótulo de cada campo, para a recusa de validação falar português. */
const ROTULOS: Record<string, string> = {
  client_id: "conta",
  id: "vertente",
  nome: "nome da vertente",
  ativa: "situação",
  ids: "ordem",
};
