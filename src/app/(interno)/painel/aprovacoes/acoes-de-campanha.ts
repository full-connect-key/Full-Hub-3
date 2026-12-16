"use server";

import { gravarArquivosDaPeca, levarParaAEtapa } from "@/lib/acoes/ponte-de-arquivos";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  exigirAtendimentoNaAcao,
  exigirGestorNaAcao,
  exigirRotaNaAcao,
} from "@/lib/acoes/guardas";
import {
  executarAcao,
  falha,
  sucesso,
  type Resultado,
} from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import {
  colunasDoConteudo,
  doEntregavel,
  esquemaDeEnvio,
  ROTULOS_DO_ENVIO,
} from "@/lib/aprovacoes/conteudo";
import { gravarOsOutrosAprovadores } from "@/lib/aprovacoes/aprovadores";
import {
  entregaveisDoWorkflow,
  TIPOS_DE_MATERIAL,
  type NoDeModelo,
} from "@/lib/dominio/campanhas";
import { hojeNaAgencia } from "@/lib/dominio/datas";
import { fluxoDoWorkflow } from "@/lib/dados/workflows";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

const ROTA = "/painel/aprovacoes";

const CAMPOS = {
  nome: "nome da campanha",
  clienteId: "cliente",
  dataInicio: "data de início",
  dataFim: "data de encerramento",
};

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha uma data.");
const dataOpcional = z.union([data, z.literal(""), z.null()]).optional();

const esquemaDoItem = z.object({
  nome: z.string().trim().min(1, "Todo item precisa de um nome."),
  prazo: dataOpcional,
  responsavelId: z.string().uuid().nullable().optional(),
  tipo: z.enum(TIPOS_DE_MATERIAL).nullable().optional(),
  /** O nome do tipo escolhido no catálogo da agência (0170), quando há. */
  tipoNome: z.string().trim().max(60).nullable().optional(),
});

const esquemaDoNo = esquemaDoItem.extend({
  filhos: z.array(esquemaDoItem).default([]),
});

const esquemaDaCampanha = z
  .object({
    nome: z.string().trim().min(2, "Dê um nome à campanha."),
    clienteId: z.string().uuid("Escolha o cliente."),
    descricao: z.string().trim().optional(),
    dataInicio: data,
    dataFim: data,
    /** De onde a estrutura saiu. Guardado como procedência, não como regra. */
    templateId: z.string().uuid().nullable().optional(),
    vertenteId: z.string().uuid().nullable().optional(),
    status: z
      .enum(["planejamento", "ativa", "finalizada", "cancelada"])
      .default("ativa"),
    /** A pasta de entrega da Task da campanha. */
    linkEntrega: z.string().trim().optional(),
    /** As OBSERVAÇÕES, em JSON do TipTap — o briefing em prosa da Task. */
    briefing: z.unknown().nullable().optional(),
    composicao: z
      .array(
        z.object({
          tipo: z.enum(TIPOS_DE_MATERIAL),
          formato: z.string().trim().optional(),
          dimensoes: z.string().trim().optional(),
        }),
      )
      .default([]),
    estrutura: z.array(esquemaDoNo).default([]),
    pedidoId: z.string().uuid().optional(),
  })
  .refine((v) => v.dataFim >= v.dataInicio, {
    path: ["dataFim"],
    message: "O encerramento não pode ser antes do início.",
  });

export type NovaCampanha = z.input<typeof esquemaDaCampanha>;

