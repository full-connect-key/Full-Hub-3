"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  exigirAtendimentoNaAcao,
  exigirGestorNaAcao,
} from "@/lib/acoes/guardas";
import {
  executarAcao,
  falha,
  sucesso,
  type Resultado,
} from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import {
  FRENTES_DA_SOLICITACAO,
  ROTULOS_DE_FRENTE,
  briefingDoPedido,
  briefingRicoDoPedido,
  camposDoRoteiro,
} from "@/lib/dominio/solicitacoes";
import type { SolicitacaoFrente } from "@/lib/supabase/database.types";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTA = "/painel/solicitacoes";
const ROTA_DO_CLIENTE = "/portal/solicitacoes";

function revalidarOsDoisLados(id?: string) {
  revalidatePath(ROTA);
  revalidatePath(ROTA_DO_CLIENTE);
  if (id) {
    revalidatePath(`${ROTA}/${id}`);
    revalidatePath(`${ROTA_DO_CLIENTE}/${id}`);
  }
}

export async function triarSolicitacao(id: string): Promise<Resultado> {
  return executarAcao("triarSolicitacao", async () => {
    await exigirAtendimentoNaAcao("Triar um pedido do cliente");
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("client_requests")
      .update({ status: "em_analise" })
      .eq("id", id)
      .eq("status", "nova")
      .select("id")
      .maybeSingle();

    if (error) return falha(`Não foi possível: ${error.message}`);
    // Zero linhas aqui não é recusa: pode ser um pedido que outra pessoa já
    // pegou enquanto esta tela estava aberta. Avisar de erro por uma coisa que
    // deu certo é a mesma armadilha de `marcarComoLida`.
    if (!data) return sucesso("Este pedido já saiu da fila de novos.");

    revalidarOsDoisLados(id);
    return sucesso("Pedido em análise.");
  });
}

export async function classificarSolicitacao(
  id: string,
  frente: unknown,
): Promise<Resultado> {
  return executarAcao("classificarSolicitacao", async () => {
    await exigirAtendimentoNaAcao("Classificar um pedido do cliente");

    const validacao = z.enum(FRENTES_DA_SOLICITACAO).safeParse(frente);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "classificarSolicitacao",
          validacao.error,
          frente,
          "Escolha Social ou Campanha.",
        ),
      );
    }

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("client_requests")
      .update(
        validacao.data === "social"
          ? { frente: validacao.data, campaign_id: null }
          : { frente: validacao.data },
      )
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) return falha(`Não foi possível classificar: ${error.message}`);
    if (!data)
      return falha("O banco recusou. Classificar é de quem abre demanda.");

    revalidarOsDoisLados(id);
    return sucesso(
      `Pedido classificado como ${ROTULOS_DE_FRENTE[validacao.data]}.`,
    );
  });
}

export async function recusarSolicitacao(
  id: string,
  motivo: unknown,
): Promise<Resultado> {
  return executarAcao("recusarSolicitacao", async () => {
    await exigirAtendimentoNaAcao("Recusar um pedido do cliente");

    const validacao = z
      .string()
      .trim()
      .min(5, "Diga por quê — o cliente vai ler essa frase.")
      .safeParse(motivo);

    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "recusarSolicitacao",
          validacao.error,
          motivo,
          "Informe o motivo.",
        ),
      );
    }

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("client_requests")
      .update({ status: "recusada", motivo_recusa: validacao.data })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) return falha(`Não foi possível recusar: ${error.message}`);
    if (!data)
      return falha("O banco recusou. Triar pedido é de quem abre demanda.");

    revalidarOsDoisLados(id);
    return sucesso("Pedido recusado, e o cliente foi avisado com o motivo.");
  });
}

export async function apagarSolicitacao(id: string): Promise<Resultado> {
  return executarAcao("apagarSolicitacao", async () => {
    await exigirGestorNaAcao();
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("client_requests")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) return falha(`Não foi possível apagar: ${error.message}`);
    if (!data) return falha("O banco recusou. Apagar pedido é da gestão.");

    revalidarOsDoisLados();
    return sucesso("Pedido apagado.");
  });
}

