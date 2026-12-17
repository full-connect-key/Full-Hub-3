"use server";

import { obterUsuario } from "@/lib/auth/dal";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  exigirSocialNaAcao,
  exigirAtendimentoNaAcao,
  exigirEquipeNaAcao,
  exigirGestorNaAcao,
} from "@/lib/acoes/guardas";
import {
  executarAcao,
  falha,
  sucesso,
  type Resultado,
} from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { esquemaDeEnvio, ROTULOS_DO_ENVIO } from "@/lib/aprovacoes/conteudo";
import {
  gravarOsOutrosAprovadores,
  gravarOsOutrosAprovadoresDoLote,
} from "@/lib/aprovacoes/aprovadores";
import { nomeDaPastaDoMes } from "@/lib/dominio/posts";
import { pastaDaEntregaDaDemanda } from "@/lib/drive/pastas";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { ArquivoDaVersao } from "@/lib/supabase/database.types";
import { anunciar } from "@/lib/acoes/ao-vivo";
import { clientesQueQueremReceber } from "@/lib/email/destinatarios";
import { despacharEmail } from "@/lib/email/enviar";
import { materialParaAprovar } from "@/lib/email/mensagens";

const ROTA = "/painel/social-media";

function revalidar() {
  revalidatePath(ROTA);
  anunciar("post");
}

const ROTULOS = {
  client_id: "cliente",
  tema: "tema",
  pauta: "pauta",
  url: "endereço da referência",
  data_publicacao: "data de publicação",
  plataformas: "redes",
  video_url: "link do vídeo",
  video_caminho: "arquivo do vídeo",
  flow_id: "fluxo deste mês",
} as const;

const esquemaDeAbertura = z.object({
  client_id: z.string().uuid("Escolha o cliente."),
  tema: z.string().trim().min(2, "Escreva o tema do post."),
  data_publicacao: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data."),
  horario: z.string().nullable().optional(),
  // UMA LISTA, e com ao menos uma (0082). O `min(1)` repete o
  // `posts_plataformas_nao_vazia` do banco de propósito: quem escreve a
  // mensagem é a action, quem recusa é o `check` — as duas pontas da regra
  // que mora nos dois lados.
  plataformas: z
    .array(
      z.enum([
        "instagram",
        "facebook",
        "linkedin",
        "tiktok",
        "youtube",
        "twitter",
        "pinterest",
      ]),
    )
    .min(1, "Escolha ao menos uma rede."),
  formato: z.string().trim().nullable().optional(),
  midia: z.enum(["imagem", "carrossel", "video"]),
  responsavel_id: z.string().uuid().nullable().optional(),
  // O POST EXTRA COM AS ETAPAS DELE (pedido do usuário).
  etapas: z
    .array(
      z.object({
        titulo: z.string().trim().min(1, "Dê um nome a cada etapa.").max(120),
        responsavel_id: z.string().uuid().nullable(),
        prazo: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .nullable(),
      }),
    )
    .optional()
    .default([]),
  pasta_entrega: z
    .string()
    .trim()
    .url("Cole o endereço da pasta de entrega.")
    .nullable()
    .optional(),
});