export async function criarCampanha(entrada: NovaCampanha): Promise<Resultado> {
  return executarAcao("criarCampanha", async () => {
    // `exigirAtendimentoNaAcao` E NÃO `exigirRotaNaAcao`: desde a 0054 a rota
    // é de `EQUIPE` — o colaborador entra para subir a arte da peça dele —, e
    // abrir campanha continua sendo de quem abre demanda. A guarda que nomeia
    // a regra sobrevive à mudança de menu; a que depende dele, não.
    await exigirAtendimentoNaAcao();
    await exigirRotaNaAcao(ROTA);

    const validado = esquemaDaCampanha.safeParse(entrada);
    if (!validado.success) {
      return falha(
        recusaDeValidacao(
          "criarCampanha",
          validado.error,
          entrada,
          "Confira os dados da campanha.",
          CAMPOS,
        ),
      );
    }
    const dados = validado.data;

    const supabase = await criarClienteServidor();

    if (dados.pedidoId) {
      const { data: jaExiste } = await supabase
        .from("tasks")
        .select("id")
        .eq("request_id", dados.pedidoId)
        .maybeSingle();

      if (jaExiste) {
        return falha(
          "Este pedido já virou uma demanda. Abra a campanha sem o pedido, ou converta a demanda que existe.",
        );
      }
    }

    const { data, error } = await supabase.rpc("abrir_campanha", {
      p_cliente: dados.clienteId,
      p_nome: dados.nome,
      p_descricao: dados.descricao ?? null,
      p_data_inicio: dados.dataInicio,
      p_data_fim: dados.dataFim,
      p_status: dados.status,
      p_link_entrega: dados.linkEntrega ?? null,
      p_briefing_rico: (dados.briefing ?? null) as Json,
      // O TEXTO PURO É PARA A BUSCA, e sai do próprio JSON: a task guarda os
      // dois desde a 0004 porque o JSON preserva a formatação e o texto é o
      // que um `ilike` consegue varrer.
      p_briefing_texto: textoDoBriefing(dados.briefing),
      p_template: dados.templateId ?? null,
      p_estrutura: dados.estrutura.map((no) => ({
        nome: no.nome,
        prazo: no.prazo || null,
        responsavel: no.responsavelId ?? null,
        tipo: no.tipo ?? null,
        filhos: no.filhos.map((f) => ({
          nome: f.nome,
          prazo: f.prazo || null,
          responsavel: f.responsavelId ?? null,
          // O FILHO MANDA O DELE quando tem; sem isso, `abrir_campanha()`
          // faz ele herdar o do grupo — que é o caso normal de "dez
          // estáticos", onde o tipo foi escolhido uma vez.
          tipo: f.tipo ?? null,
        })),
      })) as unknown as Json,
    });

    if (error) return falha(error.message);
    if (!data) {
      return falha(
        "O banco recusou a criação. Normalmente é o RLS: abrir campanha é da equipe interna.",
      );
    }

    // O TIPO CADASTRADO (0170). `abrir_campanha()` recebe só o enum, então o
    // nome do catálogo é uma segunda escrita, pelo nome da peça dentro DESTA
    // campanha. Se falhar, a campanha já existe: avisa no log e segue — o que
    // se perde é o rótulo, não a peça.
    const comTipoCadastrado = dados.estrutura
      .flatMap((no) => [no, ...no.filhos])
      .filter((item) => item.tipoNome);
    for (const item of comTipoCadastrado) {
      const { error: erroDoTipo } = await supabase
        .from("deliverables")
        .update({ tipo_nome: item.tipoNome })
        .eq("campaign_id", String(data))
        .eq("nome", item.nome)
        .select("id");
      if (erroDoTipo) {
        console.error("[campanha] o tipo cadastrado não foi gravado:", erroDoTipo);
      }
    }

    const naoGravou: string[] = [];

    if (dados.vertenteId) {
      const { error: erroDaVertente } = await supabase
        .from("tasks")
        .update({ vertente_id: dados.vertenteId })
        .eq("id", (await demandaDaCampanha(supabase, data)) ?? "")
        .select("id");

      if (erroDaVertente) {
        console.error(
          "[criarCampanha] a vertente não foi gravada",
          erroDaVertente,
        );
        naoGravou.push("a frente da conta");
      }
    }

    if (dados.pedidoId) {
      const { error: erroDoVinculo } = await supabase
        .from("tasks")
        .update({ request_id: dados.pedidoId })
        .eq("id", (await demandaDaCampanha(supabase, data)) ?? "")
        .select("id");

      if (erroDoVinculo) {
        console.error(
          "[criarCampanha] o vínculo com o pedido não foi gravado",
          erroDoVinculo,
        );
        naoGravou.push("o vínculo com o pedido do cliente");
      }
    }

    const comFormato = dados.composicao.filter(
      (linha) => linha.formato || linha.dimensoes,
    );

    if (comFormato.length > 0) {
      const resultados = await Promise.all(
        comFormato.map((linha) =>
          supabase
            .from("campaign_composicao")
            .update({
              formato: linha.formato || null,
              dimensoes: linha.dimensoes || null,
            })
            .eq("campaign_id", data)
            .eq("tipo", linha.tipo)
            .select("tipo"),
        ),
      );

      const falhou = resultados.filter((r) => r.error);
      if (falhou.length > 0) {
        console.error(
          "[criarCampanha] o formato de algum tipo não foi gravado",
          falhou.map((r) => r.error),
        );
        naoGravou.push("o formato de algum material");
      }
    }

    revalidatePath(ROTA);
    revalidatePath("/portal/campanhas");
    // AS DUAS TELAS DO PEDIDO, porque o status dele andou: é a mesma razão de
    // `revalidarOsDoisLados` em `solicitacoes/acoes.ts` — o cliente precisa
    // ver "Em produção" e a fila precisa deixar de cobrar o pedido.
    if (dados.pedidoId) {
      revalidatePath("/painel/solicitacoes");
      revalidatePath(`/painel/solicitacoes/${dados.pedidoId}`);
      revalidatePath("/portal/solicitacoes");
      revalidatePath(`/portal/solicitacoes/${dados.pedidoId}`);
    }

    if (naoGravou.length > 0) {
      return sucesso(
        `Campanha criada, mas ${listar(naoGravou)} não ${
          naoGravou.length === 1 ? "foi" : "foram"
        } gravad${naoGravou.length === 1 ? "o" : "os"}. Complete no painel da campanha.`,
      );
    }

    return sucesso("Campanha criada, com a demanda e as etapas.");
  });
}

