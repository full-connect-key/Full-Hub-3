import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";

type Cliente = SupabaseClient<Database>;

const DA_TASK = "task-arquivos";
const DA_CAMPANHA = "campanhas-arquivos";

function extensao(nome: string) {
  const partes = nome.split(".");
  return partes.length > 1 ? partes.pop()! : "bin";
}

export async function levarParaACampanha(
  supabase: Cliente,
  subtaskId: string,
  arquivo: { url: string; nome: string | null },
  usuarioId: string,
): Promise<string | null> {
  const { data: pecas } = await supabase
    .from("deliverables")
    .select("id, campaign_id, versao_atual")
    .eq("subtask_id", subtaskId)
    .limit(1);
  const peca = pecas?.[0];
  if (!peca) return null;

  const { data: campanhas } = await supabase
    .from("campaigns")
    .select("client_id")
    .eq("id", peca.campaign_id)
    .limit(1);
  const clienteId = campanhas?.[0]?.client_id;
  if (!clienteId) return "A peça da campanha não recebeu o arquivo: a campanha não foi encontrada.";

  const nome = arquivo.nome ?? arquivo.url.split("/").pop() ?? "arquivo";
  const destino = `${clienteId}/entregaveis/${peca.id}-${Date.now()}.${extensao(nome)}`;

  const copia = await supabase.storage
    .from(DA_TASK)
    .copy(arquivo.url, destino, { destinationBucket: DA_CAMPANHA });
  if (copia.error) {
    console.error("[ponte:task→campanha]", copia.error);
    return `A peça da campanha não recebeu o arquivo: ${copia.error.message}`;
  }

  const gravado = await gravarArquivosDaPeca(
    supabase,
    peca.id,
    [{ url: destino, nome }],
    null,
    usuarioId,
  );
  if (!gravado.ok) {
    console.error("[ponte:task→campanha] versão", gravado.erro);
    return `A peça da campanha não recebeu o arquivo: ${gravado.erro}.`;
  }
  return null;
}

/**
 * O KV VIRA A CAPA DA CAMPANHA (pedido do usuário, 14/12/2026): subiu uma
 * imagem numa peça de KV (pelo nome dela, do tipo ou da peça de cima), a capa
 * da campanha passa a ser essa imagem. A capa é mostrada cortada para caber
 * na faixa, então o arquivo não precisa vir no tamanho do banner.
 *
 * Nunca derruba o envio: se algo aqui falha, a peça já está gravada.
 */
const E_KV = /(^|[^a-z0-9])kv([^a-z0-9]|$)|key\s*visual/i;
const E_IMAGEM = /\.(png|jpe?g|webp)$/i;

async function kvViraCapa(
  supabase: Cliente,
  entregavelId: string,
  arquivos: { url: string; nome: string }[],
): Promise<void> {
  try {
    const imagem = [...arquivos]
      .reverse()
      .find((a) => E_IMAGEM.test(a.nome) || E_IMAGEM.test(a.url));
    if (!imagem) return;

    const { data: pecas } = await supabase
      .from("deliverables")
      .select("nome, tipo_nome, parent_id, campaign_id")
      .eq("id", entregavelId)
      .limit(1);
    const peca = pecas?.[0];
    if (!peca) return;

    let nomes = [peca.nome, peca.tipo_nome ?? ""];
    if (peca.parent_id) {
      const { data: maes } = await supabase
        .from("deliverables")
        .select("nome")
        .eq("id", peca.parent_id)
        .limit(1);
      nomes = [...nomes, maes?.[0]?.nome ?? ""];
    }
    if (!nomes.some((n) => E_KV.test(n))) return;

    const { data: campanhas } = await supabase
      .from("campaigns")
      .select("client_id")
      .eq("id", peca.campaign_id)
      .limit(1);
    const clienteId = campanhas?.[0]?.client_id;
    // Fora da pasta do cliente a capa não apareceria no portal dele.
    if (!clienteId || !imagem.url.startsWith(`${clienteId}/`)) return;

    await supabase
      .from("campaigns")
      .update({ capa_url: imagem.url })
      .eq("id", peca.campaign_id)
      .select("id");
  } catch (erro) {
    console.error("[o KV vira a capa]", erro);
  }
}

export async function gravarArquivosDaPeca(
  supabase: Cliente,
  entregavelId: string,
  arquivos: { url: string; nome: string }[],
  notas: string | null,
  usuarioId: string,
): Promise<{ ok: true; versao: number; nova: boolean } | { ok: false; erro: string }> {
  const resultado = await gravarOsArquivos(
    supabase,
    entregavelId,
    arquivos,
    notas,
    usuarioId,
  );
  if (resultado.ok) await kvViraCapa(supabase, entregavelId, arquivos);
  return resultado;
}