export async function abrirPost(dados: unknown): Promise<Resultado<string>> {
  return executarAcao("abrirPost", async () => {
    const sessao = await exigirSocialNaAcao();

    const validacao = esquemaDeAbertura.safeParse(dados);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "abrirPost",
          validacao.error,
          dados,
          "Confira o post.",
          ROTULOS,
        ),
      );
    }
    const entrada = validacao.data;

    const supabase = await criarClienteServidor();
    // O DONO DO POST É O ATENDIMENTO DA CONTA, fixo (pedido do usuário).

    // O POST EXTRA É UMA SUBTAREFA DENTRO DA DEMANDA DO MÊS (0233) — pedido do
    // usuário. Ele NÃO entra na corrente do mês (`social_task_id` fica vazio):
    // entrar reabria as fases do mês e deixava tarefas atrasadas, porque cada
    // fase passava a esperar a peça nova. Quando a conta tem o mês da
    // publicação aberto, as etapas do extra nascem como um grupo dentro da
    // demanda daquele mês, com datas a definir; o aval e o envio são só dele.
    // Sem mês aberto, elas viram uma task avulsa, como antes.
    let mesDoExtra: string | null = null;
    if (entrada.data_publicacao) {
      const { data: meses } = await supabase
        .from("tasks")
        .select("id, vertente_id")
        .eq("client_id", entrada.client_id)
        .eq("social_do_mes", `${entrada.data_publicacao.slice(0, 7)}-01`)
        .order("created_at")
        .limit(5);
      mesDoExtra =
        (meses ?? []).find((m) => m.vertente_id === null)?.id ??
        meses?.[0]?.id ??
        null;
    }

    const { data, error } = await supabase
      .from("posts")
      .insert({
        client_id: entrada.client_id,
        tema: entrada.tema,
        data_publicacao: entrada.data_publicacao,
        horario: entrada.horario || null,
        plataformas: entrada.plataformas,
        formato: entrada.formato || null,
        midia: entrada.midia,
        // EM BRANCO, e não com o atendimento da conta — pedido do usuário: "sem
        // marcar ninguém o hub já está preenchendo sozinho; quero que deixe em
        // branco e permita que eu marque depois".
        responsavel_id: null,
        criado_por: sessao.usuarioId,
      })
      .select("id")
      .maybeSingle();

    if (error) return falha(error.message);
    if (!data)
      return falha(
        "O banco recusou. Abrir post é do desenvolvedor ou do sócio.",
      );

    const etapas = entrada.etapas.filter((e) => e.titulo);

    // DENTRO DO MÊS: um grupo "Post extra · tema" com as etapas embaixo.
    if (etapas.length > 0 && mesDoExtra) {
      const { data: ultima } = await supabase
        .from("subtasks")
        .select("ordem")
        .eq("task_id", mesDoExtra)
        .is("parent_id", null)
        .order("ordem", { ascending: false })
        .limit(1);
      const { data: grupo, error: erroDoGrupo } = await supabase
        .from("subtasks")
        .insert({
          task_id: mesDoExtra,
          titulo: `Post extra · ${entrada.tema}`,
          ordem: (ultima?.[0]?.ordem ?? 0) + 1,
        })
        .select("id");
      if (erroDoGrupo || !grupo || grupo.length === 0) {
        revalidar();
        return falha(
          `O post foi aberto, mas as etapas dele não entraram no mês: ${erroDoGrupo?.message ?? "o banco recusou"}`,
        );
      }
      const { data: filhas, error: erroDasFilhas } = await supabase
        .from("subtasks")
        .insert(
          etapas.map((e, i) => ({
            task_id: mesDoExtra,
            parent_id: grupo[0].id,
            titulo: e.titulo,
            responsavel_id: e.responsavel_id,
            prazo: e.prazo,
            ordem: i + 1,
          })),
        )
        .select("id");
      await supabase
        .from("posts")
        .update({ task_extra_id: mesDoExtra, etapa_extra_id: grupo[0].id })
        .eq("id", data.id)
        .select("id");
      revalidatePath("/painel/minhas-tasks");
      revalidatePath("/painel/gestao-tasks");
      revalidar();
      if (erroDasFilhas || !filhas || filhas.length === 0) {
        return falha(
          `O post foi aberto e entrou no mês, mas as etapas dele não foram criadas: ${erroDasFilhas?.message ?? "o banco recusou"}`,
        );
      }
      return sucesso(
        "Post aberto. Ele entrou como uma subtarefa no social do mês, com as datas a definir.",
        data.id,
      );
    }

    // SEM MÊS ABERTO: as etapas viram uma demanda avulsa — nasce rascunho,
    // ganha as etapas e então é publicada, que é quando o banco cobra o mínimo.
    // A TASK DO POST EXTRA NASCE SEMPRE que há etapas, mesmo sem ninguém
    // marcado e sem prazo: antes, deixar tudo em branco fazia o post nascer
    // sem a task individual dele.
    if (etapas.length > 0) {
      const { data: demanda, error: erroDemanda } = await supabase
        .from("tasks")
        .insert({
          client_id: entrada.client_id,
          titulo: `Post extra · ${entrada.tema}`,
          link_entrega: entrada.pasta_entrega ?? null,
          briefing_texto: `Post avulso fora do mês de social: /painel/social-media?post=${data.id}`,
          criado_por: sessao.usuarioId,
        })
        .select("id")
        .maybeSingle();
      if (erroDemanda || !demanda) {
        revalidar();
        return falha(
          `O post foi aberto, mas a task das etapas não: ${erroDemanda?.message ?? "recusada"}`,
        );
      }
      const { error: erroEtapas } = await supabase.from("subtasks").insert(
        etapas.map((e, i) => ({
          task_id: demanda.id,
          titulo: e.titulo,
          responsavel_id: e.responsavel_id,
          prazo: e.prazo,
          ordem: i + 1,
        })),
      );
      const { error: erroPublicar } = erroEtapas
        ? { error: erroEtapas }
        : await supabase
            .from("tasks")
            .update({ publicada_em: new Date().toISOString() })
            .eq("id", demanda.id)
            .select("id");
      // O POST APONTA PARA A TASK DAS ETAPAS DELE (0212).
      await supabase
        .from("posts")
        .update({ task_extra_id: demanda.id })
        .eq("id", data.id)
        .select("id");
      if (erroPublicar) {
        revalidar();
        return falha(
          `O post foi aberto e a task ficou como rascunho: ${erroPublicar.message}`,
        );
      }
      revalidatePath("/painel/minhas-tasks");
      revalidatePath("/painel/gestao-tasks");
    }

    revalidar();
    return sucesso("Post aberto. Marque as pessoas quando quiser.", data.id);
  });
}

const esquemaDeEdicao = z.object({
  tema: z.string().trim().min(2).optional(),
  legenda: z.string().nullable().optional(),
  // A PAUTA ENTRA AQUI E NÃO NUMA ACTION PRÓPRIA (0046): ela é conteúdo do
  // card, como a legenda, e quem a escreve é quem pegou a primeira etapa. Uma
  // action só para ela daria dois caminhos de gravação para dois campos que
  // salvam do mesmo jeito, na mesma tela, com o mesmo `debounce`.
  pauta: z.string().nullable().optional(),
  // A COPY (0215): o texto que vai na arte.
  copy: z.string().nullable().optional(),
  formato: z.string().trim().nullable().optional(),
  midia: z.enum(["imagem", "carrossel", "video"]).optional(),
  video_url: z
    .string()
    .trim()
    .regex(
      /^https?:\/\//i,
      "O link do vídeo precisa começar com http:// ou https://.",
    )
    .nullable()
    .optional(),
  plataformas: z
    .array(
      z.enum([
        "instagram",
        "facebook",
        "linkedin",
        "tiktok",
        "youtube",
        "twitter",
        "pinterest",
      ]),
    )
    .min(1, "Escolha ao menos uma rede.")
    .optional(),
  horario: z.string().nullable().optional(),
  // A CAMPANHA DO POST (0203): rótulo livre, vazio vira nulo.
  campanha_rotulo: z
    .string()
    .trim()
    .max(80, "Nome de campanha com até 80 caracteres.")
    .transform((v) => v || null)
    .nullable()
    .optional(),
  // A DATA PASSA POR AQUI DESDE A 0044, e o comentário abaixo mudou junto: a
  // `posts_protege_colunas` deixou de recusá-la, porque quem produz é quem
  // decide quando o post vai ao ar. Cliente e responsável continuam de fora.
  data_publicacao: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha uma data válida.")
    .nullable()
    .optional(),
  status: z
    .enum([
      "aguardando_informacoes",
      "em_producao",
      "em_aprovacao",
      "ajustes",
      "aprovado",
      "rejeitado",
      "stand_by",
    ])
    .optional(),
});

export async function editarPost(
  id: string,
  dados: unknown,
): Promise<Resultado> {
  return executarAcao("editarPost", async () => {
    await exigirEquipeNaAcao();

    const validacao = esquemaDeEdicao.safeParse(dados);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "editarPost",
          validacao.error,
          dados,
          "Confira os campos.",
          ROTULOS,
        ),
      );
    }

    const supabase = await criarClienteServidor();
    // `.select()` porque o RLS pode barrar: sem ele, um update recusado volta
    // sem erro e sem linha, e a tela diz "salvo" a toa.
    const { data, error } = await supabase
      .from("posts")
      .update(validacao.data)
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) return falha(error.message);
    if (!data) {
      return falha(
        "O banco recusou. Este post está com outra pessoa — só quem recebeu edita.",
      );
    }

    revalidar();
    return sucesso("Salvo.");
  });
}

