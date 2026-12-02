import "server-only";

import { notFound, redirect } from "next/navigation";

import { exigirEquipe, exigirSessao, type Sessao } from "@/lib/auth/dal";
import { ehCliente } from "@/lib/auth/roles";
import { obterClientePeloSlug } from "@/lib/dados/portais-de-clientes";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Client, Profile } from "@/lib/supabase/database.types";

export async function exigirVisualizacaoDoPortal(
  slug: string,
): Promise<{ cliente: Client; profile: Profile; email: string }> {
  const { email, profile } = await exigirEquipe();

  const cliente = await obterClientePeloSlug(slug);
  if (!cliente || !cliente.ativo) notFound();

  await registrarVisita(cliente.id, profile.id);

  return { cliente, profile, email };
}

async function registrarVisita(clientId: string, staffUserId: string) {
  try {
    const supabase = await criarClienteServidor();
    const { error } = await supabase
      .from("client_portal_views")
      .insert({ client_id: clientId, staff_user_id: staffUserId })
      .select("id");

    // `.select()` porque uma escrita barrada pelo RLS volta sem erro e sem
    // linha. Aqui não há tela para avisar, então o console do servidor é onde
    // o problema aparece — em silêncio total, a auditoria ficaria vazia e
    // ninguém descobriria antes de precisar dela.
    if (error) {
      console.error(
        "[portal administrativo] visita não registrada:",
        error.message,
      );
    }
  } catch (erro) {
    console.error("[portal administrativo] visita não registrada:", erro);
  }
}

export type QuemOlhaOPortal = { sessao: Sessao; comoEquipe: boolean };

export async function exigirAreaDoCliente(): Promise<QuemOlhaOPortal> {
  const sessao = await exigirSessao();
  if (ehCliente(sessao.profile.role)) return { sessao, comoEquipe: false };
  return { sessao, comoEquipe: true };
}

export async function exigirClienteNaTela(): Promise<Sessao> {
  const { sessao, comoEquipe } = await exigirAreaDoCliente();
  if (comoEquipe) redirect("/portal");
  return sessao;
}
