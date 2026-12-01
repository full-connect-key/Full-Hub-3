"use server";

import { revalidatePath } from "next/cache";

import { exigirSessaoNaAcao } from "@/lib/acoes/guardas";
import { exigirCotaDeComentario } from "@/lib/acoes/limite";
import {
  executarAcao,
  falha,
  sucesso,
  type Resultado,
} from "@/lib/acoes/resultado";
import { ehCliente, ehSocio } from "@/lib/auth/roles";
import { criarClienteServidor } from "@/lib/supabase/server";
import { colunasDoConteudo, type Conteudo } from "@/lib/aprovacoes/conteudo";
import { empresaDoConteudo, titularDoConteudo } from "@/lib/email/conteudo";
import { avisarAgenciaDaDecisao } from "@/lib/email/decisao-do-cliente";
import { clientesQueQueremReceber, emailsDaEquipe } from "@/lib/email/destinatarios";
import { despacharEmail } from "@/lib/email/enviar";
import { comentarioNovo } from "@/lib/email/mensagens";

/**
 * As ações do cliente sobre um material — post ou entregável de campanha.
 *
 * **Nenhuma delas escreve `posts.status`**, e não é estilo: o cliente não tem
 * policy de UPDATE naquela tabela (migration 0032), e a bateria prova isso com
 * o comando cru. Quem muda o status é `decidir_rodada_do_cliente`, que roda
 * como dona da tabela depois de conferir que a rodada é de escopo cliente, que
 * está pendente e que o post é de uma empresa de quem pediu.
 *
 * O que estas funções acrescentam é o contrato `{ ok, error }` e a mensagem em
 * português — nenhuma escrita pode falhar em silêncio.
 */

export type DecisaoDoCliente = "aprovada" | "ajustes_solicitados" | "rejeitada";

const PEDE_MOTIVO: Record<DecisaoDoCliente, string | null> = {
  aprovada: null,
  ajustes_solicitados:
    "Diga o que precisa ser ajustado — sem isso a equipe não sabe o que refazer.",
  rejeitada: "Diga por que o material foi recusado.",
};

const CONFIRMACAO: Record<DecisaoDoCliente, string> = {
  aprovada: "Aprovado. A equipe foi avisada.",
  ajustes_solicitados: "Pedido de ajustes enviado.",
  rejeitada: "Material recusado. A equipe foi avisada.",
};

export async function decidirConteudo(
  rodadaId: string,
  decisao: DecisaoDoCliente,
  comentario: string,
  /** Onde está o erro (0172/0173): decide para quem o ajuste volta. */
  escopo: "conteudo" | "arte" | "ambos" | null = null,
): Promise<Resultado> {
  return executarAcao("decidirConteudo", async () => {
    const sessao = await exigirSessaoNaAcao();

    // O SÓCIO REGISTRA A DECISÃO QUE O CLIENTE DEU POR FORA (0184). Fica no
    // nome dele, e o comentário diz que foi em nome do cliente.
    const emNome = ehSocio(sessao.profile.role);
    if (!ehCliente(sessao.profile.role) && !emNome) {
      return falha("Esta decisão é do cliente, pelo Portal, ou de um sócio em nome dele.");
    }
    if (emNome) {
      comentario = `Registrado em nome do cliente, que decidiu por fora do portal.${
        comentario.trim() ? ` ${comentario.trim()}` : ""
      }`;
    }

    // A exigência existe nos DOIS lados, e é de propósito: aqui ela escreve a
    // frase que a pessoa lê antes de enviar; no banco ela é a que vale, para
    // quem montar a chamada à mão. É a mesma divisão da máquina de estados
    // que o painel interno usa.
    const motivo = PEDE_MOTIVO[decisao];
    if (motivo && comentario.trim().length === 0) return falha(motivo);

    const supabase = await criarClienteServidor();

    // A ESCOLHA VAI ANTES DA DECISÃO: quem reabre a fase lê a rodada no
    // instante em que o post volta para ajustes.
    if (decisao === "ajustes_solicitados" && escopo) {
      const { error: erroDoEscopo } = await supabase.rpc(
        "marcar_escopo_do_ajuste",
        { p_round: rodadaId, p_escopo: escopo },
      );
      if (erroDoEscopo) return falha(erroDoEscopo.message);
    }

    const { error } = await supabase.rpc("decidir_rodada_do_cliente", {
      p_round_id: rodadaId,
      p_decisao: decisao,
      p_comentario: comentario.trim() || null,
    });

    if (error) return falha(error.message);

    // As DUAS telas, porque a decisão vale nas duas e a action não sabe de
    // qual veio. Revalidar a errada deixaria o cliente olhando um "aguardando
    // aprovação" que ele acabou de resolver.
    revalidatePath("/portal/social-media");
    revalidatePath("/portal/campanhas");
    // A AGÊNCIA PRECISA SABER, e aqui mais que na fila de aprovações: um post
    // recusado na sexta sem ninguém avisado é um post que só aparece na
    // segunda, com a data de publicação já passada.
    await avisarAgenciaDaDecisao(
      rodadaId,
      decisao,
      comentario.trim() || null,
      sessao.usuarioId,
    );
    return sucesso(CONFIRMACAO[decisao]);
  });
}

