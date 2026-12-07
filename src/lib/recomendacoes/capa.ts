import "server-only";

import { baixarImagem, extensaoDoTipo } from "@/lib/link-preview";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function guardarCapa(
  autorId: string,
  endereco: string | null | undefined,
): Promise<string | null> {
  const alvo = endereco?.trim();
  if (!alvo) return null;

  // JÁ ESTÁ NO BUCKET: devolve o mesmo caminho, sem baixar nada. É o que chega
  // pela tela — a prévia do link já guardou a capa antes de a pessoa publicar —
  // e sem esta linha cada publicação criaria um segundo arquivo idêntico, ou
  // pior, apagaria a capa que já existia devolvendo nulo.
  if (!/^https?:\/\//i.test(alvo)) return alvo;

  const baixada = await baixarImagem(alvo);
  if (!baixada.ok) {
    // O motivo vai para o log e não para a tela: quem publicou não pediu a
    // capa, ela é consequência do link. Mas some sem registro seria a
    // varredura do dia em que todas as capas pararem de chegar.
    console.error("[capa:recomendacao]", alvo, baixada.motivo);
    return null;
  }

  const supabase = await criarClienteServidor();
  // A pasta é do autor, porque é o que a policy confere. O nome é sorteado e
  // não derivado do endereço: um nome vindo de fora entra num caminho de
  // Storage, e `../` num caminho é a mesma família do `q` do Drive.
  const caminho = `${autorId}/${crypto.randomUUID()}.${extensaoDoTipo(baixada.tipo)}`;

  const { error } = await supabase.storage
    .from("recomendacoes-capas")
    .upload(caminho, baixada.bytes, { contentType: baixada.tipo });

  if (error) {
    console.error("[capa:recomendacao:upload]", caminho, error);
    return null;
  }

  return caminho;
}
