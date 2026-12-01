"use client";

import { createBrowserClient } from "@supabase/ssr";

import {
  CABECALHO_DA_CONTA,
  COOKIE_DA_CONTA,
  contaValida,
} from "@/lib/dominio/conta-do-portal";
import { exigirConfigSupabase } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * A conta escolhida no portal (0192), lida A CADA requisição e não na criação:
 * o cliente do navegador é um só por aba, e trocar de conta não recarrega a
 * página — um cabeçalho fixado na criação continuaria mandando a conta antiga.
 */
function comAConta(entrada: RequestInfo | URL, init?: RequestInit) {
  const par = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${COOKIE_DA_CONTA}=`));
  const conta = contaValida(par?.slice(COOKIE_DA_CONTA.length + 1));
  if (!conta) return fetch(entrada, init);

  const cabecalhos = new Headers(init?.headers);
  cabecalhos.set(CABECALHO_DA_CONTA, conta);
  return fetch(entrada, { ...init, headers: cabecalhos });
}

/**
 * Cliente Supabase para uso dentro de Client Components.
 *
 * Usa apenas a chave anon, entao tudo que ele consegue ler ou escrever passa
 * pelas politicas de RLS do banco. A sessao fica em cookies (e nao em
 * localStorage) para que o servidor tambem enxergue o usuario logado.
 */
export function criarClienteNavegador() {
  const { url, anonKey } = exigirConfigSupabase();
  return createBrowserClient<Database>(url, anonKey, {
    global: { fetch: comAConta },
  });
}
