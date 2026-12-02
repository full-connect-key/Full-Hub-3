import "server-only";

import { criarClienteAdmin, servicoConfigurado } from "@/lib/supabase/admin";

export type AvisoDoCliente = "novo_conteudo" | "novo_comentario" | "lembrete_pendencias";

type Preferencia = {
  novo_conteudo: boolean;
  novo_comentario: boolean;
  lembrete_pendencias: boolean;
  frequencia: string;
};

const PADRAO: Preferencia = {
  novo_conteudo: true,
  novo_comentario: true,
  lembrete_pendencias: true,
  frequencia: "imediato",
};

export async function clientesQueQueremReceber(
  clientId: string,
  aviso: AvisoDoCliente,
  exceto?: string | null,
): Promise<string[]> {
  if (!servicoConfigurado()) return [];

  const admin = criarClienteAdmin();

  const { data: vinculos, error: erroVinculo } = await admin
    .from("client_users")
    .select("user_id")
    .eq("client_id", clientId);

  if (erroVinculo) {
    console.error("[email:destinatarios] client_users:", erroVinculo.message);
    return [];
  }

  const ids = (vinculos ?? []).map((v) => v.user_id);
  if (ids.length === 0) return [];

  const { data: pessoas, error: erroPessoa } = await admin
    .from("profiles")
    .select("id, email, ativo")
    .in("id", ids);

  if (erroPessoa) {
    console.error("[email:destinatarios] profiles:", erroPessoa.message);
    return [];
  }

  const { data: prefs, error: erroPref } = await admin
    .from("client_notification_prefs")
    .select("user_id, novo_conteudo, novo_comentario, lembrete_pendencias, frequencia")
    .in("user_id", ids);

  if (erroPref) {
    console.error("[email:destinatarios] client_notification_prefs:", erroPref.message);
    return [];
  }

  const porPessoa = new Map<string, Preferencia>();
  for (const p of prefs ?? []) porPessoa.set(p.user_id, p as Preferencia);

  return (pessoas ?? [])
    // DESLIGADO NÃO RECEBE. Quem perdeu o acesso ao portal não pode continuar
    // sabendo o que a agência produz para aquela empresa.
    .filter((p) => p.ativo)
    .filter((p) => p.id !== exceto)
    .filter((p) => {
      const pref = porPessoa.get(p.id) ?? PADRAO;
      return pref[aviso] && pref.frequencia === "imediato";
    })
    .map((p) => p.email);
}

export async function emailsDaEquipe(
  userIds: (string | null | undefined)[],
  exceto?: string | null,
): Promise<string[]> {
  if (!servicoConfigurado()) return [];

  const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))].filter(
    (id) => id !== exceto,
  );
  if (ids.length === 0) return [];

  const admin = criarClienteAdmin();
  const { data, error } = await admin
    .from("profiles")
    .select("email, ativo")
    .in("id", ids);

  if (error) {
    console.error("[email:destinatarios] equipe:", error.message);
    return [];
  }

  return (data ?? []).filter((p) => p.ativo).map((p) => p.email);
}
