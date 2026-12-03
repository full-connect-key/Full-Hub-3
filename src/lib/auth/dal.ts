import "server-only";

import { cache } from "react";
import { forbidden, redirect } from "next/navigation";

import { criarClienteServidor } from "@/lib/supabase/server";
import type { Profile } from "@/lib/supabase/database.types";
import { canAccess } from "./permissions";
import { ehCliente, ehEquipe } from "./roles";

export type Sessao = { usuarioId: string; email: string; profile: Profile };

export const obterUsuario = cache(async () => {
  const supabase = await criarClienteServidor();
  // getUser() valida o token no servidor do Supabase. getSession() apenas le o
  // cookie, que o navegador pode ter adulterado -- nunca confiar nele aqui.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export const obterSessao = cache(async (): Promise<Sessao | null> => {
  const usuario = await obterUsuario();
  if (!usuario) return null;

  const supabase = await criarClienteServidor();
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", usuario.id)
    .maybeSingle();

  // Sem profile a pessoa nao tem perfil de acesso definido, e conta desativada
  // nao entra. Nos dois casos tratamos como quem nao esta logado.
  if (!profile || !profile.ativo) return null;

  return { usuarioId: usuario.id, email: usuario.email ?? profile.email, profile };
});

export async function exigirSessao(): Promise<Sessao> {
  const sessao = await obterSessao();
  if (!sessao) redirect((await obterUsuario()) ? "/auth/sair" : "/login");
  if (sessao.profile.deve_trocar_senha) redirect("/trocar-senha");
  return sessao;
}

export async function exigirSessaoParaTrocarSenha(): Promise<Sessao> {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  return sessao;
}

/**
 * Area interna (/painel). Cliente que tentar entrar recebe 403 de verdade,
 * nao uma tela em branco nem um redirecionamento silencioso.
 */
export async function exigirEquipe(): Promise<Sessao> {
  const sessao = await exigirSessao();
  if (!ehEquipe(sessao.profile.role)) forbidden();
  return sessao;
}

export async function exigirAcessoARota(href: string): Promise<Sessao> {
  const sessao = await exigirEquipe();
  if (!canAccess(sessao.profile.role, href)) forbidden();
  return sessao;
}

/** Area do cliente (/portal). Perfis internos recebem 403. */
export async function exigirCliente(): Promise<Sessao> {
  const sessao = await exigirSessao();
  if (!ehCliente(sessao.profile.role)) forbidden();
  return sessao;
}

/** Primeiro nome, para saudacao. */
export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] || nome;
}
