import "server-only";

import { ouFalha } from "@/lib/dados/consulta";
import { criarClienteAdmin, servicoConfigurado } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function ultimosAcessos(
  ids: string[],
): Promise<Record<string, string | null>> {
  if (ids.length === 0 || !servicoConfigurado()) return {};

  try {
    const admin = criarClienteAdmin();
    const entradas = await Promise.all(
      ids.map(async (id) => {
        const { data } = await admin.auth.admin.getUserById(id);
        return [id, data.user?.last_sign_in_at ?? null] as const;
      }),
    );
    return Object.fromEntries(entradas);
  } catch {
    return {};
  }
}

export type VisitaAoPortal = {
  id: string;
  quem: string;
  quando: string;
};

export async function visitasAoPortal(
  clienteId: string,
  limite = 8,
): Promise<VisitaAoPortal[]> {
  const supabase = await criarClienteServidor();

  const linhas = ouFalha(
    "as visitas ao portal",
    await supabase
      .from("client_portal_views")
      .select("id, staff_user_id, iniciado_em")
      .eq("client_id", clienteId)
      .order("iniciado_em", { ascending: false })
      // O CORTE É AQUI E NÃO NA TELA: a tabela ganha uma linha por abertura, e
      // uma conta que a gestão confere toda semana acumula centenas em um ano.
      // Trazer tudo para mostrar oito é pagar a consulta inteira por nada.
      .limit(limite),
  );

  if (!linhas || linhas.length === 0) return [];

  const ids = [...new Set(linhas.map((l) => l.staff_user_id))];
  const pessoas = ouFalha(
    "quem da equipe abriu o portal",
    await supabase.from("profiles").select("id, nome").in("id", ids),
  );

  const nomes = new Map(pessoas.map((p) => [p.id, p.nome]));

  return linhas.map((l) => ({
    id: l.id,
    // "Alguém da equipe" e não espaço em branco: a pessoa pode ter sido
    // desligada, e a linha continua sendo um fato sobre a conta.
    quem: nomes.get(l.staff_user_id) ?? "Alguém da equipe",
    quando: l.iniciado_em,
  }));
}
