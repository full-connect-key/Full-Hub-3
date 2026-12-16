import "server-only";

import { obterUsuario } from "@/lib/auth/dal";
import { ouFalha } from "./consulta";

import { cache } from "react";

import { SUBTAREFAS_EM_ABERTO } from "@/lib/dominio/tasks";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Profile, TeamMember } from "@/lib/supabase/database.types";

export type MembroDaEquipe = Profile & {
  membro: TeamMember | null;
};

async function juntarPerfisComMembros(
  perfis: Profile[],
  membros: TeamMember[],
): Promise<MembroDaEquipe[]> {
  const porUsuario = new Map(membros.map((m) => [m.user_id, m]));
  return perfis.map((perfil) => ({ ...perfil, membro: porUsuario.get(perfil.id) ?? null }));
}

export const listarEquipe = cache(async (incluirDesligados = false): Promise<MembroDaEquipe[]> => {
  const supabase = await criarClienteServidor();

  const consulta = supabase
    .from("profiles")
    .select("*")
    .neq("role", "cliente")
    .order("nome");

  const perfis = ouFalha(
    "os perfis da equipe",
    incluirDesligados ? await consulta : await consulta.eq("ativo", true),
  );
  if (perfis.length === 0) return [];

  const membros = ouFalha(
    "os perfis da equipe",
    await supabase
      .from("team_members")
      .select("*")
      .in(
        "user_id",
        perfis.map((p) => p.id),
      ),
  );

  return juntarPerfisComMembros(perfis, membros);
});

export const obterColaborador = cache(async (id: string): Promise<MembroDaEquipe | null> => {
  const supabase = await criarClienteServidor();

  // `limit(1)` E NÃO `maybeSingle()`: a resposta dele é uma união de duas
  // formas, e o genérico de `ouFalha` resolve a união para `never` — o erro não
  // sai aqui, sai no `...perfil` do `return`.
  const [perfil] = ouFalha(
    "o perfil da pessoa",
    await supabase.from("profiles").select("*").eq("id", id).limit(1),
  );
  if (!perfil) return null;

  const [membro] = ouFalha(
    "a ficha da pessoa",
    await supabase.from("team_members").select("*").eq("user_id", id).limit(1),
  );

  return { ...perfil, membro: membro ?? null };
});

/**
 * Quem pode receber tarefas e responder por clientes: equipe ativa.
 * Usada nos seletores de responsável.
 */
export const listarEquipeAtiva = cache(async () => {
  const equipe = await listarEquipe(false);
  return equipe
    .filter((pessoa) => pessoa.membro?.ativo !== false)
    .map((pessoa) => ({
      id: pessoa.id,
      nome: pessoa.nome,
      email: pessoa.email,
      avatar_url: pessoa.avatar_url,
      funcao: pessoa.membro?.funcao ?? null,
      // O PERFIL DE ACESSO VIAJA JUNTO, e não é detalhe: quem decide uma
      // rodada interna é `is_gestor()` desde a 0029, então um seletor de
      // aprovador padrão que ofereça colaborador oferece uma escolha que o
      // banco recusa depois — com a rodada já aberta e ninguém para decidi-la.
      role: pessoa.role,
    }));
});

export const obterMinhaFicha = cache(async (): Promise<TeamMember | null> => {
  const supabase = await criarClienteServidor();
  const user = await obterUsuario();
  if (!user) return null;

  const data = ouFalha(
    "a ficha da pessoa",
    await supabase
      .from("team_members")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
  );

  return data ?? null;
});

export async function vinculosDoColaborador(userId: string) {
  const supabase = await criarClienteServidor();

  const [{ count: tasks }, { count: clientes }, { count: equipamentos }] = await Promise.all([
    supabase
      .from("subtasks")
      .select("id", { count: "exact", head: true })
      .eq("responsavel_id", userId)
      .in("status", SUBTAREFAS_EM_ABERTO),
    supabase
      .from("clients")
      .select("id", { count: "exact", head: true })
      .eq("responsavel_atendimento_id", userId),
    // O EQUIPAMENTO DA AGÊNCIA QUE ESTÁ COM ELA (0069). Não dá para desligar
    // alguém e esquecer o notebook: é o vínculo que custa dinheiro, e o único
    // aqui que não é trabalho.
    supabase
      .from("asset_loans")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("data_devolucao", null),
  ]);

  const tasksAbertas = tasks ?? 0;
  const clientesSobResponsabilidade = clientes ?? 0;

  // Sprint 6: solicitações de Full Day pendentes entram aqui.
  const solicitacoesPendentes = 0;

  const equipamentosEmAberto = equipamentos ?? 0;

  return {
    tasksAbertas,
    solicitacoesPendentes,
    clientesSobResponsabilidade,
    equipamentosEmAberto,
    exigeTransferencia: tasksAbertas > 0,
    total: tasksAbertas + solicitacoesPendentes + clientesSobResponsabilidade,
  };
}
