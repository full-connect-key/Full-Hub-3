import { NextResponse, type NextRequest } from "next/server";

import { criarClienteServidor } from "@/lib/supabase/server";

// Quem tem login válido mas não tem perfil legível caía num laço
// "/" → "/login" → "/" (o proxy devolve quem está logado para a raiz).
// Aqui a sessão é encerrada de verdade, e o login volta a abrir.
export async function GET(request: NextRequest) {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  const destino = request.nextUrl.clone();
  destino.pathname = "/login";
  destino.search = "";
  return NextResponse.redirect(destino);
}
