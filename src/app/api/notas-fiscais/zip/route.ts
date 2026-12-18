import { NextResponse } from "next/server";
import { zipSync } from "fflate";

import { obterUsuario } from "@/lib/auth/dal";
import { criarClienteServidor } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * TODAS AS NOTAS NUM ZIP, UMA PASTA POR MÊS (pedido do usuário, dez/2026).
 * Só para quem vê o Financeiro: a mesma pergunta (`pode_financeiro`) que a
 * tela faz. As recusadas ficam de fora — não são nota que valeu.
 */
export async function GET() {
  const usuario = await obterUsuario();
  if (!usuario) return new NextResponse("Entre para baixar.", { status: 401 });

  const supabase = await criarClienteServidor();
  const { data: pode } = await supabase.rpc("pode_financeiro");
  if (pode !== true) return new NextResponse("Sem acesso.", { status: 403 });

  const { data: notas, error } = await supabase
    .from("team_invoices")
    .select("id, user_id, competencia, numero, arquivo_url, status")
    .neq("status", "recusada")
    .order("competencia");
  if (error) return new NextResponse(error.message, { status: 500 });

  const ids = [...new Set((notas ?? []).map((n) => n.user_id))];
  const { data: pessoas } = ids.length
    ? await supabase.from("profiles").select("id, nome").in("id", ids)
    : { data: [] };
  const nomeDe = new Map((pessoas ?? []).map((p) => [p.id, p.nome]));

  const arquivos: Record<string, Uint8Array> = {};
  for (const nota of notas ?? []) {
    const { data: blob } = await supabase.storage
      .from("notas-fiscais")
      .download(nota.arquivo_url);
    if (!blob) continue;
    const mes = nota.competencia.slice(0, 7);
    const ext = nota.arquivo_url.split(".").pop() ?? "pdf";
    const nome = (nomeDe.get(nota.user_id) ?? "Equipe").replace(/[\\/:*?"<>|]/g, "");
    let caminho = `${mes}/${nome}${nota.numero ? ` - NF ${nota.numero}` : ""}.${ext}`;
    for (let i = 2; arquivos[caminho]; i++) caminho = `${mes}/${nome} (${i}).${ext}`;
    arquivos[caminho] = new Uint8Array(await blob.arrayBuffer());
  }

  const zip = zipSync(arquivos, { level: 0 });
  return new NextResponse(Buffer.from(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="notas-fiscais.zip"',
      "Cache-Control": "no-store",
    },
  });
}
