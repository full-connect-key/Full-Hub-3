"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  exigirEquipeNaAcao,
  exigirGestorNaAcao,
  exigirSocioNaAcao,
} from "@/lib/acoes/guardas";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTA = "/painel/full-days";

const esquemaDeSolicitacao = z.object({
  tipo: z.enum(["ferias", "licenca", "ausencia"]),
  data_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data inicial."),
  data_fim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data final."),
  motivo: z.string().trim().max(1000).nullable().optional(),
});

export async function solicitar(dados: unknown): Promise<Resultado<string>> {
  return executarAcao("solicitar", async () => {
    const sessao = await exigirEquipeNaAcao();

    const validacao = esquemaDeSolicitacao.safeParse(dados);
    if (!validacao.success) {
      return falha(recusaDeValidacao("solicitar", validacao.error, dados, "Confira as datas do pedido."));
    }
    const entrada = validacao.data;

    if (entrada.data_fim < entrada.data_inicio) {
      return falha("A data final não pode ser antes da inicial.");
    }

    const supabase = await criarClienteServidor();

    const { data: dias, error: erroDosDias } = await supabase.rpc("dias_do_pedido", {
      p_tipo: entrada.tipo,
      p_inicio: entrada.data_inicio,
      p_fim: entrada.data_fim,
    });

    if (erroDosDias) return falha(`Não foi possível contar os dias: ${erroDosDias.message}`);
    if (!dias || dias <= 0) {
      return falha("O período escolhido não tem nenhum dia útil — só fim de semana e feriado.");
    }

    const { data, error } = await supabase
      .from("hr_requests")
      .insert({
        user_id: sessao.usuarioId,
        tipo: entrada.tipo,
        data_inicio: entrada.data_inicio,
        data_fim: entrada.data_fim,
        dias_uteis: dias,
        motivo: entrada.motivo?.trim() || null,
      })
      .select("id")
      .single();

    // Os triggers do day off devolvem a mensagem já escrita para gente ler —
    // "são 15 dias por ano, você já tem 10 comprometidos". Repassar o texto do
    // banco é melhor que traduzir aqui e arriscar as duas versões divergirem.
    if (error) return falha(error.message);
    if (!data) return falha("O banco recusou o pedido.");

    await avisarOsSocios(supabase, sessao.usuarioId, entrada.tipo, dias);

    revalidatePath(ROTA);
    return sucesso(
      `Pedido enviado: ${dias} dia(s) útil(eis). Os sócios foram avisados.`,
      data.id,
    );
  });
}

async function avisarOsSocios(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  autorId: string,
  tipo: string,
  dias: number,
) {
  try {
    const { data: socios } = await supabase
      .from("profiles")
      .select("id, nome")
      .eq("role", "socio")
      .eq("ativo", true);

    const { data: autor } = await supabase
      .from("profiles")
      .select("nome")
      .eq("id", autorId)
      .maybeSingle();

    const rotulo =
      tipo === "ferias" ? "day off" : tipo === "licenca" ? "afastamento" : "ausência";

    for (const socio of socios ?? []) {
      await supabase.rpc("notificar", {
        p_user_id: socio.id,
        p_tipo: "full_days",
        p_titulo: `${autor?.nome ?? "Alguém"} pediu ${rotulo}`,
        p_corpo: `${dias} dia(s) útil(eis), esperando sua decisão.`,
        p_link: "/painel/full-days?aba=aprovacoes",
      });
    }
  } catch (erro) {
    console.error("[full-days] sócios não avisados:", erro);
  }
}

export async function cancelarSolicitacao(
  id: string,
  motivo?: string,
): Promise<Resultado> {
  return executarAcao("cancelarSolicitacao", async () => {
    await exigirEquipeNaAcao();
    const supabase = await criarClienteServidor();

    const { error } = await supabase.rpc("cancelar_solicitacao", {
      p_request_id: id,
      // `?? null` E NAO deixar de fora: uma chave ausente faz o PostgREST
      // resolver a função sem aquele argumento, e o default `null` dela daria
      // no mesmo — mas só por enquanto. Mandando a chave sempre, a assinatura
      // que a tela chama é uma só.
      p_motivo: motivo?.trim() || null,
    });
    if (error) return falha(error.message);

    revalidatePath(ROTA);
    return sucesso("Período cancelado.");
  });
}