const esquemaDeVersao = z.object({
  arquivos: z
    .array(
      z.object({
        url: z.string().min(1),
        thumbnail_url: z.string().nullable().optional(),
        nome: z.string().nullable().optional(),
      }),
    )
    .default([]),
  arte_url: z.string().nullable().optional(),
  thumbnail_url: z.string().nullable().optional(),
  video_url: z.string().nullable().optional(),
  // O VÍDEO DENTRO DO FULL HUB (0120) — caminho no bucket, não endereço. O
  // par dele é `video_url`, que continua sendo o link de fora: são duas
  // colunas porque o `check` `posts_video_url_http` cobra `^https?://`.
  video_caminho: z.string().nullable().optional(),
  legenda: z.string().nullable().optional(),
  notas_mudanca: z.string().trim().nullable().optional(),
});

export async function gravarVersao(
  postId: string,
  dados: unknown,
): Promise<Resultado> {
  return executarAcao("gravarVersao", async () => {
    const sessao = await exigirEquipeNaAcao();

    const validacao = esquemaDeVersao.safeParse(dados);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "gravarVersao",
          validacao.error,
          dados,
          "Confira os arquivos.",
          ROTULOS,
        ),
      );
    }
    const entrada = validacao.data;

    if (
      entrada.arquivos.length === 0 &&
      !entrada.arte_url &&
      !entrada.video_url &&
      !entrada.video_caminho &&
      entrada.legenda === undefined
    ) {
      return falha("Não há nada de novo nesta versão.");
    }

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("post_versions")
      .insert({
        post_id: postId,
        arquivos: entrada.arquivos as ArquivoDaVersao[],
        arte_url: entrada.arte_url ?? null,
        thumbnail_url: entrada.thumbnail_url ?? null,
        video_url: entrada.video_url ?? null,
        video_caminho: entrada.video_caminho ?? null,
        legenda: entrada.legenda ?? null,
        notas_mudanca: entrada.notas_mudanca || null,
        criado_por: sessao.usuarioId,
      })
      .select("numero_versao")
      .maybeSingle();

    if (error) return falha(error.message);
    if (!data) return falha("O banco recusou a versão.");

    revalidar();
    return sucesso(`Versão ${data.numero_versao} gravada.`);
  });
}

/**
 * Pedir o aval interno. **É de quem produziu**, e o banco confere: depois da
 * 0042 quem produziu é o `responsavel_id`, não quem abriu o briefing.
 */
/**
 * O NÚMERO DA PRÓXIMA RODADA de um post, por escopo.
 *
 * Era sempre a versão da arte — e o banco não aceita duas rodadas do mesmo
 * escopo com o mesmo número. O post que já tinha ido naquela versão (voltou de
 * ajuste sem arte nova, ou foi enviado de novo) levava *"duplicate key value
 * violates unique constraint approval_rounds_conteudo_rodada_key"* na cara de
 * quem clicava. Agora é a versão, ou o número seguinte ao último usado, o que
 * for maior: nunca repete, e continua valendo como aval desta versão.
 */
async function numeroDaRodada(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  postId: string,
  escopo: "interna" | "cliente",
  versao: number,
): Promise<number> {
  const { data } = await supabase
    .from("approval_rounds")
    .select("numero_rodada")
    .eq("content_type", "post")
    .eq("content_id", postId)
    .eq("escopo", escopo)
    .order("numero_rodada", { ascending: false })
    .limit(1);
  return Math.max(versao, (data?.[0]?.numero_rodada ?? 0) + 1);
}

/** Já existe uma rodada ABERTA deste escopo para o post? */
async function rodadaAberta(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  postId: string,
  escopo: "interna" | "cliente",
): Promise<boolean> {
  const { data } = await supabase
    .from("approval_rounds")
    .select("id")
    .eq("content_type", "post")
    .eq("content_id", postId)
    .eq("escopo", escopo)
    .eq("status", "pendente")
    .limit(1);
  return (data ?? []).length > 0;
}

export async function pedirAvalInterno(postId: string): Promise<Resultado> {
  return executarAcao("pedirAvalInterno", async () => {
    const sessao = await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { data: post } = await supabase
      .from("posts")
      .select("versao_atual")
      .eq("id", postId)
      .maybeSingle();
    if (!post) return falha("Post não encontrado.");

    if (await rodadaAberta(supabase, postId, "interna")) {
      return falha("O aval interno deste post já foi pedido e está esperando decisão.");
    }

    const { error } = await supabase.from("approval_rounds").insert({
      content_type: "post",
      content_id: postId,
      numero_rodada: await numeroDaRodada(supabase, postId, "interna", post.versao_atual),
      escopo: "interna",
      solicitado_por: sessao.usuarioId,
      status: "pendente",
    });

    if (error) return falha(error.message);

    revalidar();
    revalidatePath("/painel/gestao-tasks");
    return sucesso(
      "Enviado para o aval interno. A gestão decide e depois manda ao cliente.",
    );
  });
}

export async function enviarAoCliente(
  postId: string,
  envio: unknown,
): Promise<Resultado> {
  return executarAcao("enviarAoCliente", async () => {
    // Do atendimento (que inclui a gestão) desde a 0230.
    const sessao = await exigirAtendimentoNaAcao();

    // QUEM RECEBE VEM COM O ENVIO (0128), e a frase portuguesa sai daqui: a
    // trava que vale e `validar_nova_rodada`, no banco, e a recusa dela chega
    // pronta -- este esquema existe para a pessoa nao precisar clicar para
    // descobrir que esqueceu de escolher.
    const validacao = esquemaDeEnvio.safeParse(envio);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "enviarAoCliente",
          validacao.error,
          envio,
          "Confira o envio.",
          ROTULOS_DO_ENVIO,
        ),
      );
    }

    const supabase = await criarClienteServidor();

    const { data: post } = await supabase
      .from("posts")
      .select("versao_atual, responsavel_id, client_id, tema")
      .eq("id", postId)
      .maybeSingle();
    if (!post) return falha("Post não encontrado.");

    if (await rodadaAberta(supabase, postId, "cliente")) {
      return falha("Este post já está com o cliente, esperando a decisão dele.");
    }

    const { data: rodada, error } = await supabase
      .from("approval_rounds")
      .insert({
        content_type: "post",
        content_id: postId,
        numero_rodada: await numeroDaRodada(supabase, postId, "cliente", post.versao_atual),
        escopo: "cliente",
        solicitado_por: sessao.usuarioId,
        status: "pendente",
        aprovador_id: validacao.data.aprovadorIds[0],
        mensagem: validacao.data.mensagem,
      })
      .select("id")
      .single();

    if (error || !rodada)
      return falha(error?.message ?? "Não foi possível enviar.");

    // OS OUTROS APROVADORES ENTRAM DEPOIS, e um aviso no lugar de uma recusa:
    // o post já está no portal do cliente.
    const avisoDosOutros = await gravarOsOutrosAprovadores(
      supabase,
      rodada.id,
      validacao.data.aprovadorIds,
    );

    despacharEmail(
      await clientesQueQueremReceber(post.client_id, "novo_conteudo"),
      materialParaAprovar({
        titulo: post.tema,
        oQueE: "um post",
        rota: `/portal/social-media/${postId}`,
      }),
    );

    revalidar();
    return sucesso(
      avisoDosOutros ?? "Enviado. O cliente já vê o post no portal dele.",
    );
  });
}

