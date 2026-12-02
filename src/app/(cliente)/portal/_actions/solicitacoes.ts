"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirSessaoNaAcao } from "@/lib/acoes/guardas";
import { exigirCotaDeComentario } from "@/lib/acoes/limite";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { TIPOS_DE_MATERIAL } from "@/lib/dominio/campanhas";
import { FRENTES_DA_SOLICITACAO } from "@/lib/dominio/solicitacoes";
import type { Json } from "@/lib/supabase/database.types";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTA_DO_CLIENTE = "/portal/solicitacoes";
const ROTA_DA_EQUIPE = "/painel/solicitacoes";

function revalidarOsDoisLados(id?: string) {
  revalidatePath(ROTA_DO_CLIENTE);
  revalidatePath(ROTA_DA_EQUIPE);
  if (id) {
    revalidatePath(`${ROTA_DO_CLIENTE}/${id}`);
    revalidatePath(`${ROTA_DA_EQUIPE}/${id}`);
  }
}

const esquemaDoPedido = z.object({
  client_id: z.string().uuid("Escolha a empresa."),
  request_type_id: z.string().uuid().optional().nullable(),
  titulo: z.string().trim().min(3, "Dê um nome ao que você precisa."),
  descricao: z.string().trim().max(4000).optional().nullable(),
  briefing_rico: z.unknown().optional().nullable(),
  campaign_id: z.string().uuid("Escolha uma campanha da lista.").optional().nullable(),
  frente: z.enum(FRENTES_DA_SOLICITACAO).optional().nullable(),
  vertente_id: z.string().uuid("Escolha uma vertente da lista.").optional().nullable(),
  campanha_inicio: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), {
      message: "Data inválida.",
    })
    .optional()
    .nullable(),
  campanha_fim: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), {
      message: "Data inválida.",
    })
    .optional()
    .nullable(),
  composicao: z
    .array(
      z.object({
        tipo: z.enum(TIPOS_DE_MATERIAL),
        quantidade: z.number().int().min(0).max(200),
        formato: z.string().trim().max(120).default(""),
        dimensoes: z.string().trim().max(120).default(""),
      }),
    )
    .optional()
    .nullable(),
  respostas: z.record(z.string(), z.string()).default({}),
  data_desejada: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), { message: "Data inválida." })
    .optional()
    .nullable(),
})
  .refine(
    (v) =>
      !v.campanha_inicio ||
      !v.campanha_fim ||
      v.campanha_fim >= v.campanha_inicio,
    {
      path: ["campanha_fim"],
      message: "O encerramento não pode ser antes do início.",
    },
  );

const ROTULOS = {
  client_id: "empresa",
  titulo: "o que você precisa",
  descricao: "briefing",
  data_desejada: "data desejada",
  campaign_id: "campanha",
  frente: "Social ou Campanha",
  vertente_id: "vertente",
  campanha_inicio: "início da campanha",
  campanha_fim: "encerramento da campanha",
  composicao: "materiais da campanha",
};

export async function abrirSolicitacao(dados: unknown): Promise<Resultado<string>> {
  return executarAcao("abrirSolicitacao", async () => {
    await exigirSessaoNaAcao();

    const validacao = esquemaDoPedido.safeParse(dados);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "abrirSolicitacao",
          validacao.error,
          dados,
          "Confira os campos.",
          ROTULOS,
        ),
      );
    }
    const entrada = validacao.data;

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("client_requests")
      .insert({
        client_id: entrada.client_id,
        request_type_id: entrada.request_type_id || null,
        campaign_id: entrada.campaign_id || null,
        frente: entrada.frente ?? null,
        vertente_id: entrada.vertente_id || null,
        titulo: entrada.titulo,
        descricao: entrada.descricao?.trim() || null,
        briefing_rico: entrada.descricao?.trim()
          ? ((entrada.briefing_rico ?? null) as Json | null)
          : null,
        respostas: entrada.respostas,
        data_desejada: entrada.data_desejada?.trim() || null,
        campanha_inicio: entrada.campanha_inicio?.trim() || null,
        campanha_fim: entrada.campanha_fim?.trim() || null,
        composicao:
          entrada.composicao && entrada.composicao.length > 0
            ? entrada.composicao.filter((l) => l.quantidade > 0)
            : null,
      })
      .select("id")
      .maybeSingle();

    if (error) return falha(`Não foi possível enviar: ${error.message}`);
    if (!data) {
      return falha(
        "O banco recusou. Esta conta pode estar com os pedidos pelo Portal desligados — fale com o seu atendimento.",
      );
    }

    revalidarOsDoisLados();
    return sucesso("Pedido enviado. A gente responde por aqui.", data.id);
  });
}

export async function registrarAnexo(
  requestId: string,
  arquivo: { caminho: string; nome: string; tipo?: string | null; tamanho?: number | null },
): Promise<Resultado> {
  return executarAcao("registrarAnexo", async () => {
    const sessao = await exigirSessaoNaAcao();
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("request_attachments")
      .insert({
        request_id: requestId,
        caminho: arquivo.caminho,
        nome: arquivo.nome,
        tipo: arquivo.tipo ?? null,
        tamanho: arquivo.tamanho ?? null,
        enviado_por: sessao.usuarioId,
      })
      .select("id")
      .maybeSingle();

    // O `hint` do trigger do teto diz o que fazer no lugar; descartá-lo
    // deixaria um "não foi possível" mudo.
    if (error) return falha(`${error.message}${error.hint ? ` ${error.hint}` : ""}`);
    if (!data) return falha("O banco recusou o anexo.");

    revalidarOsDoisLados(requestId);
    return sucesso("Arquivo anexado.");
  });
}

export async function apagarAnexo(id: string, requestId: string): Promise<Resultado> {
  return executarAcao("apagarAnexo", async () => {
    await exigirSessaoNaAcao();
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("request_attachments")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) return falha(`Não foi possível apagar: ${error.message}`);
    if (!data) return falha("Só quem anexou apaga o arquivo.");

    revalidarOsDoisLados(requestId);
    return sucesso("Arquivo removido.");
  });
}

export async function escreverNaSolicitacao(
  requestId: string,
  texto: unknown,
): Promise<Resultado> {
  return executarAcao("escreverNaSolicitacao", async () => {
    const sessao = await exigirSessaoNaAcao();

    const validacao = z
      .string()
      .trim()
      .min(1, "Escreva alguma coisa.")
      .max(4000, "A mensagem ficou longa demais.")
      .safeParse(texto);

    if (!validacao.success) {
      return falha(
        recusaDeValidacao("escreverNaSolicitacao", validacao.error, texto, "Mensagem inválida."),
      );
    }

    await exigirCotaDeComentario(sessao.usuarioId);

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("request_messages")
      .insert({ request_id: requestId, texto: validacao.data })
      .select("id")
      .maybeSingle();

    if (error) return falha(`Não foi possível enviar: ${error.message}`);
    if (!data) return falha("O banco recusou. Esta conversa não é sua.");

    revalidarOsDoisLados(requestId);
    return sucesso("Enviado.");
  });
}
