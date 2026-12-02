import "server-only";

import { createClient } from "@supabase/supabase-js";

import { exigirConfigSupabase } from "@/lib/env";
import type { Database } from "./database.types";

export const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

/** A chave de servico esta configurada? Usado pelas telas de status. */
export function servicoConfigurado(): boolean {
  return SUPABASE_SERVICE_ROLE_KEY.length > 0;
}

export function criarClienteAdmin() {
  const { url } = exigirConfigSupabase();

  if (!SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY nao configurada. Pegue a chave em " +
        "Supabase > Project Settings > API Keys > service_role e coloque no .env.local. " +
        "Ela nunca deve ir para o navegador nem para o repositorio.",
    );
  }

  return createClient<Database>(url, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
