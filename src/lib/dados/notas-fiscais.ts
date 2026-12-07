import "server-only";

import { ouFalha } from "@/lib/dados/consulta";
import { recusadasPendentes } from "@/lib/dominio/notas-fiscais";
import type { PedidoDeNota } from "@/lib/dominio/notas-fiscais";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { TeamInvoice } from "@/lib/supabase/database.types";

export type NotaDaEquipe = TeamInvoice & {
  pessoa: { id: string; nome: string; avatar_url: string | null } | null;
  /** O endereço assinado do arquivo, quando ele ainda existe no bucket. */
  arquivoAssinado: string | null;
};

const BUCKET = "notas-fiscais";

async function assinarNotas(caminhos: string[]): Promise<Record<string, string>> {
  const unicos = [...new Set(caminhos.filter(Boolean))];
  if (unicos.length === 0) return {};

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(unicos, 3600);

  // O ERRO NÃO PODE SUMIR, e também não pode estourar: uma assinatura que
  // falha deixa o link do PDF sem abrir, e o resto da linha — valor, mês,
  // situação — continua certo. Derrubar a tela por causa do anexo trocaria uma
  // falha parcial por uma total. É a mesma decisão de `assinarArquivos`.
  if (error) console.error("[storage:assinar notas]", error);

  const mapa: Record<string, string> = {};
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) mapa[item.path] = item.signedUrl;
  }
  return mapa;
}

async function montar(linhas: TeamInvoice[]): Promise<NotaDaEquipe[]> {
  if (linhas.length === 0) return [];

  const supabase = await criarClienteServidor();
  const ids = [...new Set(linhas.map((l) => l.user_id))];

  const [pessoas, assinados] = await Promise.all([
    ouFalha(
      "as pessoas das notas fiscais",
      await supabase.from("profiles").select("id, nome, avatar_url").in("id", ids),
    ),
    assinarNotas(linhas.map((l) => l.arquivo_url)),
  ]);

  const porId = new Map((pessoas ?? []).map((p) => [p.id, p]));

  return linhas.map((linha) => ({
    ...linha,
    pessoa: porId.get(linha.user_id) ?? null,
    arquivoAssinado: assinados[linha.arquivo_url] ?? null,
  }));
}

export async function minhasNotas(): Promise<NotaDaEquipe[]> {
  const supabase = await criarClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const linhas = ouFalha(
    "as minhas notas fiscais",
    await supabase
      .from("team_invoices")
      .select("*")
      .eq("user_id", user.id)
      .order("competencia", { ascending: false })
      .order("created_at", { ascending: false }),
  );

  return montar((linhas ?? []) as TeamInvoice[]);
}

/** Os meses em que esta pessoa já tem nota viva — o seletor não os oferece. */
export async function mesesJaEnviados(): Promise<string[]> {
  const supabase = await criarClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const linhas = ouFalha(
    "os meses ja enviados",
    await supabase
      .from("team_invoices")
      .select("competencia")
      .eq("user_id", user.id)
      .neq("status", "recusada"),
  );

  return (linhas ?? []).map((l) => l.competencia.slice(0, 7));
}

export async function filaDeNotas(): Promise<NotaDaEquipe[]> {
  const supabase = await criarClienteServidor();

  const linhas = ouFalha(
    "a fila de notas fiscais",
    await supabase
      .from("team_invoices")
      .select("*")
      .order("competencia", { ascending: false })
      .order("created_at", { ascending: false }),
  );

  return montar((linhas ?? []) as TeamInvoice[]);
}

export async function notasEsperandoOSocio(): Promise<number> {
  const supabase = await criarClienteServidor();
  // Só para quem vê o Financeiro (0221): para os outros, o número contaria a
  // própria nota e levaria a uma página que eles não veem.
  const { data: pode } = await supabase.rpc("pode_financeiro");
  if (pode !== true) return 0;
  const { count, error } = await supabase
    .from("team_invoices")
    .select("id", { count: "exact", head: true })
    .in("status", ["enviada", "aprovada"]);

  if (error) {
    console.error("[consulta:notas esperando o socio]", error);
    return 0;
  }
  return count ?? 0;
}

/** A minha nota recusada que ainda não foi reenviada — o quarto item da Home. */
export async function minhasNotasRecusadas(): Promise<NotaDaEquipe[]> {
  const supabase = await criarClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const linhas = ouFalha(
    "as minhas notas recusadas",
    await supabase
      .from("team_invoices")
      .select("*")
      .eq("user_id", user.id)
      .eq("status", "recusada")
      .order("competencia", { ascending: false }),
  );

  const recusadas = (linhas ?? []) as TeamInvoice[];
  if (recusadas.length === 0) return [];

  return montar(recusadasPendentes(recusadas, await mesesJaEnviados()));
}

export async function meusPedidosDeNota(): Promise<PedidoDeNota[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("meus_pedidos_de_nota");

  if (error) {
    console.error("[consulta:meus pedidos de nota]", error);
    return [];
  }

  return (data ?? []).map((linha) => ({
    pedidoId: linha.pedido_id,
    competencia: linha.competencia,
    pedidoEm: linha.pedido_em,
    dispensado: linha.dispensado,
  }));
}

export async function meuPedidoDeNotaEmAberto(): Promise<PedidoDeNota[]> {
  return (await meusPedidosDeNota()).filter((pedido) => !pedido.dispensado);
}

/** Quem da equipe ainda não mandou a nota do mês — a conta antes do clique. */
export async function quemDeveNota(competencia: string): Promise<{ id: string; nome: string }[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("quem_deve_nota", {
    p_competencia: competencia,
  });

  // O SÓCIO É QUEM CHEGA AQUI, e para ele um erro é a migration faltando. O
  // diálogo então diz "não foi possível contar" em vez de prometer zero — zero
  // pessoas devendo é uma resposta plausível, e é o pior tipo de resposta
  // errada: ela faz o botão parecer desnecessário.
  if (error) {
    console.error("[consulta:quem deve nota]", error);
    throw error;
  }

  return (data ?? []).map((linha) => ({ id: linha.user_id, nome: linha.nome }));
}

export type PedidoRegistrado = {
  id: string;
  competencia: string;
  quantasPessoas: number;
  criadoEm: string;
};

export async function pedidosDeNota(competencia: string): Promise<PedidoRegistrado[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("invoice_requests")
    .select("id, competencia, quantas_pessoas, created_at")
    .eq("competencia", competencia)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[consulta:pedidos de nota]", error);
    return [];
  }

  return (data ?? []).map((linha) => ({
    id: linha.id,
    competencia: linha.competencia,
    quantasPessoas: linha.quantas_pessoas,
    criadoEm: linha.created_at,
  }));
}
