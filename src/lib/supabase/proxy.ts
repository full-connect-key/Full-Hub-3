import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigurado } from "@/lib/env";
import type { Database } from "./database.types";

export async function renovarSessao(request: NextRequest) {
  let resposta = NextResponse.next({ request });

  // Sem credenciais o app ainda sobe: a tela de status explica o que falta.
  if (!supabaseConfigurado()) {
    return { resposta, usuario: null };
  }

  const supabase = createServerClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesParaGravar) {
        for (const { name, value } of cookiesParaGravar) {
          request.cookies.set(name, value);
        }
        resposta = NextResponse.next({ request });
        for (const { name, value, options } of cookiesParaGravar) {
          resposta.cookies.set(name, value, options);
        }
      },
    },
  });

  try {
    const { data } = await supabase.auth.getClaims();
    const usuario = data?.claims?.sub ? { id: data.claims.sub } : null;

    return { resposta, usuario };
  } catch (erro) {
    // Supabase fora do ar ou sem rede. Tratamos como "nao autenticado": a
    // pessoa cai no login em vez de receber um erro 500 do site inteiro.
    console.error("[proxy] falha ao validar a sessao no Supabase:", erro);
    return { resposta, usuario: null };
  }
}