/**
 * A DECISÃO ARQUIVO POR ARQUIVO (0186) — a entrega de campanha com mais de um
 * arquivo: o cliente aprova um e pede ajuste no outro. O banco grava cada
 * decisão e fecha a rodada por consequência (algum ajuste → ajustes; todos
 * aprovados → aprovada).
 */
export async function decidirArquivos(
  rodadaId: string,
  decisoes: { arquivo: string; decisao: "aprovado" | "ajuste"; comentario: string }[],
): Promise<Resultado> {
  return executarAcao("decidirArquivos", async () => {
    const sessao = await exigirSessaoNaAcao();
    const emNome = ehSocio(sessao.profile.role);
    if (!ehCliente(sessao.profile.role) && !emNome) {
      return falha("Esta decisão é do cliente, pelo Portal, ou de um sócio em nome dele.");
    }
    if (!Array.isArray(decisoes) || decisoes.length === 0) {
      return falha("Decida cada arquivo antes de enviar.");
    }
    const semMotivo = decisoes.find(
      (d) => d.decisao === "ajuste" && d.comentario.trim().length === 0,
    );
    if (semMotivo) return falha("Diga o que precisa ser ajustado em cada arquivo que volta.");

    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("decidir_arquivos_da_rodada", {
      p_round: rodadaId,
      p_decisoes: decisoes.map((d) => ({
        arquivo: d.arquivo,
        decisao: d.decisao,
        comentario: d.comentario.trim(),
      })),
    });
    if (error) return falha(error.message);

    const comAjuste = decisoes.some((d) => d.decisao === "ajuste");
    revalidatePath("/portal/campanhas");
    await avisarAgenciaDaDecisao(
      rodadaId,
      comAjuste ? "ajustes_solicitados" : "aprovada",
      comAjuste
        ? decisoes
            .filter((d) => d.decisao === "ajuste")
            .map((d) => d.comentario.trim())
            .join(" · ")
        : null,
      sessao.usuarioId,
    );
    return sucesso(
      comAjuste
        ? "Decisão enviada. A equipe ajusta o que você apontou."
        : "Todos os arquivos aprovados.",
    );
  });
}

/**
 * Comentar num material.
 *
 * `interno` não é parâmetro. Quem escreve por aqui é o cliente, e o comentário
 * dele é sempre público — o trigger `comments_normaliza` garante isso mesmo se
 * alguém montar o insert à mão, mas oferecer a opção na assinatura já seria
 * prometer uma escolha que ele não tem.
 *
 * ---------------------------------------------------------------------------
 * **E ELA É A AÇÃO DOS DOIS LADOS, não só do cliente** — `exigirSessaoNaAcao`
 * e não `exigirClienteNaAcao`, e `comments_insert` aceita `is_staff()` desde a
 * 0032. É a decisão da conversa das Solicitações palavra por palavra: *"a ação
 * é UMA, para os dois lados: mesma tabela, mesma validação, mesma cota. Duas
 * cópias dariam dois limites de tamanho para a mesma conversa, e a que
 * divergisse seria a do lado que ninguém testa."*
 *
 * **`interno` continua fora da assinatura mesmo para a equipe**, e a ausência
 * é decisão: quem responde o pedido de ajuste de um card está respondendo ao
 * cliente, e é essa a conversa. Uma nota interna por card é outra coisa, e
 * ninguém a pediu.
 *
 * `card` é o quadro da composição (0126). Nulo = a peça inteira, que é o
 * comportamento de sempre.
 */
