"use server";

import { criarClienteServidor } from "@/lib/supabase/server";
import { exigirEquipeNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import type { Conteudo } from "@/lib/aprovacoes/conteudo";

export type AprovadorDaConta = { id: string; nome: string; email: string };

export type QuemPodeAprovar = {
  /** A empresa do material. Preenchida pela ação, nunca escolhida. */
  clienteId: string;
  empresa: string;
  /** As pessoas ATIVAS com acesso ao portal daquela empresa. */
  aprovadores: AprovadorDaConta[];
};

export async function quemPodeAprovar(
  conteudo: Conteudo,
): Promise<Resultado<QuemPodeAprovar>> {
  return executarAcao("quemPodeAprovar", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { data: clienteId, error: erroDoCliente } = await supabase.rpc(
      "cliente_da_rodada",
      { p_tipo: conteudo.tipo, p_id: conteudo.id },
    );

    if (erroDoCliente) return falha(erroDoCliente.message);
    if (!clienteId) {
      return falha("Este material não está no nome de nenhuma empresa.");
    }

    const [{ data: empresa }, { data: lista, error: erroDaLista }] =
      await Promise.all([
        supabase
          .from("clients")
          .select("nome_empresa")
          .eq("id", clienteId)
          .maybeSingle(),
        supabase.rpc("aprovadores_da_conta", { p_client_id: clienteId }),
      ]);

    if (erroDaLista) return falha(erroDaLista.message);

    return sucesso("", {
      clienteId,
      empresa: empresa?.nome_empresa ?? "esta empresa",
      aprovadores: (lista ?? []).map((pessoa) => ({
        id: pessoa.user_id,
        nome: pessoa.nome,
        email: pessoa.email,
      })),
    });
  });
}

export async function trocarAprovadores(
  roundId: string,
  aprovadorIds: string[],
): Promise<Resultado<number>> {
  return executarAcao("trocarAprovadores", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase.rpc("definir_aprovadores_da_rodada", {
      p_round_id: roundId,
      p_aprovadores: aprovadorIds,
    });

    if (error) return falha(error.message);

    return sucesso(
      data === 1
        ? "Uma pessoa está nomeada para aprovar."
        : `${data} pessoas estão nomeadas para aprovar.`,
      data ?? 0,
    );
  });
}

export async function reenviarAviso(roundId: string): Promise<Resultado<number>> {
  return executarAcao("reenviarAviso", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase.rpc("reenviar_aviso_da_rodada", {
      p_round_id: roundId,
    });

    if (error) return falha(error.message);

    return sucesso(
      data === 0
        ? "Ninguém foi avisado: confira quem está nomeado."
        : data === 1
          ? "O aviso saiu de novo."
          : `O aviso saiu de novo para ${data} pessoas.`,
      data ?? 0,
    );
  });
}
