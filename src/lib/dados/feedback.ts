import "server-only";

import { obterUsuario } from "@/lib/auth/dal";
import { ouFalha } from "@/lib/dados/consulta";
import { criarClienteServidor } from "@/lib/supabase/server";
import type {
  AlertaDeCarga,
  ConfigDoFeedback,
  LinhaDaFila,
  Pessoa,
  RelatorioDeFeedback,
  RespostaDoFeedback,
} from "@/lib/dominio/feedback";
import type {
  FeedbackPeriodicidade,
  FeedbackStatus,
} from "@/lib/supabase/database.types";

async function pessoasPorId(ids: (string | null)[]): Promise<Map<string, Pessoa>> {
  const unicos = [...new Set(ids.filter((i): i is string => !!i))];
  if (unicos.length === 0) return new Map();

  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "as pessoas do feedback",
    await supabase.from("profiles").select("id, nome, avatar_url").in("id", unicos),
  );
  return new Map(linhas.map((p) => [p.id, p as Pessoa]));
}

const COLUNAS = "*";

export async function filaDoPeriodo(
  de: string,
  ate: string,
  periodicidade: FeedbackPeriodicidade,
): Promise<{ fila: LinhaDaFila[]; relatorios: RelatorioDeFeedback[] }> {
  const supabase = await criarClienteServidor();

  const [naFila, linhas] = await Promise.all([
    ouFalha(
      "a fila de feedback do período",
      await supabase.rpc("quem_recebe_feedback", {
        p_de: de,
        p_ate: ate,
        p_periodicidade: periodicidade,
      }),
    ),
    ouFalha(
      "os relatórios de feedback do período",
      await supabase
        .from("feedback_reports")
        .select(COLUNAS)
        .eq("periodo_inicio", de)
        .eq("periodicidade", periodicidade)
        .order("created_at", { ascending: true }),
    ),
  ]);

  const pessoas = await pessoasPorId([
    ...naFila.map((l) => l.user_id),
    ...linhas.map((l) => l.user_id),
    ...linhas.map((l) => l.revisado_por),
  ]);

  const porPessoa = new Map(linhas.map((l) => [l.user_id, l]));

  return {
    fila: naFila.map((l) => ({
      userId: l.user_id,
      nome: l.nome,
      concluidas: l.concluidas,
      jaTem: l.ja_tem,
      statusAtual: l.status_atual,
      relatorioId: porPessoa.get(l.user_id)?.id ?? null,
    })),
    relatorios: linhas.map((l) => ({
      ...l,
      pessoa: pessoas.get(l.user_id) ?? null,
      revisor: l.revisado_por ? pessoas.get(l.revisado_por) ?? null : null,
    })),
  };
}

export async function relatorioComConversa(id: string): Promise<{
  relatorio: RelatorioDeFeedback;
  respostas: RespostaDoFeedback[];
} | null> {
  const supabase = await criarClienteServidor();

  const linhas = ouFalha(
    "o relatório de feedback",
    await supabase.from("feedback_reports").select(COLUNAS).eq("id", id).limit(1),
  );
  const linha = linhas[0];
  if (!linha) return null;

  const respostas = ouFalha(
    "as respostas do feedback",
    await supabase
      .from("feedback_replies")
      .select("*")
      .eq("report_id", id)
      .order("created_at", { ascending: true }),
  );

  const pessoas = await pessoasPorId([
    linha.user_id,
    linha.revisado_por,
    ...respostas.map((r) => r.autor_id),
  ]);

  return {
    relatorio: {
      ...linha,
      pessoa: pessoas.get(linha.user_id) ?? null,
      revisor: linha.revisado_por ? pessoas.get(linha.revisado_por) ?? null : null,
    },
    respostas: respostas.map((r) => ({
      ...r,
      autor: pessoas.get(r.autor_id) ?? null,
    })),
  };
}

export async function meusFeedbacks(): Promise<RelatorioDeFeedback[]> {
  const supabase = await criarClienteServidor();
  const sessao = { user: await obterUsuario() };
  const eu = sessao.user?.id;
  if (!eu) return [];

  const linhas = ouFalha(
    "os meus feedbacks",
    await supabase
      .from("feedback_reports")
      .select(COLUNAS)
      .eq("user_id", eu)
      .order("periodo_inicio", { ascending: false }),
  );

  const pessoas = await pessoasPorId([
    ...linhas.map((l) => l.user_id),
    ...linhas.map((l) => l.revisado_por),
  ]);

  return linhas.map((l) => ({
    ...l,
    pessoa: pessoas.get(l.user_id) ?? null,
    revisor: l.revisado_por ? pessoas.get(l.revisado_por) ?? null : null,
  }));
}