function listar(itens: string[]): string {
  if (itens.length <= 1) return itens[0] ?? "";
  return `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`;
}

/** O id da demanda que `abrir_campanha()` acabou de criar. */
async function demandaDaCampanha(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  campanhaId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("campaigns")
    .select("task_id")
    .eq("id", campanhaId)
    .limit(1);

  return data?.[0]?.task_id ?? null;
}

function textoDoBriefing(conteudo: unknown): string | null {
  const pedacos: string[] = [];

  function andar(no: unknown) {
    if (!no || typeof no !== "object") return;
    const atual = no as { type?: string; text?: string; content?: unknown[] };
    if (typeof atual.text === "string") pedacos.push(atual.text);
    if (Array.isArray(atual.content)) atual.content.forEach(andar);
  }

  andar(conteudo);
  const texto = pedacos.join(" ").trim();
  return texto.length > 0 ? texto : null;
}

export async function enviarEntregavelAoCliente(
  entregavelId: string,
  envio: unknown,
): Promise<Resultado> {
  return executarAcao("enviarEntregavelAoCliente", async () => {
    const sessao = await exigirRotaNaAcao(ROTA);

    // QUEM RECEBE VEM COM O ENVIO (0128). A trava que vale é
    // `validar_nova_rodada`; esta validação escreve a frase antes do clique.
    const validacao = esquemaDeEnvio.safeParse(envio);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "enviarEntregavelAoCliente",
          validacao.error,
          envio,
          "Confira o envio.",
          ROTULOS_DO_ENVIO,
        ),
      );
    }

    const supabase = await criarClienteServidor();
    const conteudo = doEntregavel(entregavelId);

    const { data: peca } = await supabase
      .from("deliverables")
      .select("id, versao_atual")
      .eq("id", entregavelId)
      .maybeSingle();

    if (!peca)
      return falha("Este material não existe, ou o seu acesso não o alcança.");

    const { data, error } = await supabase
      .from("approval_rounds")
      .insert({
        ...colunasDoConteudo(conteudo),
        numero_rodada: peca.versao_atual,
        escopo: "cliente",
        solicitado_por: sessao.usuarioId,
        aprovador_id: validacao.data.aprovadorIds[0],
        mensagem: validacao.data.mensagem,
      })
      .select("id");

    if (error)
      return falha(`${error.message}${error.hint ? ` ${error.hint}` : ""}`);
    if (!data || data.length === 0) {
      return falha("O banco recusou o envio deste material.");
    }

    // OS OUTROS APROVADORES ENTRAM DEPOIS, e um aviso no lugar de uma recusa:
    // a peça já está no portal do cliente.
    const avisoDosOutros = await gravarOsOutrosAprovadores(
      supabase,
      data[0].id,
      validacao.data.aprovadorIds,
    );

    revalidatePath(ROTA);
    revalidatePath("/portal/campanhas");
    return sucesso(avisoDosOutros ?? "Enviado ao cliente.");
  });
}

