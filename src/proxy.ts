import { NextResponse, type NextRequest } from "next/server";

import { supabaseConfigurado } from "@/lib/env";
import { renovarSessao } from "@/lib/supabase/proxy";

const ROTAS_PUBLICAS = [
  "/login",
  "/esqueci-senha",
  "/redefinir-senha",
  "/status",
  "/api/status",
  "/auth",
];

function ehRotaPublica(pathname: string): boolean {
  return ROTAS_PUBLICAS.some((rota) => pathname === rota || pathname.startsWith(`${rota}/`));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Ainda sem credenciais do Supabase: todo mundo vai para a tela de status,
  // que lista exatamente quais variaveis faltam.
  if (!supabaseConfigurado()) {
    if (ehRotaPublica(pathname) && pathname !== "/login") {
      return NextResponse.next();
    }
    const destino = request.nextUrl.clone();
    destino.pathname = "/status";
    destino.search = "";
    return NextResponse.redirect(destino);
  }

  const { resposta, usuario } = await renovarSessao(request);

  if (!usuario && !ehRotaPublica(pathname)) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    destino.search = "";
    // Guarda para onde a pessoa queria ir, e volta para la depois do login.
    if (pathname !== "/") destino.searchParams.set("redirecionar", pathname);
    return NextResponse.redirect(destino);
  }

  if (usuario && pathname === "/login") {
    // Quem ja esta logado nao precisa da tela de login. A raiz decide a area
    // certa conforme o perfil, entao mandamos para la.
    const destino = request.nextUrl.clone();
    destino.pathname = "/";
    destino.search = "";
    return NextResponse.redirect(destino);
  }

  return resposta;
}

export const config = {
  matcher: [
    /*
     * Tudo, menos os arquivos estaticos -- eles nao precisam de sessao, e
     * chamar o Supabase para cada icone so deixaria o site lento.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
