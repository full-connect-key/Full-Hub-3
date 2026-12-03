"use server";

import { revalidatePath } from "next/cache";

import { exigirSessaoNaAcao } from "@/lib/acoes/guardas";
import {
  executarAcao,
  falha,
  sucesso,
  type Resultado,
} from "@/lib/acoes/resultado";
import { ehCliente } from "@/lib/auth/roles";
import { souDoAtendimento } from "@/lib/dados/minhas-tasks";
import { criarClienteServidor } from "@/lib/supabase/server";
import { anunciar } from "@/lib/acoes/ao-vivo";
import { avisarAgenciaDaDecisao } from "@/lib/email/decisao-do-cliente";

export async function decisaoCliente(
  roundId: string,
  decisao: "aprovada" | "ajustes_solicitados",
  comentario: string,
  /** Onde está o erro (0172): decide para quem o ajuste volta. */
  escopo: "conteudo" | "arte" | "ambos" | null = null,
): Promise<Resultado> {
  return executarAcao("decisaoCliente", async () => {
    const sessao = await exigirSessaoNaAcao();

    // O ATENDIMENTO (E A GESTÃO) REGISTRA A DECISÃO QUE O CLIENTE DEU POR FORA
    // (0184, aberto ao Atendimento na 0226). Fica no nome de quem registrou, e
    // o comentário diz que foi em nome do cliente.
    const emNome =
      !ehCliente(sessao.profile.role) && (await souDoAtendimento());
    if (!ehCliente(sessao.profile.role) && !emNome) {
      return falha("Esta decisão é do cliente, pelo Portal, ou do Atendimento em nome dele.");
    }
    if (emNome) {
      comentario = `Registrado em nome do cliente, que decidiu por fora do portal.${
        comentario.trim() ? ` ${comentario.trim()}` : ""
      }`;
    }

    if (decisao === "ajustes_solicitados" && comentario.trim().length === 0) {
      return falha(
        "Diga o que precisa ser ajustado — sem isso a equipe não sabe o que refazer.",
      );
    }

    const supabase = await criarClienteServidor();

    // A ESCOLHA VAI ANTES DA DECISÃO: o gatilho que cria o "Ajuste V2" lê a
    // rodada no instante em que ela vira "ajustes solicitados".
    if (decisao === "ajustes_solicitados" && escopo) {
      const { error: erroDoEscopo } = await supabase.rpc(
        "marcar_escopo_do_ajuste",
        { p_round: roundId, p_escopo: escopo },
      );
      if (erroDoEscopo) return falha(erroDoEscopo.message);
    }

    const { error } = await supabase.rpc("decidir_rodada_do_cliente", {
      p_round_id: roundId,
      p_decisao: decisao,
      p_comentario: comentario.trim() || null,
    });

    if (error) return falha(error.message);

    revalidatePath("/portal/aprovacoes");
    anunciar("aprovacao");
    // E O E-MAIL VAI JUNTO, pela mesma razão do aviso ao vivo: é do lado de
    // cá que alguém está com a fila aberta esperando. A diferença é que o
    // aviso só alcança quem está com a tela aberta agora, e esta resposta
    // costuma chegar quando não há ninguém olhando.
    await avisarAgenciaDaDecisao(
      roundId,
      decisao,
      comentario.trim() || null,
      sessao.usuarioId,
    );
    return sucesso(
      decisao === "aprovada"
        ? "Aprovado. A equipe foi avisada."
        : "Pedido de ajustes enviado.",
    );
  });
}