export async function trocarCapaDaCampanha(
  campanhaId: string,
  caminho: string | null,
): Promise<Resultado> {
  return executarAcao("trocarCapaDaCampanha", async () => {
    await exigirRotaNaAcao(ROTA);
    const supabase = await criarClienteServidor();

    const { data: campanha } = await supabase
      .from("campaigns")
      .select("client_id")
      .eq("id", campanhaId)
      .maybeSingle();

    if (!campanha) {
      return falha("Esta campanha não existe, ou o seu acesso não a alcança.");
    }

    if (caminho && !caminho.startsWith(`${campanha.client_id}/`)) {
      return falha(
        "A capa precisa ficar na pasta do cliente, senão ela não aparece no portal dele.",
      );
    }

    // `.select()` porque o RLS pode recusar em silêncio: sem ele, um update
    // barrado volta sem erro e sem linha, e a tela diz "pronto" à toa.
    const { data, error } = await supabase
      .from("campaigns")
      .update({ capa_url: caminho })
      .eq("id", campanhaId)
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha(
        "O banco recusou a troca da capa. Trocar capa é da equipe interna.",
      );
    }

    revalidatePath(ROTA);
    revalidatePath("/portal/campanhas");
    return sucesso(caminho ? "Capa trocada." : "Capa retirada.");
  });
}

export async function apagarCampanha(campanhaId: string): Promise<Resultado> {
  return executarAcao("apagarCampanha", async () => {
    await exigirGestorNaAcao();
    await exigirRotaNaAcao(ROTA);

    const supabase = await criarClienteServidor();

    // `.select()` porque o RLS recusa em silêncio: um delete barrado volta sem
    // erro e sem linha, e a tela diria "apagada" com ela ainda lá.
    const { data, error } = await supabase
      .from("campaigns")
      .delete()
      .eq("id", campanhaId)
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha(
        "O banco recusou. Apagar campanha é de sócio ou desenvolvedor — e a campanha precisa existir.",
      );
    }

    revalidatePath(ROTA);
    revalidatePath("/portal/campanhas");
    return sucesso("Campanha apagada.");
  });
}

const ARQUIVO = z.object({
  url: z.string().trim().min(1),
  nome: z.string().trim().min(1),
});

const esquemaDaVersao = z.object({
  arquivos: z.array(ARQUIVO).min(1, "Suba pelo menos um arquivo."),
  notas: z.string().trim().optional(),
});