async function enviarExtrasDoMes(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  taskId: string,
  loteId: string | null,
  aprovadorIds: string[],
): Promise<number> {
  const extras = await extrasDoMes(supabase, taskId);
  if (!extras.length) return 0;
  const { data: rodadas } = await supabase
    .from("approval_rounds")
    .select("content_id, escopo, status, numero_rodada")
    .eq("content_type", "post")
    .in("content_id", extras.map((e) => e.id));
  const user = await obterUsuario();
  if (!user) return 0;
  let enviados = 0;
  for (const e of extras) {
    const dele = (rodadas ?? []).filter((r) => r.content_id === e.id);
    const comAval = dele.some(
      (r) =>
        r.escopo === "interna" &&
        r.status === "aprovada" &&
        r.numero_rodada >= e.versao_atual,
    );
    const jaComCliente = dele.some(
      (r) =>
        r.escopo === "cliente" &&
        (r.status === "pendente" ||
          (r.status === "aprovada" && r.numero_rodada >= e.versao_atual)),
    );
    if (!comAval || jaComCliente) continue;
    const { error } = await supabase.from("approval_rounds").insert({
      content_type: "post",
      content_id: e.id,
      numero_rodada: await numeroDaRodada(supabase, e.id, "cliente", e.versao_atual),
      escopo: "cliente",
      solicitado_por: user.id,
      status: "pendente",
      aprovador_id: aprovadorIds[0] ?? null,
      lote_id: loteId,
    });
    if (!error) enviados += 1;
  }
  return enviados;
}

export async function enviarMesAoCliente(
  taskId: string,
  etapaId: string,
  recado: string | null | undefined,
  aprovadorIds: unknown,
): Promise<Resultado<number>> {
  return executarAcao("enviarMesAoCliente", async () => {
    await exigirEquipeNaAcao();

    const validacao = z.array(z.string().uuid()).safeParse(aprovadorIds);
    if (!validacao.success) {
      return falha("Escolha quem vai aprovar este mês.");
    }

    const supabase = await criarClienteServidor();

    const { data, error } = await supabase.rpc("enviar_mes_ao_cliente", {
      p_task_id: taskId,
      p_etapa_id: etapaId,
      p_recado: recado?.trim() || null,
      p_aprovador: validacao.data[0] ?? null,
    });

    // OS POSTS EXTRAS DO MÊS VÃO JUNTO: cada um que já tem o aval interno da
    // versão atual e não está com o cliente entra no mesmo lote.
    const extrasEnviados = await enviarExtrasDoMes(
      supabase,
      taskId,
      data?.lote_id ?? null,
      validacao.data,
    );
    if (error && extrasEnviados > 0) {
      revalidar();
      return sucesso(
        `${extrasEnviados} ${extrasEnviados === 1 ? "post extra foi" : "posts extras foram"} ao cliente. O mês em si não: ${error.message}`,
        extrasEnviados,
      );
    }

    if (error) {
      // O `hint` É METADE DA RECUSA, e aqui mais que em qualquer outro lugar
      // deste módulo: a recusa NOMEIA as peças que faltam, e a dica diz o que
      // fazer com elas. É a concatenação de `atualizarTask`, pela razão da
      // 0023 — dizer QUAIS é a diferença entre uma recusa e uma instrução.
      return falha([error.message, error.hint].filter(Boolean).join(" "));
    }

    const enviadas = (data?.pecas ?? 0) + extrasEnviados;

    // O E-MAIL FALA DO MÊS, e não de uma peça. Um por peça seria dezoito
    // mensagens sobre o mesmo envio, e a pessoa pararia de abrir a segunda.
    const { data: demanda } = await supabase
      .from("tasks")
      .select("client_id, social_do_mes")
      .eq("id", taskId)
      .maybeSingle();

    if (demanda?.client_id) {
      despacharEmail(
        await clientesQueQueremReceber(demanda.client_id, "novo_conteudo"),
        materialParaAprovar({
          titulo: `${enviadas} ${enviadas === 1 ? "material" : "materiais"} para a sua aprovação`,
          oQueE: "o social do mês",
          rota: demanda.social_do_mes
            ? `/portal/social-media?mes=${demanda.social_do_mes.slice(0, 7)}`
            : "/portal/social-media",
        }),
      );
    }

    const avisoDosOutros = data?.lote_id
      ? await gravarOsOutrosAprovadoresDoLote(
          supabase,
          data.lote_id,
          validacao.data,
        )
      : null;

    revalidar();
    revalidatePath("/painel/gestao-tasks");
    return sucesso(
      avisoDosOutros ??
        (enviadas === 1
          ? "Enviado. O cliente já vê o material no portal dele."
          : `Enviadas ${enviadas} peças. O cliente já vê o mês no portal dele.`),
      enviadas,
    );
  });
}

/** Excluir. Desde a 0258 é de qualquer pessoa da equipe (`posts_delete`). */
export async function excluirPost(id: string): Promise<Resultado> {
  return executarAcao("excluirPost", async () => {
    await exigirEquipeNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("posts")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) return falha(error.message);
    if (!data)
      return falha(
        "O banco recusou. O post pode já ter sido excluído por outra pessoa.",
      );

    revalidar();
    return sucesso("Post excluído.");
  });
}

