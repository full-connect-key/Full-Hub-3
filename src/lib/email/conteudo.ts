import "server-only";

import { criarClienteAdmin, servicoConfigurado } from "@/lib/supabase/admin";

const NO_PAINEL: Record<string, string> = {
  subtask: "/painel/gestao-tasks",
  post: "/painel/social-media",
  deliverable: "/painel/aprovacoes",
};

export type Titular = {
  titulo: string;
  responsavelId: string | null;
  /** Onde isto abre no Painel — para quem é da agência. */
  rota: string;
  rotaNoPortal: string;
};

export async function titularDoConteudo(
  tipo: string,
  id: string,
): Promise<Titular | null> {
  if (!servicoConfigurado()) return null;
  const admin = criarClienteAdmin();
  const base = NO_PAINEL[tipo] ?? "/painel";

  if (tipo === "subtask") {
    const { data } = await admin
      .from("subtasks")
      .select("titulo, responsavel_id, task_id")
      .eq("id", id)
      .maybeSingle();
    if (!data) return null;
    return {
      titulo: data.titulo,
      responsavelId: data.responsavel_id,
      rota: `${base}/${data.task_id}`,
      rotaNoPortal: "/portal/aprovacoes",
    };
  }

  if (tipo === "post") {
    const { data } = await admin
      .from("posts")
      .select("tema, responsavel_id")
      .eq("id", id)
      .maybeSingle();
    if (!data) return null;
    // `tema` E O TITULO DO POST. A coluna nasceu com esse nome na 0032 e não
    // foi renomeada — renomear coluna em uso é migration arriscada sem nada
    // em troca, a mesma decisão de `subtasks.prazo` e de `dias_uteis`.
    return {
      titulo: data.tema,
      responsavelId: data.responsavel_id,
      rota: base,
      rotaNoPortal: `/portal/social-media/${id}`,
    };
  }

  if (tipo === "deliverable") {
    const { data } = await admin
      .from("deliverables")
      .select("nome, responsavel_id, campaign_id")
      .eq("id", id)
      .maybeSingle();
    if (!data) return null;
    return {
      titulo: data.nome,
      responsavelId: data.responsavel_id,
      rota: `${base}/campanhas/${data.campaign_id}`,
      rotaNoPortal: `/portal/campanhas/${data.campaign_id}/${id}`,
    };
  }

  return null;
}

export async function empresaDoConteudo(
  tipo: string,
  id: string,
): Promise<string | null> {
  if (!servicoConfigurado()) return null;
  const admin = criarClienteAdmin();

  if (tipo === "post") {
    const { data } = await admin
      .from("posts")
      .select("client_id")
      .eq("id", id)
      .maybeSingle();
    return data?.client_id ?? null;
  }

  if (tipo === "deliverable") {
    // O entregável não guarda a empresa: ela é da campanha. Um `client_id`
    // copiado aqui seria a segunda verdade sobre a mesma coisa, e trocar a
    // campanha de cliente deixaria as peças apontando para a antiga.
    const { data } = await admin
      .from("deliverables")
      .select("campaigns(client_id)")
      .eq("id", id)
      .maybeSingle<{ campaigns: { client_id: string } | null }>();
    return data?.campaigns?.client_id ?? null;
  }

  if (tipo === "subtask") {
    const { data } = await admin
      .from("subtasks")
      .select("tasks(client_id)")
      .eq("id", id)
      .maybeSingle<{ tasks: { client_id: string | null } | null }>();
    return data?.tasks?.client_id ?? null;
  }

  return null;
}