export async function feedbackNovoParaMim(): Promise<{
  id: string;
  periodoInicio: string;
} | null> {
  const supabase = await criarClienteServidor();
  const sessao = { user: await obterUsuario() };
  const eu = sessao.user?.id;
  if (!eu) return null;

  const { data, error } = await supabase
    .from("feedback_reports")
    .select("id, periodo_inicio")
    .eq("user_id", eu)
    .order("periodo_inicio", { ascending: false })
    .limit(1);

  if (error) {
    console.error("[consulta:feedback novo para mim]", error);
    return null;
  }
  const linha = data?.[0];
  if (!linha) return null;

  const { data: respostas, error: erroResp } = await supabase
    .from("feedback_replies")
    .select("id")
    .eq("report_id", linha.id)
    .eq("autor_id", eu)
    .limit(1);

  if (erroResp) {
    console.error("[consulta:respostas do feedback novo]", erroResp);
    return null;
  }
  // JÁ RESPONDEU É JÁ VIU, e o aviso sai. Um `visto_em` próprio daria dois
  // números sobre o mesmo fato, e ninguém saberia qual acreditar — a decisão
  // de "marcar como vistas É marcar como lidas" na faixa de Minhas Tasks.
  if ((respostas?.length ?? 0) > 0) return null;

  return { id: linha.id, periodoInicio: linha.periodo_inicio };
}

/** Os alertas de carga de um período. Só a gestão recebe linha — pelo RLS. */
export async function alertasDeCarga(
  de: string,
  incluirResolvidos = false,
): Promise<AlertaDeCarga[]> {
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("workload_alerts")
    .select("*")
    .eq("periodo_inicio", de)
    .order("tipo", { ascending: true });

  if (!incluirResolvidos) consulta = consulta.eq("resolvido", false);

  const linhas = ouFalha("os alertas de carga", await consulta);
  const pessoas = await pessoasPorId(linhas.map((l) => l.user_id));

  return linhas.map((l) => ({ ...l, pessoa: pessoas.get(l.user_id) ?? null }));
}

export async function alertasAbertos(): Promise<AlertaDeCarga[]> {
  const supabase = await criarClienteServidor();

  const { data, error } = await supabase
    .from("workload_alerts")
    .select("*")
    .eq("resolvido", false)
    .order("periodo_inicio", { ascending: false })
    .limit(12);

  if (error) {
    console.error("[consulta:alertas de carga abertos]", error);
    return [];
  }

  const pessoas = await pessoasPorId((data ?? []).map((l) => l.user_id));
  return (data ?? []).map((l) => ({
    ...l,
    pessoa: pessoas.get(l.user_id) ?? null,
  }));
}

/** A configuração do módulo. A equipe inteira lê; só o sócio escreve. */
export async function configDoFeedback(): Promise<ConfigDoFeedback | null> {
  const supabase = await criarClienteServidor();

  const linhas = ouFalha(
    "a configuração do feedback",
    await supabase.from("feedback_config").select("*").limit(1),
  );
  const linha = linhas[0];
  if (!linha) return null;

  const pessoas = await pessoasPorId([linha.revisor_id]);
  return {
    ...linha,
    revisor: linha.revisor_id ? pessoas.get(linha.revisor_id) ?? null : null,
  };
}

export async function minhaEscolhaDeFeedback(): Promise<{
  recebe: boolean;
  explicadoEm: string | null;
}> {
  const supabase = await criarClienteServidor();
  const sessao = { user: await obterUsuario() };
  const eu = sessao.user?.id;
  if (!eu) return { recebe: true, explicadoEm: null };

  const linhas = ouFalha(
    "a minha escolha de feedback",
    await supabase
      .from("team_members")
      .select("recebe_feedback_ia, feedback_explicado_em")
      .eq("user_id", eu)
      .limit(1),
  );
  const linha = linhas[0];
  return {
    recebe: linha?.recebe_feedback_ia ?? true,
    explicadoEm: linha?.feedback_explicado_em ?? null,
  };
}

/** Os números crus do período, para o diálogo de geração conferir antes. */
export async function metricasEContexto(
  userId: string,
  de: string,
  ate: string,
): Promise<{ metricas: unknown; contexto: unknown }> {
  const supabase = await criarClienteServidor();
  const [metricas, contexto] = await Promise.all([
    ouFalha(
      "as métricas do feedback",
      await supabase.rpc("feedback_metricas", {
        p_user_id: userId,
        p_de: de,
        p_ate: ate,
      }),
    ),
    ouFalha(
      "o contexto do feedback",
      await supabase.rpc("feedback_contexto", {
        p_user_id: userId,
        p_de: de,
        p_ate: ate,
      }),
    ),
  ]);
  return { metricas, contexto };
}

/** Quem pode ser o revisor: a gestão ativa. */
export async function gestoresAtivos(): Promise<Pessoa[]> {
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "os gestores ativos",
    await supabase
      .from("profiles")
      .select("id, nome, avatar_url, role, ativo")
      .in("role", ["desenvolvedor", "socio"])
      .eq("ativo", true)
      .order("nome", { ascending: true }),
  );
  return linhas.map((p) => ({
    id: p.id,
    nome: p.nome,
    avatar_url: p.avatar_url,
  }));
}