export async function decidir(
  id: string,
  decisao: "aprovada" | "reprovada",
  motivo: string,
): Promise<Resultado> {
  return executarAcao("decidir", async () => {
    await exigirSocioNaAcao();
    const supabase = await criarClienteServidor();

    const { error } = await supabase.rpc("decidir_solicitacao", {
      p_request_id: id,
      p_decisao: decisao,
      p_motivo: motivo.trim() || null,
    });

    if (error) return falha(error.message);

    revalidatePath(ROTA);
    return sucesso(decisao === "aprovada" ? "Aprovado." : "Reprovado. O solicitante foi avisado.");
  });
}

export async function aprovarEmLote(ids: string[]): Promise<Resultado> {
  return executarAcao("aprovarEmLote", async () => {
    await exigirSocioNaAcao();
    if (ids.length === 0) return falha("Nenhum pedido selecionado.");

    const supabase = await criarClienteServidor();
    const recusados: string[] = [];
    let aprovados = 0;

    for (const id of ids) {
      const { error } = await supabase.rpc("decidir_solicitacao", {
        p_request_id: id,
        p_decisao: "aprovada",
        p_motivo: null,
      });
      if (error) recusados.push(error.message);
      else aprovados += 1;
    }

    revalidatePath(ROTA);

    if (aprovados === 0) {
      return falha(`Nenhum foi aprovado. O banco disse: ${recusados[0] ?? "erro"}`);
    }
    if (recusados.length > 0) {
      return sucesso(
        `${aprovados} aprovado(s). ${recusados.length} ficou(aram) de fora: ${recusados[0]}`,
      );
    }
    return sucesso(`${aprovados} pedido(s) aprovado(s).`);
  });
}

const esquemaDePresenca = z.object({
  user_id: z.string().uuid(),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(["presente", "remoto", "ferias", "licenca", "ausente", "folga", "feriado"]),
  observacao: z.string().trim().max(200).nullable().optional(),
});

export async function marcarPresenca(dados: unknown): Promise<Resultado> {
  return executarAcao("marcarPresenca", async () => {
    const sessao = await exigirGestorNaAcao();

    const validacao = esquemaDePresenca.safeParse(dados);
    if (!validacao.success) {
      return falha(recusaDeValidacao("marcarPresenca", validacao.error, dados, "Confira o dia."));
    }
    const entrada = validacao.data;

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("team_presence")
      .upsert(
        {
          user_id: entrada.user_id,
          data: entrada.data,
          status: entrada.status,
          observacao: entrada.observacao ?? null,
          atualizado_por: sessao.usuarioId,
        },
        { onConflict: "user_id,data" },
      )
      .select("id")
      .maybeSingle();

    if (error) return falha(error.message);
    if (!data) return falha("O banco recusou. Editar a matriz é da gestão.");

    revalidatePath(ROTA);
    return sucesso("Dia atualizado.");
  });
}

/* ------------------------------------------------------------------------ *
 * Lançamento retroativo — da gestão, e só dela
 * ------------------------------------------------------------------------ */

const esquemaDeLancamento = z.object({
  user_id: z.string().uuid("Escolha de quem é o período."),
  tipo: z.enum(["ferias", "licenca", "ausencia"]),
  data_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data inicial."),
  data_fim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data final."),
  observacao: z.string().trim().max(1000).nullable().optional(),
});

export async function lancarPeriodo(dados: unknown): Promise<Resultado<string>> {
  return executarAcao("lancarPeriodo", async () => {
    await exigirGestorNaAcao();

    const validacao = esquemaDeLancamento.safeParse(dados);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao("lancarPeriodo", validacao.error, dados, "Confira os dados do lançamento."),
      );
    }
    const entrada = validacao.data;

    if (entrada.data_fim < entrada.data_inicio) {
      return falha("A data final não pode ser antes da inicial.");
    }

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("lancar_periodo", {
      p_user_id: entrada.user_id,
      p_tipo: entrada.tipo,
      p_data_inicio: entrada.data_inicio,
      p_data_fim: entrada.data_fim,
      p_observacao: entrada.observacao ?? null,
    });

    if (error) return falha(error.message);
    if (!data) return falha("O banco não devolveu o lançamento.");

    revalidatePath(ROTA);
    return sucesso("Período registrado.", data as string);
  });
}

