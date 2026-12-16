import "server-only";

import { obterUsuario } from "@/lib/auth/dal";
import { ouFalha } from "@/lib/dados/consulta";
import { criarClienteServidor } from "@/lib/supabase/server";

export type SugestaoNaTela = {
  id: string;
  texto: string;
  autor: string;
  criadaEm: string;
  vista: boolean;
  /** A resposta do Full Hub (0242); quem a escreveu não vem para a tela. */
  resposta: string | null;
  respondidaEm: string | null;
  /** A sugestão é de quem está olhando (a gestão lê as de todos). */
  minha: boolean;
};

/**
 * A gestão recebe as de todos; o resto da equipe, só as próprias (é a policy
 * `sugestoes_select`), para ler o que o Full Hub respondeu.
 */
export async function sugestoesParaLer(): Promise<SugestaoNaTela[]> {
  const supabase = await criarClienteServidor();
  const user = await obterUsuario();

  const linhas = ouFalha(
    "as sugestões para o hub",
    await supabase
      .from("sugestoes")
      .select("id, texto, autor_id, vista_em, resposta, respondida_em, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  );

  const ids = [...new Set(linhas.map((l) => l.autor_id))];
  const pessoas =
    ids.length === 0
      ? []
      : ouFalha(
          "quem escreveu as sugestões",
          await supabase.from("profiles").select("id, nome").in("id", ids),
        );
  const nomes = new Map(pessoas.map((p) => [p.id, p.nome]));

  return linhas.map((l) => ({
    id: l.id,
    texto: l.texto,
    autor: nomes.get(l.autor_id) ?? "Alguém da equipe",
    criadaEm: l.created_at,
    vista: l.vista_em !== null,
    resposta: l.resposta,
    respondidaEm: l.respondida_em,
    minha: l.autor_id === user?.id,
  }));
}
