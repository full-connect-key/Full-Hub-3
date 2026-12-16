import "server-only";

import { cache } from "react";
import { forbidden, redirect } from "next/navigation";

import { criarClienteServidor } from "@/lib/supabase/server";
import type { Profile } from "@/lib/supabase/database.types";
import { canAccess } from "./permissions";
import { ehCliente, ehEquipe } from "./roles";

export type Sessao = { usuarioId: string; email: string; profile: Profile };

/**
 * QUEM ESTÁ LOGADO, conferido UMA VEZ por requisição.
 *
 * `getClaims()` e não `getUser()`: os dois validam o token (o que importa — o
 * cookie sozinho, via `getSession()`, nunca é confiado), mas `getUser()` vai
 * ao servidor de login do Supabase a CADA página. Com o banco sem fôlego essa
 * ida passava do limite de tempo e derrubava o site inteiro. `getClaims()`
 * confere a assinatura do token pela chave pública (guardada em memória), e
 * só pergunta ao servidor quando precisa. Conta desativada continua barrada
 * pela checagem de `profiles.ativo` em `obterSessao()`.
 */
export type UsuarioLogado = { id: string; email: string | null };

export const obterUsuario = cache(async (): Promise<UsuarioLogado | null> => {
  const supabase = await criarClienteServidor();
  try {
    const { data } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (!claims?.sub) return null;
    return {
      id: claims.sub,
      email: typeof claims.email === "string" ? claims.email : null,
    };
  } catch (erro) {
    console.error("[dal] falha ao conferir o login:", erro);
    return null;
  }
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