export async function comentarNoConteudo(
  conteudo: Conteudo,
  texto: string,
  respostaA: string | null,
  card: { indice: number; versao: number } | null = null,
  apontando: {
    marca?: {
      x: number;
      y: number;
      card: number;
      tempo?: number | null;
    } | null;
    trecho?: string | null;
  } = {},
): Promise<Resultado> {
  return executarAcao("comentarNoConteudo", async () => {
    const sessao = await exigirSessaoNaAcao();

    if (texto.trim().length === 0) {
      return falha("Escreva o comentário antes de enviar.");
    }

    await exigirCotaDeComentario(sessao.usuarioId);

    // O PONTO E O TRECHO (0164) são conferidos aqui: a proporção fica entre 0
    // e 1, e o trecho é cortado — ele é uma citação, não um segundo texto.
    const m = apontando.marca ?? null;
    const marca =
      m &&
      Number.isFinite(m.x) &&
      Number.isFinite(m.y) &&
      m.x >= 0 &&
      m.x <= 1 &&
      m.y >= 0 &&
      m.y <= 1
        ? {
            x: m.x,
            y: m.y,
            card: Math.max(0, Math.trunc(m.card) || 0),
            tempo:
              typeof m.tempo === "number" && m.tempo >= 0 ? m.tempo : null,
          }
        : null;
    const trecho = apontando.trecho?.trim()
      ? apontando.trecho.trim().slice(0, 500)
      : null;

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("comments")
      .insert({
        ...colunasDoConteudo(conteudo),
        autor_id: sessao.usuarioId,
        texto: texto.trim(),
        resposta_a: respostaA,
        // O PAR INTEIRO OU NENHUM, que é o que `comments_card_coerente` cobra
        // nos dois sentidos (0126). Mandar um sem o outro levaria a recusa do
        // banco numa tela que não sabe explicá-la.
        card_indice: card?.indice ?? null,
        card_versao: card?.versao ?? null,
        marca_x: marca ? marca.x : null,
        marca_y: marca ? marca.y : null,
        marca_card: marca ? marca.card : null,
        marca_tempo: marca ? marca.tempo : null,
        trecho,
      })
      .select("id");

    if (error) return falha(error.message);

    // `.select()` porque uma escrita barrada pelo RLS volta sem erro e sem
    // linha: sem isto a tela diria "comentário enviado" para um comentário que
    // não existe.
    if (!data || data.length === 0) {
      return falha("Não foi possível comentar neste material.");
    }

    await avisarDoComentario(conteudo, sessao.usuarioId, sessao.profile.nome);

    revalidatePath("/portal/social-media");
    revalidatePath("/portal/campanhas");
    return sucesso("Comentário enviado.");
  });
}

/**
 * O aviso de comentário novo.
 *
 * ---------------------------------------------------------------------------
 * **ESTA É A ÚNICA PORTA DE COMENTÁRIO DO PRODUTO, e é o que torna a caixa
 * `novo_comentario` honesta.**
 *
 * `client_notification_prefs` tem essa coluna desde a 0031, e a tela do portal
 * a oferece desde então com a frase *"quando alguém responder em um material
 * seu"*. Quem produz o evento é esta ação — a agência não tem, hoje, um lugar
 * de onde comentar um material do lado de lá; o painel tem os comentários da
 * demanda, que são outra tabela e não chegam ao cliente.
 *
 * Então quem recebe são as OUTRAS pessoas da mesma empresa mais quem está
 * com o material na mão do lado de cá. Sem essa segunda metade, uma dúvida
 * escrita no portal na sexta esperaria alguém abrir a tela para ser lida.
 * ---------------------------------------------------------------------------
 *
 * **Nunca derruba o comentário.** Ele já está gravado; o que falha aqui é o
 * aviso. É a mesma decisão de `anunciar()` e o oposto da trilha de auditoria.
 */
async function avisarDoComentario(
  conteudo: Conteudo,
  autorId: string,
  autorNome: string,
): Promise<void> {
  try {
    const titular = await titularDoConteudo(conteudo.tipo, conteudo.id);
    if (!titular) return;

    const empresa = await empresaDoConteudo(conteudo.tipo, conteudo.id);

    const [daEmpresa, daAgencia] = await Promise.all([
      empresa
        ? clientesQueQueremReceber(empresa, "novo_comentario", autorId)
        : Promise.resolve([]),
      emailsDaEquipe([titular.responsavelId], autorId),
    ]);

    // O MESMO TEXTO PARA OS DOIS LADOS, e ENDEREÇOS DIFERENTES. A mensagem
    // não conta o comentário, então não há nela nada que sirva a um e não ao
    // outro; o link, sim — mandar o cliente para `/painel/...` é mandá-lo
    // para um 403, e ele conclui que o portal dele quebrou.
    const texto = (rota: string) =>
      comentarioNovo({ autor: autorNome, titulo: titular.titulo, rota });

    despacharEmail(daEmpresa, texto(titular.rotaNoPortal));
    despacharEmail(daAgencia, texto(titular.rota));
  } catch (erro) {
    console.error("[email:comentario] não deu para avisar:", erro);
  }
}

const REACOES = ["👍", "❤️", "👏", "✅", "👀"];

function revalidarComentarios() {
  revalidatePath("/portal", "layout");
  revalidatePath("/painel", "layout");
}

