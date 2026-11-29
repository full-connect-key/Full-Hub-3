"use server";

import { revalidatePath } from "next/cache";

import { exigirAtendimentoNaAcao, exigirGestorNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTA = "/painel/aprovacoes/tipos";

export async function criarTipoDeEntregavel(
  nome: string,
  clienteId: string | null,
): Promise<Resultado> {
  return executarAcao("criarTipoDeEntregavel", async () => {
    const sessao = await exigirAtendimentoNaAcao();
    const limpo = (nome ?? "").trim();
    if (limpo.length < 2) return falha("Dê um nome ao tipo de entregável.");
    if (limpo.length > 60) return falha("O nome passou de 60 caracteres.");

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("tipos_de_entregavel")
      .insert({ nome: limpo, client_id: clienteId, criado_por: sessao.usuarioId })
      .select("id");

    if (error) {
      return falha(
        error.code === "23505"
          ? "Já existe um tipo com esse nome para esta conta."
          : error.message,
      );
    }
    if (!data || data.length === 0) {
      return falha("O banco recusou. Cadastrar tipo é do Atendimento ou da gestão.");
    }

    revalidatePath(ROTA);
    return sucesso("Tipo cadastrado.");
  });
}

export async function mudarTipoDeEntregavel(
  id: string,
  mudanca: { nome?: string; ativo?: boolean },
): Promise<Resultado> {
  return executarAcao("mudarTipoDeEntregavel", async () => {
    await exigirAtendimentoNaAcao();
    const campos: { nome?: string; ativo?: boolean } = {};
    if (mudanca.nome !== undefined) {
      const limpo = mudanca.nome.trim();
      if (limpo.length < 2) return falha("Dê um nome ao tipo de entregável.");
      campos.nome = limpo.slice(0, 60);
    }
    if (mudanca.ativo !== undefined) campos.ativo = mudanca.ativo;

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("tipos_de_entregavel")
      .update(campos)
      .eq("id", id)
      .select("id");

    if (error) {
      return falha(
        error.code === "23505"
          ? "Já existe um tipo com esse nome para esta conta."
          : error.message,
      );
    }
    if (!data || data.length === 0) {
      return falha("O banco recusou. Editar tipo é do Atendimento ou da gestão.");
    }

    revalidatePath(ROTA);
    return sucesso("Tipo atualizado.");
  });
}

export async function apagarTipoDeEntregavel(id: string): Promise<Resultado> {
  return executarAcao("apagarTipoDeEntregavel", async () => {
    await exigirGestorNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("tipos_de_entregavel")
      .delete()
      .eq("id", id)
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha("O banco recusou. Apagar tipo é da gestão.");
    }

    revalidatePath(ROTA);
    return sucesso("Tipo apagado.");
  });
}
