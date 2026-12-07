"use server";

import { revalidatePath } from "next/cache";

import { exigirSessaoNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function dispensarPrimeiroPasso(
  chave: string,
  dispensar: boolean,
): Promise<Resultado> {
  return executarAcao("dispensarPrimeiroPasso", async () => {
    const sessao = await exigirSessaoNaAcao();
    const supabase = await criarClienteServidor();

    if (dispensar) {
      // `upsert` COM `onConflict`, e não um `insert`: dois cliques rápidos no
      // mesmo item passariam os dois pela checagem antes de qualquer um
      // gravar, e o segundo levaria a recusa do índice único — uma frase sobre
      // chave duplicada numa tela que acabou de fazer o que foi pedido.
      const { error } = await supabase.from("primeiros_passos_dispensados").upsert(
        { user_id: sessao.usuarioId, chave },
        { onConflict: "user_id,chave" },
      );
      if (error) return falha(error.message);
    } else {
      // O `eq("user_id")` É REDUNDANTE E FICA, pela razão de sempre: a policy
      // de DELETE já recorta em `auth.uid()`, e sem a linha um `delete` que
      // alcançasse outra pessoa dependeria da policy para não acontecer. Duas
      // travas independentes custam uma condição.
      const { error } = await supabase
        .from("primeiros_passos_dispensados")
        .delete()
        .eq("user_id", sessao.usuarioId)
        .eq("chave", chave);
      if (error) return falha(error.message);
    }

    revalidatePath("/painel");

    return sucesso(dispensar ? "Marcado como já sei fazer." : "De volta à lista.");
  });
}