export async function gravarVersaoDoEntregavel(
  entregavelId: string,
  entrada: { arquivos: { url: string; nome: string }[]; notas?: string },
): Promise<Resultado> {
  return executarAcao("gravarVersaoDoEntregavel", async () => {
    const sessao = await exigirRotaNaAcao(ROTA);

    const validado = esquemaDaVersao.safeParse(entrada);
    if (!validado.success) {
      return falha(
        recusaDeValidacao(
          "gravarVersaoDoEntregavel",
          validado.error,
          entrada,
          "Confira os arquivos.",
          {
            arquivos: "arquivos",
            notas: "o que mudou",
          },
        ),
      );
    }

    const supabase = await criarClienteServidor();

    // A REGRA DE "O QUE É VERSÃO" MORA NA PONTE (0185): enquanto a versão
    // atual não foi a análise, os arquivos novos entram NELA.
    const gravado = await gravarArquivosDaPeca(
      supabase,
      entregavelId,
      validado.data.arquivos,
      validado.data.notas || null,
      sessao.usuarioId,
    );
    if (!gravado.ok) {
      return falha(
        `O banco recusou a versão: ${gravado.erro}. Subir material da campanha é da equipe interna.`,
      );
    }

    // O ARQUIVO DA PEÇA VAI PARA A ETAPA DA DEMANDA — o caminho inverso do
    // anexo da etapa. Avisa em vez de recusar: a versão já está gravada.
    const ponte = await levarParaAEtapa(
      supabase,
      entregavelId,
      validado.data.arquivos,
      sessao.usuarioId,
    );
    if (ponte.taskId) {
      revalidatePath(`/painel/gestao-tasks/${ponte.taskId}`);
      revalidatePath("/painel/minhas-tasks");
    }

    revalidatePath(ROTA);
    revalidatePath("/portal/campanhas");
    return sucesso(
      `${
        gravado.nova
          ? `Versão ${gravado.versao} gravada.`
          : `Arquivos acrescentados à versão ${gravado.versao}.`
      }${ponte.aviso ? ` ${ponte.aviso}` : ""}`,
    );
  });
}

export async function salvarDefesaDaPeca(
  entregavelId: string,
  texto: string,
): Promise<Resultado> {
  return executarAcao("salvarDefesaDaPeca", async () => {
    await exigirRotaNaAcao(ROTA);
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("deliverables")
      .update({ descricao: texto.trim() || null })
      .eq("id", entregavelId)
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha("O banco recusou. Mexer na peça é da equipe interna.");
    }

    revalidatePath(ROTA);
    revalidatePath("/portal/campanhas");
    return sucesso("Defesa salva.");
  });
}

/**
 * O INTERRUPTOR "visível para o cliente" de uma peça (0162). Quem esconde é a
 * policy: a peça desligada some do portal inteiro, mesmo já enviada.
 */
export async function mudarVisibilidadeDaPeca(
  entregavelId: string,
  visivel: boolean,
): Promise<Resultado> {
  return executarAcao("mudarVisibilidadeDaPeca", async () => {
    await exigirRotaNaAcao(ROTA);
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("deliverables")
      .update({ visivel_no_portal: visivel })
      .eq("id", entregavelId)
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha("O banco recusou. Mexer na peça é da equipe interna.");
    }

    revalidatePath(ROTA, "layout");
    revalidatePath("/portal", "layout");
    return sucesso(
      visivel
        ? "O cliente volta a ver esta peça no portal."
        : "Esta peça deixou de aparecer no portal do cliente.",
    );
  });
}

export async function moverEntregavel(
  entregavelId: string,
  status: "aguardando_informacoes" | "em_producao" | "stand_by",
): Promise<Resultado> {
  return executarAcao("moverEntregavel", async () => {
    await exigirRotaNaAcao(ROTA);
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("deliverables")
      .update({ status })
      .eq("id", entregavelId)
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha("O banco recusou. Mexer no entregável é da equipe interna.");
    }

    revalidatePath(ROTA);
    return sucesso("Entregável atualizado.");
  });
}

/**
 * APAGAR UMA PEÇA QUE NÃO FAZ PARTE DA CAMPANHA (pedido do usuário). A peça
 * leva junto a etapa dela na demanda (0254), e as filhas, se for um grupo.
 */
export async function apagarEntregavel(entregavelId: string): Promise<Resultado> {
  return executarAcao("apagarEntregavel", async () => {
    await exigirAtendimentoNaAcao("Apagar peça da campanha");
    await exigirRotaNaAcao(ROTA);
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("deliverables")
      .delete()
      .eq("id", entregavelId)
      .select("id");

    if (error) return falha(error.message);
    if (!data || data.length === 0) {
      return falha("O banco recusou. Apagar peça é da equipe interna.");
    }

    revalidatePath(ROTA);
    revalidatePath("/painel/gestao-tasks");
    revalidatePath("/portal/campanhas");
    return sucesso("Peça apagada da campanha e da task.");
  });
}