export async function converterEmDemanda(
  id: string,
): Promise<Resultado<string>> {
  return executarAcao("converterEmDemanda", async () => {
    const sessao = await exigirAtendimentoNaAcao(
      "Converter um pedido em demanda",
    );
    const supabase = await criarClienteServidor();

    const { data: pedido, error: erroDoPedido } = await supabase
      .from("client_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (erroDoPedido)
      return falha(`Não foi possível ler o pedido: ${erroDoPedido.message}`);
    if (!pedido) return falha("Este pedido não existe mais.");
    if (pedido.status === "recusada") {
      return falha(
        "Este pedido foi recusado. Reabra a conversa com o cliente antes.",
      );
    }

    const [
      { data: jaExiste },
      { data: empresa },
      { data: tipo },
      { data: padroes },
    ] = await Promise.all([
      supabase.from("tasks").select("id").eq("request_id", id).maybeSingle(),
      supabase
        .from("clients")
        .select("nome_empresa")
        .eq("id", pedido.client_id)
        .maybeSingle(),
      pedido.request_type_id
        ? supabase
            .from("request_types")
            .select("campos_json")
            .eq("id", pedido.request_type_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from("client_flow_defaults")
        .select("pasta_entrega_url")
        .eq("client_id", pedido.client_id)
        .maybeSingle(),
    ]);

    // O ÍNDICE ÚNICO JÁ GARANTE ISTO, e a consulta existe para a frase: sem
    // ela a pessoa levaria a recusa crua do Postgres, com o nome do índice.
    // É a mesma razão de `podeEnviarAoCliente()` no Social — a tela existe
    // para escrever a frase que o banco vai confirmar.
    if (jaExiste) {
      return falha("Este pedido já virou uma demanda.");
    }

    const paraOBriefing = {
      ...pedido,
      empresa: empresa?.nome_empresa ?? null,
    };
    const campos = camposDoRoteiro(tipo?.campos_json);
    const briefing = briefingDoPedido(paraOBriefing, campos);
    const briefingRico = briefingRicoDoPedido(paraOBriefing, campos);

    const { data: task, error } = await supabase
      .from("tasks")
      .insert({
        titulo: pedido.titulo,
        client_id: pedido.client_id,
        briefing_texto: briefing,
        // NULO QUANDO O PEDIDO NÃO TEM DOCUMENTO RICO, e é o que mantém o
        // pedido anterior à 0148 funcionando como antes: a tela cai na frase
        // "Sem briefing." em vez de abrir um documento que só tem as frases
        // da conversão dentro — ele afirmaria um briefing que não existe.
        briefing_rico: briefingRico,
        // A PASTA PADRÃO DA CONTA PREENCHE (0064), e a publicação cobra os
        // três mínimos. Sem ela o rascunho nasce sem pasta, que é estado
        // legítimo — `tasks_publicar_exige_minimo` é quem recusa publicar
        // assim, com a frase certa.
        link_entrega: padroes?.pasta_entrega_url ?? null,
        vertente_id: pedido.vertente_id,
        criado_por: sessao.usuarioId,
        // RASCUNHO. O explícito é o que faz dela um: o default do banco é
        // publicada.
        publicada_em: null,
        request_id: id,
      })
      .select("id")
      .maybeSingle();

    if (error)
      return falha(`Não foi possível abrir a demanda: ${error.message}`);
    if (!task)
      return falha(
        "O banco recusou. Abrir demanda é do Atendimento e da gestão.",
      );

    const { data: anexos } = await supabase
      .from("request_attachments")
      .select("caminho, nome")
      .eq("request_id", id);

    if (anexos && anexos.length > 0) {
      const { error: erroDasReferencias } = await supabase
        .from("task_referencias")
        .insert(
          anexos.map((a) => ({
            task_id: task.id,
            tipo: "arquivo" as const,
            url: a.caminho,
            titulo: a.nome,
            arquivo_nome: a.nome,
            adicionado_por: sessao.usuarioId,
          })),
        );
      // A demanda já existe, e ela é o que importa. Uma referência que não
      // copiou não pode desfazer a conversão — mas também não pode sumir
      // calada: o Atendimento precisa saber que o anexo ficou só no pedido.
      if (erroDasReferencias) {
        console.error("[solicitacao:anexos]", id, erroDasReferencias);
        revalidarOsDoisLados(id);
        return sucesso(
          "Rascunho aberto, mas os anexos não vieram junto — eles continuam no pedido.",
          task.id,
        );
      }
    }

    revalidarOsDoisLados(id);
    revalidatePath("/painel/gestao-tasks");
    return sucesso("Rascunho aberto com o que o cliente escreveu.", task.id);
  });
}