async function gravarOsArquivos(
  supabase: Cliente,
  entregavelId: string,
  arquivos: { url: string; nome: string }[],
  notas: string | null,
  usuarioId: string,
): Promise<{ ok: true; versao: number; nova: boolean } | { ok: false; erro: string }> {
  const { data: pecas } = await supabase
    .from("deliverables")
    .select("versao_atual")
    .eq("id", entregavelId)
    .limit(1);
  const atual = pecas?.[0]?.versao_atual ?? 0;

  if (atual > 0) {
    const [{ data: rodadas }, { data: versoes }] = await Promise.all([
      supabase
        .from("approval_rounds")
        .select("id")
        .eq("content_type", "deliverable")
        .eq("content_id", entregavelId)
        .eq("numero_rodada", atual)
        .limit(1),
      supabase
        .from("deliverable_versions")
        .select("id, arquivos, notas_mudanca")
        .eq("deliverable_id", entregavelId)
        .eq("numero_versao", atual)
        .limit(1),
    ]);
    const versao = versoes?.[0];
    if (versao && (rodadas ?? []).length === 0) {
      const anteriores = Array.isArray(versao.arquivos)
        ? (versao.arquivos as { url: string; nome: string }[])
        : [];
      const { data, error } = await supabase
        .from("deliverable_versions")
        .update({
          arquivos: [...anteriores, ...arquivos] as unknown as Json,
          notas_mudanca: notas || versao.notas_mudanca,
        })
        .eq("id", versao.id)
        .select("id");
      if (error || !data || data.length === 0) {
        return { ok: false, erro: error?.message ?? "o banco recusou a versão" };
      }
      return { ok: true, versao: atual, nova: false };
    }
  }

  // O QUE O CLIENTE JÁ APROVOU SEGUE JUNTO (0186). Com a decisão por arquivo,
  // a versão nova é "os aprovados da anterior + os corrigidos": sem isto a
  // equipe teria de subir de novo o arquivo que ninguém pediu para mexer, e o
  // cliente o decidiria outra vez.
  let aprovadosAntes: { url: string; nome: string }[] = [];
  if (atual > 0) {
    const { data: rodadas } = await supabase
      .from("approval_rounds")
      .select("id")
      .eq("content_type", "deliverable")
      .eq("content_id", entregavelId)
      .eq("numero_rodada", atual)
      .eq("escopo", "cliente");
    const ids = (rodadas ?? []).map((r) => r.id);
    if (ids.length > 0) {
      const [{ data: decisoes }, { data: anteriores }] = await Promise.all([
        supabase
          .from("decisoes_por_arquivo")
          .select("arquivo")
          .in("round_id", ids)
          .eq("decisao", "aprovado"),
        supabase
          .from("deliverable_versions")
          .select("arquivos")
          .eq("deliverable_id", entregavelId)
          .eq("numero_versao", atual)
          .limit(1),
      ]);
      const aprovados = new Set((decisoes ?? []).map((d) => d.arquivo));
      const novos = new Set(arquivos.map((a) => a.url));
      aprovadosAntes = (
        Array.isArray(anteriores?.[0]?.arquivos)
          ? (anteriores[0].arquivos as { url: string; nome: string }[])
          : []
      ).filter((a) => aprovados.has(a.url) && !novos.has(a.url));
    }
  }

  const { data, error } = await supabase
    .from("deliverable_versions")
    .insert({
      deliverable_id: entregavelId,
      arquivos: [...aprovadosAntes, ...arquivos] as unknown as Json,
      notas_mudanca: notas,
      criado_por: usuarioId,
    })
    .select("id, numero_versao");
  if (error || !data || data.length === 0) {
    return { ok: false, erro: error?.message ?? "o banco recusou a versão" };
  }
  return { ok: true, versao: data[0].numero_versao, nova: true };
}

export async function levarParaAEtapa(
  supabase: Cliente,
  entregavelId: string,
  arquivos: { url: string; nome: string }[],
  usuarioId: string,
): Promise<{ taskId: string | null; aviso: string | null }> {
  const { data: pecas } = await supabase
    .from("deliverables")
    .select("subtask_id")
    .eq("id", entregavelId)
    .limit(1);
  const subtaskId = pecas?.[0]?.subtask_id;
  if (!subtaskId) return { taskId: null, aviso: null };

  const { data: etapas } = await supabase
    .from("subtasks")
    .select("task_id")
    .eq("id", subtaskId)
    .limit(1);
  const taskId = etapas?.[0]?.task_id ?? null;

  let falhas = 0;
  for (const [i, arquivo] of arquivos.entries()) {
    // Link de fora não é arquivo do bucket: a ponte é só de arquivo.
    if (/^https?:\/\//.test(arquivo.url)) continue;

    const destino = `entregas/${subtaskId}/${Date.now()}-${i}-${arquivo.nome}`;
    const copia = await supabase.storage
      .from(DA_CAMPANHA)
      .copy(arquivo.url, destino, { destinationBucket: DA_TASK });
    if (copia.error) {
      console.error("[ponte:campanha→task]", copia.error);
      falhas += 1;
      continue;
    }

    const { data, error } = await supabase
      .from("subtask_entregas")
      .insert({
        subtask_id: subtaskId,
        tipo: "arquivo",
        url: destino,
        nome: arquivo.nome,
        enviado_por: usuarioId,
      })
      .select("id");
    if (error || !data || data.length === 0) {
      console.error("[ponte:campanha→task] entrega", error);
      falhas += 1;
    }
  }

  return {
    taskId,
    aviso:
      falhas > 0
        ? `${falhas === 1 ? "Um arquivo não chegou" : `${falhas} arquivos não chegaram`} à etapa da demanda.`
        : null,
  };
}