const esquemaDaEdicao = z
  .object({
    nome: z.string().trim().min(2, "Dê um nome à campanha."),
    descricao: z.string().trim().optional(),
    dataInicio: data,
    dataFim: data,
    status: z.enum(["planejamento", "ativa", "finalizada", "cancelada"]),
  })
  .refine((v) => v.dataFim >= v.dataInicio, {
    path: ["dataFim"],
    message: "O encerramento não pode ser antes do início.",
  });

export type EdicaoDaCampanha = z.input<typeof esquemaDaEdicao>;

export async function editarCampanha(
  campanhaId: string,
  entrada: EdicaoDaCampanha,
): Promise<Resultado> {
  return executarAcao("editarCampanha", async () => {
    await exigirAtendimentoNaAcao();

    const validacao = esquemaDaEdicao.safeParse(entrada);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "editarCampanha",
          validacao.error,
          entrada,
          "Confira os dados da campanha.",
          CAMPOS,
        ),
      );
    }
    const dados = validacao.data;

    const supabase = await criarClienteServidor();

    // `.select()` porque o RLS e o trigger podem recusar: sem ele, um update
    // barrado volta sem erro e sem linha, e a tela diz "pronto" à toa.
    const { data, error } = await supabase
      .from("campaigns")
      .update({
        nome: dados.nome,
        descricao: dados.descricao?.trim() || null,
        data_inicio: dados.dataInicio,
        data_fim: dados.dataFim,
        status: dados.status,
      })
      .eq("id", campanhaId)
      .select("id");

    if (error)
      return falha(`${error.message}${error.hint ? ` ${error.hint}` : ""}`);
    if (!data || data.length === 0) {
      return falha(
        "O banco recusou. Editar a campanha é de quem abre demanda.",
      );
    }

    revalidatePath(ROTA);
    revalidatePath(`${ROTA}/campanhas/${campanhaId}`);
    revalidatePath("/portal/campanhas");
    return sucesso("Campanha atualizada.");
  });
}

export async function pedirAnaliseDoEntregavel(
  entregavelId: string,
): Promise<Resultado> {
  return executarAcao("pedirAnaliseDoEntregavel", async () => {
    const sessao = await exigirRotaNaAcao(ROTA);
    const supabase = await criarClienteServidor();
    const conteudo = doEntregavel(entregavelId);

    const { data: peca } = await supabase
      .from("deliverables")
      .select("id, nome, versao_atual, arte_url, arquivo_nome, campaign_id")
      .eq("id", entregavelId)
      .maybeSingle();

    if (!peca)
      return falha("Este material não existe, ou o seu acesso não o alcança.");
    if (!peca.arte_url && !peca.arquivo_nome) {
      return falha("Suba pelo menos um arquivo antes de pedir o aval interno.");
    }

    const { data: jaTem } = await supabase
      .from("approval_rounds")
      .select("id")
      .eq("content_type", conteudo.tipo)
      .eq("content_id", conteudo.id)
      .eq("escopo", "interna")
      .eq("numero_rodada", peca.versao_atual)
      .limit(1);

    if (jaTem && jaTem.length > 0) {
      return falha(
        "Esta versão já pediu o aval interno. Suba uma versão nova para pedir de novo.",
      );
    }

    const { data, error } = await supabase
      .from("approval_rounds")
      .insert({
        ...colunasDoConteudo(conteudo),
        numero_rodada: peca.versao_atual,
        escopo: "interna",
        solicitado_por: sessao.usuarioId,
      })
      .select("id");

    if (error)
      return falha(`${error.message}${error.hint ? ` ${error.hint}` : ""}`);
    if (!data || data.length === 0) {
      return falha(
        "O banco recusou: só quem produziu o material pede o aval interno dele.",
      );
    }

    revalidatePath(ROTA);
    revalidatePath(`${ROTA}/campanhas/${peca.campaign_id}`);
    // A FILA MORA EM GESTÃO DE TASKS desde que as três telas viraram uma.
    revalidatePath("/painel/gestao-tasks");
    return sucesso(
      "Aval interno pedido. A gestão decide na fila de aprovações internas.",
    );
  });
}