/** Ocultar a pauta (0258): sai da lista e do calendário, sem apagar nada. */
export async function ocultarPost(
  id: string,
  oculto: boolean,
): Promise<Resultado> {
  return executarAcao("ocultarPost", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("posts")
      .update({ oculto })
      .eq("id", id)
      .select("id");
    if (error) return falha(error.message);
    if (!data?.length) return falha("O banco recusou ocultar este post.");
    revalidar();
    return sucesso(
      oculto
        ? "Pauta oculta. Ela volta pelo filtro \"Ocultos\"."
        : "Pauta de volta à lista.",
    );
  });
}

/* ==========================================================================
 * A CORRENTE (0045)
 * ========================================================================== */

const esquemaDoMes = z.object({
  client_id: z.string().uuid("Escolha o cliente."),
  // A VERTENTE (0200): uma conta com vertentes tem um social por vertente no
  // mesmo mês. Nula é o social único da conta sem vertente.
  vertente_id: z.string().uuid().nullable().optional(),
  mes: z.string().regex(/^\d{4}-\d{2}$/, "Escolha o mês."),
  // AS LINHAS DE COMBINAÇÃO (0082), e não mais um número por rede: um objeto
  // `{rede: n}` não sabe dizer "doze no Instagram JUNTO com o Facebook",
  // porque a chave é uma rede só. O `min(1)` em `redes` repete o
  // `posts_plataformas_nao_vazia` do banco — as duas pontas da regra.
  quantidades: z
    .array(
      z.object({
        redes: z
          .array(
            z.enum([
              "instagram",
              "facebook",
              "linkedin",
              "tiktok",
              "youtube",
              "twitter",
              "pinterest",
            ]),
          )
          .min(1, "Escolha ao menos uma rede em cada linha."),
        quantidade: z.number().int().min(0).max(60),
      }),
    )
    .min(1, "Escolha quantos posts abrir."),
  responsaveis: z.record(z.string(), z.string().uuid().nullable()),
  prazos: z
    .record(
      z.string(),
      z.object({
        inicio: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha o início de cada etapa.")
          .or(z.literal(""))
          .optional(),
        fim: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha o fim de cada etapa.")
          .or(z.literal(""))
          .optional(),
      }),
    )
    .optional(),
  link_entrega: z
    .string()
    .trim()
    .url("A pasta precisa ser um endereço.")
    .optional(),
  flow_id: z.string().uuid().nullable().optional(),
});

export async function abrirMesDeSocial(
  dados: unknown,
): Promise<Resultado<number>> {
  return executarAcao("abrirMesDeSocial", async () => {
    await exigirSocialNaAcao();

    const lido = esquemaDoMes.safeParse(dados);
    if (!lido.success) {
      return falha(
        recusaDeValidacao(
          "abrirMesDeSocial",
          lido.error,
          dados,
          "Confira o mês.",
          ROTULOS,
        ),
      );
    }

    const supabase = await criarClienteServidor();

    // Só as funções com nome escolhido viajam. Mandar `{"Design": null}` faria
    // o `coalesce` do banco gravar nulo por cima de nada — inofensivo, mas o
    // mapa passa a dizer que alguém escolheu "ninguém", que é outra coisa.
    const responsaveis: Record<string, string> = {};
    for (const [funcao, quem] of Object.entries(lido.data.responsaveis)) {
      if (quem) responsaveis[funcao] = quem;
    }

    const prazos: Record<string, { inicio?: string; fim?: string }> = {};
    for (const [etapa, par] of Object.entries(lido.data.prazos ?? {})) {
      const inicio = (par?.inicio ?? "").trim();
      const fim = (par?.fim ?? "").trim();
      if (inicio.length === 0 && fim.length === 0) continue;
      prazos[etapa] = {
        ...(inicio.length > 0 ? { inicio } : {}),
        ...(fim.length > 0 ? { fim } : {}),
      };
    }

    const { data, error } = await supabase.rpc("abrir_mes_de_social", {
      p_client_id: lido.data.client_id,
      p_mes: lido.data.mes,
      p_quantidades: lido.data.quantidades,
      p_responsavel_id: null,
      p_responsaveis: responsaveis,
      p_prazos: prazos,
      p_link_entrega: lido.data.link_entrega ?? null,
      p_flow_id: lido.data.flow_id ?? null,
      p_vertente_id: lido.data.vertente_id ?? null,
    });

    if (error) {
      // O `hint` do Postgres é metade da recusa: "o limite é 60" manda a pessoa
      // adivinhar, e "abra em duas vezes" é a instrução.
      return falha([error.message, error.hint].filter(Boolean).join(" "));
    }

    revalidar();
    const quantos = Number(data ?? 0);
    // A FRASE DIZ QUE NASCEU UMA DEMANDA, e não só quantos posts. Quem abre o
    // mês não está pensando em Gestão de Tasks, e vai encontrar a demanda lá
    // no dia seguinte sem saber de onde ela veio.
    return sucesso(
      quantos === 1
        ? "1 post aberto, sem data, na demanda do mês."
        : `${quantos} posts abertos, sem data, na demanda do mês.`,
      quantos,
    );
  });
}

/**
 * MAIS UM POST NO MÊS JÁ ABERTO (pedido do usuário): a Social Media acrescenta
 * um post à corrente do mês sem reabrir o mês. É a mesma `abrir_mes_de_social`,
 * que soma posts a cada chamada e confere `abre_social()` no banco.
 */
export async function adicionarPostAoMes(
  taskId: string,
): Promise<Resultado<number>> {
  return executarAcao("adicionarPostAoMes", async () => {
    await exigirSocialNaAcao();
    const supabase = await criarClienteServidor();

    const { data: linhas, error: erroDoMes } = await supabase
      .from("tasks")
      .select("client_id, social_do_mes, vertente_id")
      .eq("id", taskId)
      .limit(1);
    if (erroDoMes) return falha(erroDoMes.message);
    const mes = linhas?.[0];
    if (!mes?.client_id || !mes.social_do_mes) {
      return falha("Esse mês de social não existe.");
    }

    const { error } = await supabase.rpc("abrir_mes_de_social", {
      p_client_id: mes.client_id,
      p_mes: mes.social_do_mes.slice(0, 7),
      p_quantidades: [{ redes: ["instagram", "facebook"], quantidade: 1 }],
      p_responsavel_id: null,
      p_responsaveis: {},
      p_prazos: {},
      p_link_entrega: null,
      p_flow_id: null,
      p_vertente_id: mes.vertente_id ?? null,
    });
    if (error) {
      return falha([error.message, error.hint].filter(Boolean).join(" "));
    }

    revalidar();
    return sucesso(
      "Mais um post no mês, sem data. Abra-o para preencher o tema e a data.",
      1,
    );
  });
}

