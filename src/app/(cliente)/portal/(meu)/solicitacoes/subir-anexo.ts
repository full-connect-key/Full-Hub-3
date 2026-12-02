"use client";

import { registrarAnexo } from "@/app/(cliente)/portal/_actions/solicitacoes";
import { BUCKET_DOS_PEDIDOS } from "@/lib/dominio/solicitacoes";
import { criarClienteNavegador } from "@/lib/supabase/client";

export async function subirAnexoDoPedido({
  clientId,
  pedidoId,
  arquivo,
}: {
  clientId: string;
  pedidoId: string;
  arquivo: File;
}): Promise<{ ok: boolean; erro?: string }> {
  const supabase = criarClienteNavegador();
  const extensao = arquivo.name.split(".").pop() ?? "bin";

  // O `Math.random` entra ao lado do instante porque dois arquivos escolhidos
  // na mesma leva sobem no mesmo milissegundo: só com `Date.now()` o segundo
  // sobrescreveria o primeiro, e a tela mostraria dois nomes apontando para a
  // mesma imagem.
  const unico = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const caminho = `${clientId}/${pedidoId}/${unico}.${extensao}`;

  const { error } = await supabase.storage
    .from(BUCKET_DOS_PEDIDOS)
    .upload(caminho, arquivo, { contentType: arquivo.type });

  if (error) return { ok: false, erro: error.message };

  const r = await registrarAnexo(pedidoId, {
    caminho,
    nome: arquivo.name,
    tipo: arquivo.type,
    tamanho: arquivo.size,
  });

  return r.ok ? { ok: true } : { ok: false, erro: r.error };
}