export async function arvoreDoWorkflowParaCampanha(
  tipoId: string,
  clienteId: string | null,
  dataInicio: string,
): Promise<Resultado<NoDeModelo[]>> {
  return executarAcao("arvoreDoWorkflowParaCampanha", async () => {
    await exigirAtendimentoNaAcao();

    // SEM DATA DE INÍCIO NÃO HÁ PRAZO A SUGERIR, e a volta é uma árvore de
    // nomes: `prazo_offset_dias` é contado do início, e inventar uma data aqui
    // faria toda peça nascer com um prazo que ninguém escolheu. É a razão pela
    // qual o offset existe no modelo (0008).
    const base = dataInicio || hojeNaAgencia();

    const aplicado = await fluxoDoWorkflow(tipoId, base, clienteId);
    if (!aplicado) {
      return falha(
        "Este workflow não foi encontrado, ou não tem cadeia de etapas.",
      );
    }

    if (aplicado.etapas.length === 0) {
      return falha(
        "Este workflow ainda não tem etapas — monte os entregáveis à mão, ou cadastre as etapas dele em Gestão de Tasks › Workflows.",
      );
    }

    return sucesso(
      aplicado.semDono.length > 0
        ? `Árvore montada. Sem ninguém na conta para: ${aplicado.semDono.join(", ")}.`
        : "Árvore montada a partir do workflow.",
      entregaveisDoWorkflow(aplicado.etapas, base),
    );
  });
}

const esquemaDoBriefing = z.object({
  /** O documento do TipTap. */
  rico: z.unknown().nullable(),
  /** O mesmo briefing em texto puro, que é o que a busca lê. */
  texto: z.string(),
  /** O formato e a medida de cada tipo da composição (0125). */
  composicao: z
    .array(
      z.object({
        tipo: z.enum(TIPOS_DE_MATERIAL),
        formato: z.string().trim(),
        dimensoes: z.string().trim(),
      }),
    )
    .default([]),
});

export type BriefingParaSalvar = z.input<typeof esquemaDoBriefing>;