export async function marcarPostNaEtapa(
  postId: string,
  etapaId: string,
  concluido: boolean,
): Promise<Resultado> {
  return executarAcao("marcarPostNaEtapa", async () => {
    await exigirEquipeNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("post_etapa_progresso")
      .update({ concluido })
      .eq("post_id", postId)
      .eq("subtask_id", etapaId)
      .select("id");

    if (error)
      return falha([error.message, error.hint].filter(Boolean).join(" "));
    if (!data || data.length === 0) {
      return falha(
        "Esta etapa não é sua, e marcar a etapa de outra pessoa é da gestão.",
      );
    }

    // TERMINOU O LAYOUT DESTE POST (a última fase de produção antes do envio):
    // o aval interno é pedido sozinho — pedido do usuário.
    let avisoDoAval = "";
    if (concluido) {
      const { data: estaEtapa } = await supabase
        .from("subtasks")
        .select("task_id, ordem, social_papel")
        .eq("id", etapaId)
        .limit(1);
      const etapa = estaEtapa?.[0];
      if (etapa?.social_papel === "producao") {
        const { data: seguinte } = await supabase
          .from("subtasks")
          .select("social_papel")
          .eq("task_id", etapa.task_id)
          .not("social_papel", "is", null)
          .gt("ordem", etapa.ordem)
          .order("ordem")
          .limit(1);
        if (seguinte?.[0]?.social_papel === "entrega") {
          const aval = await pedirAvalInterno(postId);
          avisoDoAval = aval.ok
            ? " O aval interno foi pedido."
            : ` O aval interno não foi pedido sozinho: ${aval.error}`;
        }
      }
    }

    revalidar();
    return sucesso(
      concluido ? `Post marcado nesta etapa.${avisoDoAval}` : "Marca desfeita.",
    );
  });
}

const esquemaDaReferencia = z.object({
  url: z
    .string()
    .trim()
    .regex(
      /^https?:\/\//i,
      "O endereço precisa começar com http:// ou https://.",
    ),
  titulo: z.string().trim().nullable().optional(),
});

export async function juntarReferencia(
  postId: string,
  dados: unknown,
): Promise<Resultado> {
  return executarAcao("juntarReferencia", async () => {
    await exigirEquipeNaAcao();

    const validacao = esquemaDaReferencia.safeParse(dados);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "juntarReferencia",
          validacao.error,
          dados,
          "Confira o endereço.",
          ROTULOS,
        ),
      );
    }

    const supabase = await criarClienteServidor();
    const { error } = await supabase.from("post_referencias").insert({
      post_id: postId,
      url: validacao.data.url,
      titulo: validacao.data.titulo || null,
    });

    if (error)
      return falha([error.message, error.hint].filter(Boolean).join(" "));

    revalidar();
    return sucesso("Referência adicionada.");
  });
}

export async function apagarReferencia(id: string): Promise<Resultado> {
  return executarAcao("apagarReferencia", async () => {
    await exigirEquipeNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("post_referencias")
      .delete()
      .eq("id", id)
      .select("id");

    if (error)
      return falha([error.message, error.hint].filter(Boolean).join(" "));
    if (!data || data.length === 0) {
      return falha(
        "Esta referência é de outra pessoa, e só a gestão apaga a dos outros.",
      );
    }

    revalidar();
    return sucesso("Referência removida.");
  });
}

export async function removerArquivoDaVersao(
  postId: string,
  /** O índice do slide, ou `null` para a arte única. */
  indice: number | null,
): Promise<Resultado> {
  return executarAcao("removerArquivoDaVersao", async () => {
    const sessao = await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { data: post } = await supabase
      .from("posts")
      .select("versao_atual")
      .eq("id", postId)
      .maybeSingle();
    if (!post) return falha("Post não encontrado.");

    const { data: versao } = await supabase
      .from("post_versions")
      .select("arquivos, arte_url, thumbnail_url")
      .eq("post_id", postId)
      .order("numero_versao", { ascending: false })
      .limit(1)
      .maybeSingle();

    const atuais = ((versao?.arquivos ?? []) as ArquivoDaVersao[]).slice();

    // A ARTE ÚNICA E O SLIDE SÃO O MESMO CAMINHO quando sobra zero: os dois
    // gravam uma versão que diz "não há mais material". O que muda é a frase
    // do histórico, porque é ela que alguém vai ler daqui a três semanas.
    let restantes: ArquivoDaVersao[] = [];
    let nota = "Arte removida";

    if (indice !== null) {
      if (indice < 0 || indice >= atuais.length) {
        return falha("Este slide não existe mais — recarregue a tela.");
      }
      nota = `Slide ${indice + 1} de ${atuais.length} removido`;
      restantes = atuais.filter((_, i) => i !== indice);
    }

    const { data, error } = await supabase
      .from("post_versions")
      .insert({
        post_id: postId,
        arquivos: restantes,
        // O SINAL SÓ VAI QUANDO NÃO SOBROU NADA. Removendo o slide 3 de 5, a
        // versão nova tem quatro arquivos e a capa sai do primeiro deles —
        // mandar o sinal aqui apagaria a capa de um carrossel que ainda tem
        // arte.
        removeu_arquivos: restantes.length === 0,
        notas_mudanca: nota,
        criado_por: sessao.usuarioId,
      })
      .select("numero_versao")
      .maybeSingle();

    if (error)
      return falha([error.message, error.hint].filter(Boolean).join(" "));
    if (!data) {
      return falha("Não foi possível gravar a remoção — este post não é seu.");
    }

    revalidar();
    return sucesso(`${nota}. Ficou na versão ${data.numero_versao}.`);
  });
}

/**
 * TROCA UM SLIDE SÓ, NO MESMO LUGAR — pedido do usuário: "às vezes mudamos só
 * um slide do carrossel, sem mudar a ordem". Antes era remover o slide e subir
 * o carrossel inteiro de novo, na ordem certa.
 *
 * Como toda mudança de arte, vira uma VERSÃO nova: os outros slides seguem os
 * mesmos, na mesma posição, e a anterior fica no histórico com o arquivo que
 * saiu.
 */
