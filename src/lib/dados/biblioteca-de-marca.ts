import "server-only";

import { assinarArquivos, enderecoDaArte } from "@/lib/dados/conteudo";
import { ouFalha } from "@/lib/dados/consulta";
import type { ArquivoDaMarca, PastaDaMarca } from "@/lib/dominio/biblioteca-de-marca";
import { criarClienteServidor } from "@/lib/supabase/server";

/** O bucket do acervo de marca (migration 0139). Privado, como todos. */
export const BUCKET_DA_MARCA = "biblioteca-arquivos";

export async function acervoDeMarca(
  clienteId: string | null,
): Promise<PastaDaMarca[]> {
  if (!clienteId) return [];

  const supabase = await criarClienteServidor();

  const pastas = ouFalha(
    "pastas do acervo de marca",
    await supabase
      .from("client_folders")
      .select("id, pasta_pai_id, nome, ordem")
      .eq("client_id", clienteId)
      .order("ordem", { ascending: true })
      .order("nome", { ascending: true }),
  );

  if (pastas.length === 0) return [];

  const arquivos = ouFalha(
    "arquivos do acervo de marca",
    await supabase
      .from("client_files")
      .select("id, folder_id, nome, descricao, tamanho, url, ordem, created_at")
      .in(
        "folder_id",
        pastas.map((p) => p.id),
      )
      .order("ordem", { ascending: true })
      .order("created_at", { ascending: true }),
  );

  const assinadas = await assinarArquivos(
    BUCKET_DA_MARCA,
    arquivos.map((a) => a.url),
  );

  const porPasta = new Map<string, ArquivoDaMarca[]>();
  for (const a of arquivos) {
    const lista = porPasta.get(a.folder_id) ?? [];
    lista.push({
      id: a.id,
      nome: a.nome,
      descricao: a.descricao,
      tamanho: a.tamanho,
      url: a.url,
      href: enderecoDaArte(a.url, assinadas),
      criadoEm: a.created_at,
    });
    porPasta.set(a.folder_id, lista);
  }

  return pastas.map((p) => ({
    id: p.id,
    pastaPaiId: p.pasta_pai_id,
    nome: p.nome,
    ordem: p.ordem,
    arquivos: porPasta.get(p.id) ?? [],
  }));
}