export async function salvarBriefingDaCampanha(
  campanhaId: string,
  entrada: BriefingParaSalvar,
): Promise<Resultado> {
  return executarAcao("salvarBriefingDaCampanha", async () => {
    await exigirAtendimentoNaAcao();
    await exigirRotaNaAcao(ROTA);

    const validacao = esquemaDoBriefing.safeParse(entrada);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "salvarBriefingDaCampanha",
          validacao.error,
          entrada,
          "Confira o briefing.",
        ),
      );
    }
    const dados = validacao.data;

    const supabase = await criarClienteServidor();

    // A DEMANDA DA CAMPANHA, e é ela quem guarda o briefing desde a 0051.
    // A campanha anterior àquela migration tem `task_id` nulo, e aí não há
    // onde gravar — a recusa diz isso em vez de voltar sem linha e sem erro,
    // que é o "salvo" à toa que o `.select()` existe para impedir.
    const { data: daCampanha, error: erroDaCampanha } = await supabase
      .from("campaigns")
      .select("task_id")
      .eq("id", campanhaId)
      .limit(1);

    if (erroDaCampanha) return falha(erroDaCampanha.message);

    const taskId = daCampanha?.[0]?.task_id ?? null;
    if (!taskId) {
      return falha(
        "Esta campanha não tem demanda ligada, então não há onde guardar o briefing. Ela foi aberta antes de a demanda nascer junto — rode scripts/campanhas-sem-demanda.sql.",
      );
    }

    // AS DUAS COLUNAS ANDAM JUNTAS, e o texto vazio vira NULO: um documento
    // do TipTap sem nada dentro ainda é um parágrafo vazio, e guardá-lo é
    // guardar o formato do nada — quem decide se há briefing é o TEXTO. É a
    // regra do briefing da sub-etapa, palavra por palavra.
    const texto = dados.texto.trim();

    // `.select()` porque o RLS pode recusar: sem ele, um update barrado volta
    // sem erro e sem linha, e a tela diz "pronto" à toa.
    const { data, error } = await supabase
      .from("tasks")
      .update({
        briefing_rico: texto === "" ? null : ((dados.rico ?? null) as Json),
        briefing_texto: texto === "" ? null : texto,
      })
      .eq("id", taskId)
      .select("id");

    if (error) {
      return falha(`${error.message}${error.hint ? ` ${error.hint}` : ""}`);
    }
    if (!data || data.length === 0) {
      return falha(
        "O banco recusou. O briefing é de quem abre a campanha — o Atendimento e a gestão.",
      );
    }

    const comFormato = dados.composicao.filter(
      (linha) => linha.formato || linha.dimensoes,
    );

    let algumFormatoFalhou = false;
    if (comFormato.length > 0) {
      const resultados = await Promise.all(
        comFormato.map((linha) =>
          supabase
            .from("campaign_composicao")
            .update({
              formato: linha.formato || null,
              dimensoes: linha.dimensoes || null,
            })
            .eq("campaign_id", campanhaId)
            .eq("tipo", linha.tipo)
            .select("tipo"),
        ),
      );

      const falhou = resultados.filter((r) => r.error);
      if (falhou.length > 0) {
        console.error(
          "[salvarBriefingDaCampanha] o formato de algum tipo",
          falhou.map((r) => r.error),
        );
        algumFormatoFalhou = true;
      }
    }

    revalidatePath(`${ROTA}/campanhas/${campanhaId}`);

    return sucesso(
      algumFormatoFalhou
        ? "Briefing salvo, mas o formato de algum material não foi gravado."
        : "Briefing salvo.",
    );
  });
}

export async function copiarBriefingDeOutraCampanha(
  deCampanhaId: string,
): Promise<Resultado<BriefingParaSalvar>> {
  return executarAcao("copiarBriefingDeOutraCampanha", async () => {
    await exigirAtendimentoNaAcao();
    await exigirRotaNaAcao(ROTA);

    const supabase = await criarClienteServidor();

    // DUAS IDAS E NÃO UM EMBUTIDO, pela razão escrita em `lib/dados/
    // campanhas.ts`: o PostgREST recusa o `select` INTEIRO quando não acha a
    // relação pelo nome escrito, e o nome daquela chave estrangeira não está
    // escrito em lugar nenhum do repositório — escrevê-lo seria adivinhar.
    const { data: daCampanha, error: erroDaCampanha } = await supabase
      .from("campaigns")
      .select("task_id")
      .eq("id", deCampanhaId)
      .limit(1);

    if (erroDaCampanha) return falha(erroDaCampanha.message);

    const taskId = daCampanha?.[0]?.task_id ?? null;
    if (!taskId) {
      return falha("Essa campanha não foi encontrada, ou não é desta conta.");
    }

    const { data, error } = await supabase
      .from("tasks")
      .select("briefing_rico, briefing_texto")
      .eq("id", taskId)
      .limit(1);

    if (error) return falha(error.message);

    const linha = data?.[0];
    if (!linha) {
      return falha("Essa campanha não foi encontrada, ou não é desta conta.");
    }

    return sucesso("Briefing copiado.", {
      rico: linha.briefing_rico ?? null,
      texto: linha.briefing_texto ?? "",
      // O FORMATO NÃO VEM NA CÓPIA, e a ausência é decisão: ele é do TIPO de
      // material desta campanha, e a outra pode ter tipos que esta não tem.
      // Copiar "1080x1350" para um tipo que não existe aqui não grava nada, e
      // copiá-lo para o tipo errado é pior que não copiar.
      composicao: [],
    });
  });
}
