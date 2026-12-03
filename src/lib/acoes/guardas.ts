import "server-only";

import { obterSessao } from "@/lib/auth/dal";
import { canAccess } from "@/lib/auth/permissions";
import { ehEquipe, ehGestor, ehSocio } from "@/lib/auth/roles";
import type { Sessao } from "@/lib/auth/dal";

import { criarClienteServidor } from "@/lib/supabase/server";

import { ErroDeAcao } from "./resultado";

export async function exigirSessaoNaAcao(): Promise<Sessao> {
  const sessao = await obterSessao();
  if (!sessao) throw new ErroDeAcao("Sua sessão expirou. Entre de novo para continuar.");
  return sessao;
}

export async function exigirEquipeNaAcao(): Promise<Sessao> {
  const sessao = await exigirSessaoNaAcao();
  if (!ehEquipe(sessao.profile.role)) {
    throw new ErroDeAcao("Esta área é da equipe interna.");
  }
  return sessao;
}

export async function exigirRotaNaAcao(href: string): Promise<Sessao> {
  const sessao = await exigirEquipeNaAcao();
  if (!canAccess(sessao.profile.role, href)) {
    throw new ErroDeAcao("Seu perfil não permite esta ação.");
  }
  return sessao;
}

export async function exigirGestorNaAcao(): Promise<Sessao> {
  const sessao = await exigirEquipeNaAcao();
  if (!ehGestor(sessao.profile.role)) {
    throw new ErroDeAcao("Apenas gestão (desenvolvedor ou sócio) pode fazer isso.");
  }
  return sessao;
}

export async function exigirAtendimentoNaAcao(
  oQue = "Configurar demanda recorrente",
): Promise<Sessao> {
  const sessao = await exigirEquipeNaAcao();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("is_atendimento");

  if (error || data !== true) {
    throw new ErroDeAcao(
      `${oQue} é de quem abre demanda: o Atendimento e a gestão.`,
    );
  }
  return sessao;
}

/** Abrir mês de social e post extra: Atendimento, gestão e Social Media (0219). */
export async function exigirSocialNaAcao(): Promise<Sessao> {
  const sessao = await exigirEquipeNaAcao();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("abre_social");
  if (error || data !== true) {
    throw new ErroDeAcao(
      "Abrir o mês e o post extra é do Atendimento, da Social e da gestão.",
    );
  }
  return sessao;
}

/** Financeiro: só quem está na lista de acesso e já entrou (0221). */
export async function exigirFinanceiroNaAcao(): Promise<Sessao> {
  const sessao = await exigirEquipeNaAcao();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("financeiro_liberado");
  if (error || data !== true) {
    throw new ErroDeAcao("O Financeiro não está liberado para você.");
  }
  return sessao;
}

export async function exigirSocioNaAcao(): Promise<Sessao> {
  const sessao = await exigirEquipeNaAcao();
  if (!ehSocio(sessao.profile.role)) {
    throw new ErroDeAcao("Apenas sócios podem fazer isso.");
  }
  return sessao;
}