export async function substituirArquivoDaVersao(
  postId: string,
  indice: number,
  novo: { url: string; nome: string },
): Promise<Resultado> {
  return executarAcao("substituirArquivoDaVersao", async () => {
    const sessao = await exigirEquipeNaAcao();
    if (!novo?.url) return falha("O arquivo novo não chegou. Tente de novo.");

    const supabase = await criarClienteServidor();
    const { data: versoes, error: erroDaVersao } = await supabase
      .from("post_versions")
      .select("arquivos")
      .eq("post_id", postId)
      .order("numero_versao", { ascending: false })
      .limit(1);
    if (erroDaVersao) return falha(erroDaVersao.message);

    const atuais = ((versoes?.[0]?.arquivos ?? []) as ArquivoDaVersao[]).slice();
    // A arte única de um post antigo pode não estar na lista de arquivos da
    // versão: trocar o "slide 0" dela é gravar a arte nova como a única.
    const semLista = atuais.length === 0 && indice === 0;
    if (
      !semLista &&
      (!Number.isInteger(indice) || indice < 0 || indice >= atuais.length)
    ) {
      return falha("Este slide não existe mais — recarregue a tela.");
    }

    const trocados = semLista
      ? [{ url: novo.url, nome: novo.nome } as ArquivoDaVersao]
      : atuais.map((a, i) =>
          i === indice
            ? ({ ...a, url: novo.url, nome: novo.nome } as ArquivoDaVersao)
            : a,
        );
    const nota =
      atuais.length > 1
        ? `Slide ${indice + 1} de ${atuais.length} substituído`
        : "Arte substituída";

    const { data, error } = await supabase
      .from("post_versions")
      .insert({
        post_id: postId,
        arquivos: trocados,
        notas_mudanca: nota,
        criado_por: sessao.usuarioId,
      })
      .select("numero_versao");

    if (error)
      return falha([error.message, error.hint].filter(Boolean).join(" "));
    if (!data || data.length === 0) {
      return falha("O banco recusou a troca. Mexer na arte é da equipe interna.");
    }

    revalidar();
    return sucesso(`${nota}. Ficou na versão ${data[0].numero_versao}.`);
  });
}

export async function criarPastaDoMesDeSocial(
  clienteId: string,
  mes: string,
): Promise<Resultado<string>> {
  return executarAcao("criarPastaDoMesDeSocial", async () => {
    // A MESMA GUARDA DE ABRIR O MÊS, e não `exigirGestorNaAcao`: quem abre o
    // mês é o Atendimento desde a 0046, e uma guarda mais apertada aqui faria
    // a pessoa do Atendimento levar "seu perfil não permite" no botão que
    // existe só para ela conseguir abrir o mês.
    await exigirSocialNaAcao();

    if (!/^\d{4}-\d{2}$/.test(mes)) return falha("Escolha o mês antes.");
    if (!clienteId)
      return falha("Escolha o cliente antes — a pasta nasce dentro da dele.");

    const { url, clienteNasceuAgora } = await pastaDaEntregaDaDemanda(
      clienteId,
      nomeDaPastaDoMes(mes),
    );

    // NADA É GRAVADO AQUI. A demanda do mês ainda não existe, e quem grava o
    // endereço nela é `abrir_mes_de_social()`, na mesma transação em que ela
    // nasce. O que volta é o endereço, para o campo do diálogo.
    return sucesso(
      clienteNasceuAgora
        ? "Pasta do mês criada. O cliente também ganhou a dele, no Drive da agência."
        : "Pasta do mês criada dentro da pasta do cliente.",
      url,
    );
  });
}

export async function oQueVaiComOMes(taskId: string): Promise<
  Resultado<{
    posts: number;
    enviados: number;
    aprovados: number;
    versoes: number;
    /** As fases do mês — cinco num fluxo padrão. */
    etapas: number;
    /** As caixinhas: uma por peça em cada fase. Dezoito posts × cinco = 90. */
    marcacoes: number;
    comentarios: number;
  }>
> {
  return executarAcao("oQueVaiComOMes", async () => {
    await exigirGestorNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("o_que_vai_com_o_mes", {
      p_task_id: taskId,
    });
    if (error) return falha(error.message);

    const linha = data?.[0];
    if (!linha) return falha("Esta demanda não é um mês de social.");
    return sucesso("", linha);
  });
}

export async function apagarMesDeSocial(taskId: string): Promise<Resultado> {
  return executarAcao("apagarMesDeSocial", async () => {
    await exigirGestorNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("apagar_mes_de_social", {
      p_task_id: taskId,
    });
    if (error)
      return falha([error.message, error.hint].filter(Boolean).join(" "));

    revalidatePath(ROTA);
    revalidatePath("/painel/gestao-tasks");
    await anunciar("task");
    return sucesso(`Mês apagado, com ${data ?? 0} post(s).`);
  });
}

export async function limparPostsDoMes(taskId: string): Promise<Resultado> {
  return executarAcao("limparPostsDoMes", async () => {
    await exigirGestorNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("limpar_posts_do_mes", {
      p_task_id: taskId,
    });
    if (error)
      return falha([error.message, error.hint].filter(Boolean).join(" "));

    revalidatePath(ROTA);
    revalidatePath("/painel/gestao-tasks");
    await anunciar("task");
    return sucesso(
      `${data ?? 0} post(s) apagado(s). A demanda e as etapas ficaram.`,
    );
  });
}

export async function registrarMesPorFora(
  taskId: string,
): Promise<Resultado<number>> {
  return executarAcao("registrarMesPorFora", async () => {
    await exigirSocialNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("registrar_mes_por_fora", {
      p_task_id: taskId,
    });

    if (error)
      return falha([error.message, error.hint].filter(Boolean).join(" "));

    revalidatePath(ROTA);
    revalidatePath("/painel/gestao-tasks");
    const feitos = data ?? 0;
    return sucesso(
      feitos === 0
        ? "Nada a registrar: os posts deste mês já estavam aprovados."
        : feitos === 1
          ? "1 post registrado como já publicado. O mês foi concluído."
          : `${feitos} posts registrados como já publicados. O mês foi concluído.`,
      feitos,
    );
  });
}

export async function arquivarMesDeSocial(
  taskId: string,
  arquivar: boolean,
): Promise<Resultado> {
  return executarAcao("arquivarMesDeSocial", async () => {
    await exigirGestorNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("tasks")
      .update({ arquivada_em: arquivar ? new Date().toISOString() : null })
      .eq("id", taskId)
      .select("id")
      .maybeSingle();

    if (error) return falha(error.message);
    if (!data)
      return falha(
        "O banco recusou. Arquivar um mês é do desenvolvedor ou do sócio.",
      );

    revalidatePath(ROTA);
    revalidatePath("/painel/gestao-tasks");
    return sucesso(arquivar ? "Mês arquivado." : "Mês de volta à navegação.");
  });
}

