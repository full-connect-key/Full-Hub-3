"use server";

import { exigirSessaoNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { findMenuItem } from "@/lib/auth/permissions";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function registrarVisita(href: string): Promise<Resultado> {
  return executarAcao("registrarVisita", async () => {
    await exigirSessaoNaAcao();

    const item = findMenuItem(href);
    // ROTA DESCONHECIDA NÃO É ERRO, é uma rota que não é módulo: a tela de
    // detalhe de uma demanda casa com `/painel/gestao-tasks` pelo prefixo, e
    // o que não casa com nada (um 404, um endereço digitado) não tem o que
    // registrar. Devolver falha faria o log encher de recusa sobre nada.
    if (!item) return sucesso("Rota fora do menu.");

    const supabase = await criarClienteServidor();
    // É UMA RPC E NÃO UM `upsert` DAQUI, e a razão é a corrida da 0040: a
    // conta do decaimento lê o peso e a âncora da própria linha, então em dois
    // comandos duas abas passariam pela leitura antes de qualquer uma gravar.
    // `registrar_visita` faz tudo num `insert ... on conflict do update`.
    const { error } = await supabase.rpc("registrar_visita", { p_href: item.href });
    if (error) return falha(error.message);

    return sucesso("Visita registrada.");
  });
}