const esquemaDeCorrecao = esquemaDeLancamento
  .omit({ user_id: true, tipo: true })
  .extend({ id: z.string().uuid() });

export async function corrigirLancamento(dados: unknown): Promise<Resultado> {
  return executarAcao("corrigirLancamento", async () => {
    await exigirGestorNaAcao();

    const validacao = esquemaDeCorrecao.safeParse(dados);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao("corrigirLancamento", validacao.error, dados, "Confira os dados do lançamento."),
      );
    }
    const entrada = validacao.data;

    if (entrada.data_fim < entrada.data_inicio) {
      return falha("A data final não pode ser antes da inicial.");
    }

    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("corrigir_lancamento", {
      p_request_id: entrada.id,
      p_data_inicio: entrada.data_inicio,
      p_data_fim: entrada.data_fim,
      p_observacao: entrada.observacao ?? null,
    });

    if (error) return falha(error.message);

    revalidatePath(ROTA);
    return sucesso("Lançamento corrigido.");
  });
}

export async function apagarLancamento(id: string): Promise<Resultado> {
  return executarAcao("apagarLancamento", async () => {
    await exigirGestorNaAcao();

    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("apagar_lancamento", {
      p_request_id: id,
    });

    if (error) return falha(error.message);

    revalidatePath(ROTA);
    return sucesso("Lançamento apagado.");
  });
}

/* ------------------------------------------------------------------ */
/* Os feriados                                                         */
/* ------------------------------------------------------------------ */

const esquemaDeFeriado = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha o dia."),
  nome: z.string().trim().min(2, "Dê um nome ao feriado.").max(120),
});

export async function salvarFeriado(dados: unknown): Promise<Resultado> {
  return executarAcao("salvarFeriado", async () => {
    await exigirGestorNaAcao();

    const validacao = esquemaDeFeriado.safeParse(dados);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "salvarFeriado",
          validacao.error,
          dados,
          "Confira o dia e o nome do feriado.",
        ),
      );
    }
    const entrada = validacao.data;

    const supabase = await criarClienteServidor();

    const { data: existente } = await supabase
      .from("holidays")
      .select("nome, origem")
      .eq("data", entrada.data)
      .limit(1);

    const atual = existente?.[0];
    if (atual && atual.origem === "nacional") {
      return falha(
        `${entrada.data.split("-").reverse().join("/")} já é feriado nacional: ${atual.nome}.`,
      );
    }

    const { error } = await supabase
      .from("holidays")
      .upsert(
        { data: entrada.data, nome: entrada.nome, origem: "agencia" },
        { onConflict: "data" },
      )
      .select();

    if (error) return falha(error.message);

    revalidatePath(ROTA);
    // A GRADE DO DAY OFF NÃO É A ÚNICA TELA QUE MUDA: o campo de data da
    // etapa, a abertura do mês de social e o calendário da agência leem a
    // mesma tabela. Revalidar só esta rota deixaria o aviso de feriado
    // apontando para a lista de ontem nas outras três.
    revalidatePath("/painel/gestao-tasks");
    revalidatePath("/painel/minhas-tasks");
    revalidatePath("/painel/social-media");
    revalidatePath("/painel/calendario");
    return sucesso(atual ? "Feriado atualizado." : "Feriado gravado.");
  });
}

export async function apagarFeriado(data: string): Promise<Resultado> {
  return executarAcao("apagarFeriado", async () => {
    await exigirGestorNaAcao();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      return falha("Dia inválido.");
    }

    const supabase = await criarClienteServidor();
    const { data: apagadas, error } = await supabase
      .from("holidays")
      .delete()
      .eq("data", data)
      .select("data");

    if (error) return falha(error.message);
    // SEM LINHA DE VOLTA É RECUSA, e não sucesso: `holidays_write` é
    // `is_gestor()`, e um `delete` barrado pela RLS volta sem erro e sem
    // linha — a tela diria "apagado" sobre um feriado que continua lá.
    if (!apagadas || apagadas.length === 0) {
      return falha("Este dia não está na lista de feriados.");
    }

    revalidatePath(ROTA);
    revalidatePath("/painel/gestao-tasks");
    revalidatePath("/painel/minhas-tasks");
    revalidatePath("/painel/social-media");
    revalidatePath("/painel/calendario");
    return sucesso("Feriado apagado.");
  });
}