/**
 * Arrastar o post para outro dia no calendário (0198). A equipe já podia
 * trocar a data pelo editor; aqui é o mesmo efeito, pela `remarcar_post`.
 */
export async function remarcarPost(
  postId: string,
  dia: string,
): Promise<Resultado> {
  return executarAcao("remarcarPost", async () => {
    await exigirEquipeNaAcao();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia))
      return falha("Escolha um dia válido.");

    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("remarcar_post", {
      p_post_id: postId,
      p_data: dia,
    });
    if (error) return falha(error.message);

    revalidatePath(ROTA);
    return sucesso(`Post movido para ${dia.slice(8)}/${dia.slice(5, 7)}.`);
  });
}

/**
 * OS POSTS EXTRAS DO MÊS: mesma conta e publicação no mesmo mês. Eles não têm
 * `social_task_id` (são a própria demanda, 0212), então o aval e o envio do mês
 * os incluíam nunca — pedido do usuário: vão junto.
 */
async function extrasDoMes(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  taskId: string,
) {
  const { data: demanda } = await supabase
    .from("tasks")
    .select("client_id, social_do_mes")
    .eq("id", taskId)
    .limit(1);
  const d = demanda?.[0];
  if (!d?.client_id || !d.social_do_mes) return [];
  // O post extra não tem mês (não tem `social_task_id`); o mês dele é o da
  // publicação. Isso só escolhe o que vai junto — o que o cliente vê continua
  // sendo decidido pela rodada.
  const mes = d.social_do_mes.slice(0, 7);
  const { data } = await supabase
    .from("posts")
    .select("id, versao_atual, data_publicacao")
    .eq("client_id", d.client_id)
    // O extra que já nasceu DENTRO do mês vai com os posts do mês; aqui ficam
    // só os avulsos, senão ele seria contado duas vezes.
    .is("social_task_id", null)
    .not("task_extra_id", "is", null);
  return (data ?? [])
    .filter((p) => p.data_publicacao?.slice(0, 7) === mes)
    .map(({ id, versao_atual }) => ({ id, versao_atual }));
}

export async function pedirAvalDoMes(
  taskId: string,
): Promise<Resultado<number>> {
  return executarAcao("pedirAvalDoMes", async () => {
    const sessao = await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { data: posts, error } = await supabase
      .from("posts")
      .select("id, versao_atual")
      .eq("social_task_id", taskId);
    if (error) return falha(error.message);
    posts?.push(...(await extrasDoMes(supabase, taskId)));
    if (!posts?.length) return falha("Este mês não tem posts.");

    const { data: rodadas, error: erroDasRodadas } = await supabase
      .from("approval_rounds")
      .select("content_id, escopo, status, numero_rodada")
      .eq("content_type", "post")
      .in(
        "content_id",
        posts.map((p) => p.id),
      );
    if (erroDasRodadas) return falha(erroDasRodadas.message);

    const pular = new Set<string>();
    for (const r of rodadas ?? []) {
      const post = posts.find((p) => p.id === r.content_id);
      if (!post) continue;
      if (r.status === "pendente") pular.add(r.content_id);
      if (
        r.escopo === "interna" &&
        r.status === "aprovada" &&
        r.numero_rodada >= post.versao_atual
      )
        pular.add(r.content_id);
    }

    let pedidos = 0;
    const recusas: string[] = [];
    for (const post of posts.filter((p) => !pular.has(p.id))) {
      const { error: erroDoPedido } = await supabase
        .from("approval_rounds")
        .insert({
          content_type: "post",
          content_id: post.id,
          numero_rodada: await numeroDaRodada(supabase, post.id, "interna", post.versao_atual),
          escopo: "interna",
          solicitado_por: sessao.usuarioId,
          status: "pendente",
        });
      if (erroDoPedido) recusas.push(erroDoPedido.message);
      else pedidos += 1;
    }

    revalidar();
    revalidatePath("/painel/gestao-tasks");
    if (pedidos === 0) {
      return recusas.length
        ? falha(`Nenhum post foi para o aval: ${recusas[0]}`)
        : falha(
            "Todos os posts já têm o aval pedido, aprovado ou estão com o cliente.",
          );
    }
    return sucesso(
      `${pedidos} ${pedidos === 1 ? "post foi" : "posts foram"} para o aval interno.` +
        (recusas.length
          ? ` ${recusas.length} não ${recusas.length === 1 ? "foi" : "foram"}: ${recusas[0]}`
          : ""),
      pedidos,
    );
  });
}

export async function concluirFaseDoMes(
  etapaId: string,
): Promise<Resultado<number>> {
  return executarAcao("concluirFaseDoMes", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("post_etapa_progresso")
      .update({ concluido: true })
      .eq("subtask_id", etapaId)
      .eq("concluido", false)
      .select("id");

    if (error)
      return falha([error.message, error.hint].filter(Boolean).join(" "));

    revalidar();
    revalidatePath("/painel/minhas-tasks");
    revalidatePath("/painel/gestao-tasks", "layout");
    const n = data?.length ?? 0;
    return sucesso(
      n === 0
        ? "Todos os posts já estavam marcados nesta etapa."
        : `${n} ${n === 1 ? "post marcado" : "posts marcados"}. A etapa foi concluída.`,
      n,
    );
  });
}

/**
 * AGUARDANDO MATERIAL (0244): o post sai da conta das fases do mês, que
 * fecham sem ele, e o resto do social segue. Desmarcar devolve o post à conta.
 */
export async function marcarAguardandoMaterial(
  postId: string,
  aguardando: boolean,
): Promise<Resultado> {
  return executarAcao("marcarAguardandoMaterial", async () => {
    await exigirEquipeNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("posts")
      .update({
        aguardando_material: aguardando,
        aguardando_material_desde: aguardando ? new Date().toISOString() : null,
      })
      .eq("id", postId)
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha("O banco recusou. Este post não existe ou não é seu de mexer.");
    }

    revalidatePath("/painel/social-media");
    revalidatePath("/painel/gestao-tasks");
    return sucesso(
      aguardando
        ? "Post aguardando material. O restante do mês segue sem ele."
        : "O post voltou para a produção do mês.",
    );
  });
}
