"use client";

import { createBrowserClient } from "@supabase/ssr";

import {
  CABECALHO_DA_CONTA,
  COOKIE_DA_CONTA,
  contaValida,
} from "@/lib/dominio/conta-do-portal";
import { exigirConfigSupabase } from "@/lib/env";
import type { Database } from "./database.types";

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

export function criarClienteNavegador() {
  const { url, anonKey } = exigirConfigSupabase();
  return createBrowserClient<Database>(url, anonKey, {
    global: { fetch: comAConta },
  });
}
