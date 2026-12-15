import "server-only";

import { cache } from "react";

import { obterSessao } from "@/lib/auth/dal";
import { criarClienteServidor } from "@/lib/supabase/server";

export type ResumoDaHome = {
  meu_dia?: { atrasadas?: number; hoje?: number; semana?: number };
  precisa_de_mim?: {
    aprovacoes?: number;
    comentarios?: number;
    pedidos_rh?: number;
  };
  fora_hoje?: { nome: string; estado: string }[];
  /** Só para gestão — a função não devolve as duas para o resto. */
  pulso?: {
    atrasadas?: number;
    concluidas_semana?: number;
    posts_com_cliente?: number;
    campanhas_ativas?: number;
  };
  clientes_em_atencao?: {
    cliente: string;
    cliente_id: string;
    paradas: number;
    dias: number;
  }[];
};

/**
 * O RESUMO DA INÍCIO FICA GUARDADO POR ALGUNS SEGUNDOS, por pessoa: é a
 * consulta mais pesada do Hub (~300 ms) e roda a cada abertura da Início.
 * Abrir e voltar dentro de 20 s reaproveita o último resumo; erro nunca é
 * guardado. A memória é do processo do servidor (um só, na VPS) e se limpa
 * sozinha.
 */
const GUARDA_MS = 20_000;
const guardados = new Map<string, { quando: number; resumo: ResumoDaHome }>();

export const resumoDaHome = cache(async (): Promise<ResumoDaHome> => {
  const sessao = await obterSessao();
  const chave = sessao?.usuarioId;
  const agora = Date.now();
  if (chave) {
    const guardado = guardados.get(chave);
    if (guardado && agora - guardado.quando < GUARDA_MS) return guardado.resumo;
  }

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("home_summary");

  if (error) {
    console.error("[home] home_summary falhou:", error);
    return {};
  }

  const resumo = (data ?? {}) as ResumoDaHome;
  if (chave) {
    if (guardados.size > 500) {
      for (const [k, v] of guardados) {
        if (agora - v.quando >= GUARDA_MS) guardados.delete(k);
      }
    }
    guardados.set(chave, { quando: agora, resumo });
  }
  return resumo;
});

export async function comentarioSemResposta(): Promise<string | null> {
  const supabase = await criarClienteServidor();

  const { data: linhas, error } = await supabase
    .from("comments")
    .select("content_type, content_id, autor_id, created_at")
    .eq("interno", false)
    .order("created_at", { ascending: false })
    .limit(400);

  if (error) {
    console.error("[consulta:o comentário de cliente sem resposta]", error);
    return null;
  }
  if (!linhas || linhas.length === 0) return null;

  // A lista vem do mais novo para o mais antigo, então a primeira linha de
  // cada material é o ÚLTIMO comentário dele.
  const ultimo = new Map<string, (typeof linhas)[number]>();
  for (const l of linhas) {
    const chave = `${l.content_type}:${l.content_id}`;
    if (!ultimo.has(chave)) ultimo.set(chave, l);
  }

  const { data: autores } = await supabase
    .from("profiles")
    .select("id, role")
    .in("id", [...new Set([...ultimo.values()].map((l) => l.autor_id))]);
  const papel = new Map((autores ?? []).map((a) => [a.id, a.role]));

  const esperando = [...ultimo.values()]
    .filter((l) => papel.get(l.autor_id) === "cliente")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  const alvo = esperando[0];
  if (!alvo) return null;

  if (alvo.content_type === "post") {
    return `/painel/social-media?post=${alvo.content_id}`;
  }

  if (alvo.content_type === "deliverable") {
    const { data: pecas } = await supabase
      .from("deliverables")
      .select("campaign_id")
      .eq("id", alvo.content_id)
      .limit(1);
    const campanha = pecas?.[0]?.campaign_id;
    return campanha
      ? `/painel/aprovacoes/campanhas/${campanha}?peca=${alvo.content_id}`
      : null;
  }

  return null;
}