/** Editar é só do autor (policy 0163), e só o texto (gatilho). */
export async function editarComentario(
  id: string,
  texto: string,
): Promise<Resultado> {
  return executarAcao("editarComentario", async () => {
    await exigirSessaoNaAcao();
    if (texto.trim().length === 0) {
      return falha("O comentário não pode ficar vazio.");
    }

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("comments")
      .update({ texto: texto.trim() })
      .eq("id", id)
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha("Só quem escreveu o comentário pode editá-lo.");
    }

    revalidarComentarios();
    return sucesso("Comentário editado.");
  });
}

/** Apagar é do autor ou da gestão — a policy `comments_delete` decide. */
export async function apagarComentario(id: string): Promise<Resultado> {
  return executarAcao("apagarComentario", async () => {
    await exigirSessaoNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("comments")
      .delete()
      .eq("id", id)
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha("Só quem escreveu o comentário, ou a gestão, pode apagá-lo.");
    }

    revalidarComentarios();
    return sucesso("Comentário apagado.");
  });
}

/** Liga ou desliga uma reação de quem está olhando. */
export async function reagirAoComentario(
  id: string,
  emoji: string,
  ligar: boolean,
): Promise<Resultado> {
  return executarAcao("reagirAoComentario", async () => {
    const sessao = await exigirSessaoNaAcao();
    if (!REACOES.includes(emoji)) return falha("Esta reação não existe.");

    const supabase = await criarClienteServidor();
    if (ligar) {
      const { data, error } = await supabase
        .from("comment_reactions")
        .upsert(
          { comment_id: id, user_id: sessao.usuarioId, emoji },
          { onConflict: "comment_id,user_id,emoji", ignoreDuplicates: true },
        )
        .select("comment_id");
      if (error) return falha(error.message);
      void data;
    } else {
      const { error } = await supabase
        .from("comment_reactions")
        .delete()
        .eq("comment_id", id)
        .eq("user_id", sessao.usuarioId)
        .eq("emoji", emoji)
        .select("comment_id");
      if (error) return falha(error.message);
    }

    revalidarComentarios();
    return sucesso(ligar ? "Reação registrada." : "Reação retirada.");
  });
}

/** Marca um ponto sobre o arquivo de uma entrega de demanda (0165). */
export async function marcarNaEntrega(
  entregaId: string,
  onde: {
    x?: number | null;
    y?: number | null;
    /** O instante do vídeo, em segundos (0171). */
    tempo?: number | null;
    /** A página do PDF (0171). */
    pagina?: number | null;
  },
  texto: string,
): Promise<Resultado> {
  return executarAcao("marcarNaEntrega", async () => {
    const sessao = await exigirSessaoNaAcao();
    if (texto.trim().length === 0) {
      return falha("Escreva o que precisa mudar neste ponto.");
    }
    const x = onde.x ?? null;
    const y = onde.y ?? null;
    const pagina =
      onde.pagina && Number.isInteger(onde.pagina) && onde.pagina >= 1
        ? onde.pagina
        : null;
    const tempo =
      typeof onde.tempo === "number" && onde.tempo >= 0 ? onde.tempo : null;
    const temPonto =
      x !== null && y !== null && x >= 0 && x <= 1 && y >= 0 && y <= 1;
    if (!temPonto && pagina === null) {
      return falha("Marque o ponto na arte, ou diga a página do PDF.");
    }

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("entrega_marcas")
      .insert({
        entrega_id: entregaId,
        autor_id: sessao.usuarioId,
        x: temPonto ? x : null,
        y: temPonto ? y : null,
        tempo,
        pagina,
        texto: texto.trim().slice(0, 1000),
      })
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha("Não foi possível marcar neste material.");
    }

    revalidarComentarios();
    return sucesso("Ponto marcado.");
  });
}

/** Apagar é do autor do ponto ou da gestão — a policy decide. */
export async function apagarMarcaDaEntrega(id: string): Promise<Resultado> {
  return executarAcao("apagarMarcaDaEntrega", async () => {
    await exigirSessaoNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("entrega_marcas")
      .delete()
      .eq("id", id)
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha("Só quem marcou o ponto, ou a gestão, pode apagá-lo.");
    }

    revalidarComentarios();
    return sucesso("Ponto apagado.");
  });
}

/**
 * O cliente arrasta o post para outro dia no calendário (0198). O cliente não
 * escreve em `posts`; `remarcar_post` confere que o post é da conta dele.
 */
export async function remarcarPostDoCliente(
  postId: string,
  dia: string,
): Promise<Resultado> {
  return executarAcao("remarcarPostDoCliente", async () => {
    await exigirSessaoNaAcao();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return falha("Escolha um dia válido.");

    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("remarcar_post", {
      p_post_id: postId,
      p_data: dia,
    });
    if (error) return falha(error.message);

    revalidatePath("/portal", "layout");
    return sucesso(
      `Data alterada para ${dia.slice(8)}/${dia.slice(5, 7)}. A equipe vê a nova data no calendário.`,
    );
  });
}
