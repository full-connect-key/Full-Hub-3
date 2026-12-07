"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirAtendimentoNaAcao } from "@/lib/acoes/guardas";
import { falha, executarAcao, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { FUNCOES } from "@/lib/dominio/equipe";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTA = "/painel/social-media";

const esquemaDaEtapa = z.object({
  nome: z.string().trim().min(1, "Toda etapa do fluxo precisa de um nome."),
  funcao: z.enum(FUNCOES),
  papel: z.enum(["producao", "entrega", "pos_entrega"]),
  campo: z.enum(["pauta", "legenda"]).nullable().optional(),
  aprovacao_cliente: z.boolean().optional(),
  aprovacao_interna: z.boolean().optional(),
});

const esquemaDoFluxo = z.object({
  flow_id: z.string().uuid().nullable().optional(),
  nome: z.string().trim().min(2, "Dê um nome ao fluxo."),
  descricao: z.string().trim().max(500).nullable().optional(),
  ativo: z.boolean().optional(),
  etapas: z.array(esquemaDaEtapa).min(1, "Monte a corrente do fluxo."),
});

const ROTULOS = {
  flow_id: "fluxo",
  nome: "nome do fluxo",
  descricao: "descrição",
  ativo: "fluxo ativo",
  etapas: "etapas da corrente",
};

export async function salvarFluxoDeSocial(dados: unknown): Promise<Resultado<string>> {
  return executarAcao("salvarFluxoDeSocial", async () => {
    // Do atendimento (que inclui a gestão) desde a 0190: quem abre o mês
    // precisa conseguir montar o fluxo da conta.
    await exigirAtendimentoNaAcao();

    const lido = esquemaDoFluxo.safeParse(dados);
    if (!lido.success) {
      return falha(
        recusaDeValidacao("salvarFluxoDeSocial", lido.error, dados, "Confira o fluxo.", ROTULOS),
      );
    }

    const supabase = await criarClienteServidor();

    const { data, error } = await supabase.rpc("salvar_fluxo_de_social", {
      p_nome: lido.data.nome,
      p_etapas: lido.data.etapas.map((e) => ({
        nome: e.nome,
        funcao: e.funcao,
        papel: e.papel,
        campo: e.campo ?? null,
        aprovacao_cliente: e.aprovacao_cliente ?? false,
        ...(e.aprovacao_interna === undefined
          ? {}
          : { aprovacao_interna: e.aprovacao_interna }),
      })),
      p_flow_id: lido.data.flow_id ?? null,
      p_descricao: lido.data.descricao ?? null,
      p_ativo: lido.data.ativo ?? true,
    });

    if (error) {
      // O `hint` É METADE DA RECUSA: "o fluxo precisa de uma etapa de entrega"
      // diz o que falta, e a dica diz por que ela existe. É a mesma
      // concatenação de `atualizarTask`.
      return falha([error.message, error.hint].filter(Boolean).join(" "));
    }

    revalidatePath(ROTA);
    // A FICHA DO CLIENTE TAMBÉM, porque a aba Configurações do fluxo lista os
    // fluxos ativos: desativar um ali tem que sair da lista de lá sem
    // recarregar à mão.
    revalidatePath("/painel/pessoas");
    return sucesso(
      lido.data.flow_id ? "Fluxo salvo." : "Fluxo criado.",
      String(data ?? ""),
    );
  });
}

const esquemaDoEstado = z.object({
  flow_id: z.string().uuid(),
  ativo: z.boolean(),
});

export async function mudarEstadoDoFluxo(dados: unknown): Promise<Resultado> {
  return executarAcao("mudarEstadoDoFluxo", async () => {
    // Do atendimento (que inclui a gestão) desde a 0190: quem abre o mês
    // precisa conseguir montar o fluxo da conta.
    await exigirAtendimentoNaAcao();

    const lido = esquemaDoEstado.safeParse(dados);
    if (!lido.success) {
      return falha(
        recusaDeValidacao("mudarEstadoDoFluxo", lido.error, dados, "Confira o fluxo.", ROTULOS),
      );
    }

    const supabase = await criarClienteServidor();

    // `.select()` no fim porque a policy pode barrar: sem ele um update
    // recusado volta sem erro e sem linha, e a tela diz "salvo" à toa.
    const { data, error } = await supabase
      .from("social_flows")
      .update({ ativo: lido.data.ativo, updated_at: new Date().toISOString() })
      .eq("id", lido.data.flow_id)
      .select("id");

    if (error) return falha(`Não foi possível salvar: ${error.message}`);
    if (!data || data.length === 0) {
      return falha("Seu perfil não permite mexer nos fluxos de social.");
    }

    revalidatePath(ROTA);
    revalidatePath("/painel/pessoas");
    return sucesso(lido.data.ativo ? "Fluxo reativado." : "Fluxo desativado.");
  });
}
