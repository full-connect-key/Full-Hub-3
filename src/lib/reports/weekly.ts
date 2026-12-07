import "server-only";

import { cache } from "react";

import { ouFalha } from "@/lib/dados/consulta";
import { segundaDaSemana, somarDias } from "@/lib/dominio/datas";
import { producaoDoPeriodo, type Producao } from "@/lib/dados/metricas";
import {
  classificacaoDoPedido,
  desfechoDoPedido,
  type ClassificacaoDoPedido,
  type DesfechoDoPedido,
} from "@/lib/dominio/solicitacoes";
import { criarClienteServidor } from "@/lib/supabase/server";

const NO_MAXIMO = 8;

export type ItemDoResumo = {
  id: string;
  titulo: string;
  /** `Cliente · Demanda`, a mesma linhagem de Minhas Tasks. */
  contexto: string | null;
  pessoa: string | null;
  data: string | null;
  link: string;
};

export type EsperandoCliente = {
  id: string;
  titulo: string;
  cliente: string | null;
  desdeEmDias: number;
  link: string;
};

export type PedidoDoResumo = {
  id: string;
  titulo: string;
  cliente: string | null;
  /** O nome da vertente, quando o pedido tem uma. */
  vertente: string | null;
  classificacao: ClassificacaoDoPedido;
  desfecho: DesfechoDoPedido;
  link: string;
};

export type ResumoDaAgencia = {
  de: string;
  ate: string;
  proximaDe: string;
  proximaAte: string;
  numeros: Producao;
  entregues: ItemDoResumo[];
  atrasadas: ItemDoResumo[];
  esperandoCliente: EsperandoCliente[];
  proximaSemana: ItemDoResumo[];
  foraNaProxima: { nome: string; dias: number }[];
  pedidos: {
    desfecho: { esperando: number; viraramDemanda: number; recusados: number };
    porClassificacao: {
      rotulo: string;
      quantos: number;
      classificado: boolean;
    }[];
    lista: PedidoDoResumo[];
    sobraram: number;
  };
  /** Quantos ficaram de fora de cada lista, para a tela dizer em vez de cortar calada. */
  sobraram: { entregues: number; atrasadas: number; proximaSemana: number };
};

export { segundaDaSemana, somarDias } from "@/lib/dominio/datas";

/** A semana pedida na URL, quando é uma data de verdade. */
export function lerSemana(valor: unknown, hoje: string): string {
  if (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return segundaDaSemana(valor);
  }
  return segundaDaSemana(hoje);
}

const COLUNAS_DA_ETAPA = "id, titulo, prazo, concluida_em, responsavel_id, task_id";

type LinhaDeEtapa = {
  id: string;
  titulo: string;
  prazo: string | null;
  concluida_em: string | null;
  responsavel_id: string | null;
  task_id: string;
};

export async function resumoDaAgencia(semana: string, hoje: string): Promise<ResumoDaAgencia> {
  const de = segundaDaSemana(semana);
  const ate = somarDias(de, 6);
  const proximaDe = somarDias(de, 7);
  const proximaAte = somarDias(de, 13);

  const supabase = await criarClienteServidor();

  const [numeros, concluidas, vencidas, proximas, rodadas, presenca, pedidos] =
    await Promise.all([
    producaoDoPeriodo(de, ate),

    // ENTREGUE É `concluida_em` NA SEMANA, e não `updated_at`: aquele carimbo
    // muda com qualquer save, então corrigir o título de uma etapa concluída
    // em janeiro a traria para o resumo desta semana.
    supabase
      .from("subtasks")
      .select(COLUNAS_DA_ETAPA)
      .not("concluida_em", "is", null)
      .gte("concluida_em", de)
      .lt("concluida_em", somarDias(ate, 1))
      .order("concluida_em", { ascending: false })
      .then((r) => ouFalha("etapas concluídas na semana", r)),

    // ATRASADA É MEDIDA HOJE, e não dentro da semana: é o estado de agora,
    // como a situação do lançamento no Financeiro. Uma etapa que venceu em
    // agosto e continua aberta é problema desta semana, não de agosto.
    supabase
      .from("subtasks")
      .select(COLUNAS_DA_ETAPA)
      .neq("status", "concluida")
      .not("prazo", "is", null)
      .lt("prazo", hoje)
      .order("prazo", { ascending: true })
      .then((r) => ouFalha("etapas vencidas", r)),

    supabase
      .from("subtasks")
      .select(COLUNAS_DA_ETAPA)
      .neq("status", "concluida")
      .gte("prazo", proximaDe)
      .lte("prazo", proximaAte)
      .order("prazo", { ascending: true })
      .then((r) => ouFalha("etapas da próxima semana", r)),

    supabase
      .from("approval_rounds")
      .select("id, content_type, content_id, solicitado_em")
      .eq("escopo", "cliente")
      .eq("status", "pendente")
      .order("solicitado_em", { ascending: true })
      .then((r) => ouFalha("rodadas esperando o cliente", r)),

    supabase
      .from("team_presence")
      .select("user_id, data, status")
      .gte("data", proximaDe)
      .lte("data", proximaAte)
      .in("status", ["ferias", "licenca", "ausente"])
      .then((r) => ouFalha("quem está fora na próxima semana", r)),

    supabase
      .from("client_requests")
      // O TIPO E O STATUS ENTRAM NO `select`, e são as duas colunas que o
      // bloco não lia: o tipo é a classificação fina (de que a frente é
      // função desde a 0148) e o status é o DESFECHO. As duas já estavam na
      // linha — o que faltava era pedi-las.
      .select(
        "id, titulo, client_id, vertente_id, frente, request_type_id, status, created_at",
      )
      .gte("created_at", de)
      .lt("created_at", somarDias(ate, 1))
      .order("created_at", { ascending: false })
      .then((r) => ouFalha("pedidos abertos na semana", r)),
  ]);

  const todasAsEtapas = [...concluidas, ...vencidas, ...proximas];
  const [
    demandas,
    pessoas,
    agrupadoras,
    contas,
    vertentesDosPedidos,
    tiposDosPedidos,
  ] = await Promise.all([
    demandasPublicadas(todasAsEtapas.map((l) => l.task_id)),
    nomesDePessoas([
      ...todasAsEtapas.map((l) => l.responsavel_id),
      ...presenca.map((l) => l.user_id),
    ]),
    quemTemFilha(todasAsEtapas.map((l) => l.id)),
    nomesDeConta(pedidos.map((p) => p.client_id)),
    nomesDeVertente(pedidos.map((p) => p.vertente_id)),
    nomesDeTipo(pedidos.map((p) => p.request_type_id)),
  ]);

  const contaNoResumo = (linha: LinhaDeEtapa) =>
    demandas.has(linha.task_id) && !agrupadoras.has(linha.id);

  const paraItem = (linha: LinhaDeEtapa, data: string | null): ItemDoResumo => {
    const demanda = demandas.get(linha.task_id);
    return {
      id: linha.id,
      titulo: linha.titulo,
      // A LINHAGEM, como em Minhas Tasks. Uma etapa chamada "Revisão" sozinha
      // numa lista da agência inteira não diz de quem é nem de quê.
      contexto: [demanda?.cliente, demanda?.titulo].filter(Boolean).join(" · ") || null,
      pessoa: linha.responsavel_id ? (pessoas.get(linha.responsavel_id) ?? null) : null,
      data,
      link: `/painel/gestao-tasks/${linha.task_id}`,
    };
  };

  const entregues = concluidas.filter(contaNoResumo);
  const atrasadas = vencidas.filter(contaNoResumo);
  const daProxima = proximas.filter(contaNoResumo);

  // QUEM ESTÁ FORA VIRA UMA LINHA POR PESSOA, com a contagem de dias: a
  // consulta devolve um registro por dia, e cinco linhas "Marina" seguidas
  // são cinco vezes a mesma informação ocupando o bloco inteiro.
  const diasFora = new Map<string, number>();
  for (const linha of presenca) {
    diasFora.set(linha.user_id, (diasFora.get(linha.user_id) ?? 0) + 1);
  }

  const classificados = pedidos.map((p) => ({
    ...p,
    classificacao: classificacaoDoPedido(
      p.request_type_id ? (tiposDosPedidos.get(p.request_type_id) ?? null) : null,
      p.frente,
    ),
    desfecho: desfechoDoPedido(p.status),
  }));

  const desfecho = {
    esperando: classificados.filter((p) => p.desfecho === "esperando").length,
    viraramDemanda: classificados.filter((p) => p.desfecho === "virou_demanda")
      .length,
    recusados: classificados.filter((p) => p.desfecho === "recusado").length,
  };

  const contagem = new Map<string, { quantos: number; classificado: boolean }>();
  for (const p of classificados) {
    const antes = contagem.get(p.classificacao.rotulo);
    contagem.set(p.classificacao.rotulo, {
      quantos: (antes?.quantos ?? 0) + 1,
      classificado: p.classificacao.classificado,
    });
  }
  const porClassificacao = [...contagem.entries()]
    .map(([rotulo, c]) => ({ rotulo, ...c }))
    .sort((a, b) => {
      if (a.classificado !== b.classificado) return a.classificado ? -1 : 1;
      if (b.quantos !== a.quantos) return b.quantos - a.quantos;
      return a.rotulo.localeCompare(b.rotulo, "pt-BR");
    });

  return {
    de,
    ate,
    proximaDe,
    proximaAte,
    numeros,
    entregues: entregues.slice(0, NO_MAXIMO).map((l) => paraItem(l, l.concluida_em)),
    atrasadas: atrasadas.slice(0, NO_MAXIMO).map((l) => paraItem(l, l.prazo)),
    esperandoCliente: await montarEsperandoCliente(rodadas, hoje),
    proximaSemana: daProxima.slice(0, NO_MAXIMO).map((l) => paraItem(l, l.prazo)),
    foraNaProxima: [...diasFora.entries()]
      .map(([id, dias]) => ({ nome: pessoas.get(id) ?? "—", dias }))
      .sort((a, b) => b.dias - a.dias),
    pedidos: {
      desfecho,
      porClassificacao,
      lista: classificados.slice(0, NO_MAXIMO).map((p) => ({
        id: p.id,
        titulo: p.titulo,
        cliente: contas.get(p.client_id) ?? null,
        vertente: p.vertente_id
          ? (vertentesDosPedidos.get(p.vertente_id) ?? null)
          : null,
        classificacao: p.classificacao,
        desfecho: p.desfecho,
        link: `/painel/solicitacoes/${p.id}`,
      })),
      sobraram: Math.max(0, pedidos.length - NO_MAXIMO),
    },
    sobraram: {
      entregues: Math.max(0, entregues.length - NO_MAXIMO),
      atrasadas: Math.max(0, atrasadas.length - NO_MAXIMO),
      proximaSemana: Math.max(0, daProxima.length - NO_MAXIMO),
    },
  };
}

async function montarEsperandoCliente(
  rodadas: { id: string; content_type: string; content_id: string; solicitado_em: string }[],
  hoje: string,
): Promise<EsperandoCliente[]> {
  if (rodadas.length === 0) return [];
  const supabase = await criarClienteServidor();

  const idsDe = (tipo: string) =>
    rodadas.filter((r) => r.content_type === tipo).map((r) => r.content_id);

  const [etapas, posts, entregaveis, clientes] = await Promise.all([
    idsDe("subtask").length > 0
      ? supabase
          .from("subtasks")
          .select("id, titulo, task_id")
          .in("id", idsDe("subtask"))
          .then((r) => ouFalha("etapas esperando o cliente", r))
      : Promise.resolve([]),
    idsDe("post").length > 0
      ? supabase
          // `tema` E NÃO `titulo`: a coluna do post se chama assim desde a
          // 0032, e foi o typecheck que pegou. Um embutido com o nome errado
          // teria derrubado o `select` inteiro em silêncio.
          .from("posts")
          .select("id, tema, client_id")
          .in("id", idsDe("post"))
          .then((r) => ouFalha("posts esperando o cliente", r))
      : Promise.resolve([]),
    idsDe("deliverable").length > 0
      ? supabase
          .from("deliverables")
          .select("id, nome, campaign_id")
          .in("id", idsDe("deliverable"))
          .then((r) => ouFalha("entregáveis esperando o cliente", r))
      : Promise.resolve([]),
    nomesDeClientes(),
  ]);

  const demandas = await demandasPublicadas(etapas.map((e) => e.task_id));
  const campanhas = await clientesDasCampanhas(entregaveis.map((d) => d.campaign_id));

  const item = new Map<string, { titulo: string; cliente: string | null; link: string }>();
  for (const e of etapas) {
    if (!demandas.has(e.task_id)) continue;
    item.set(e.id, {
      titulo: e.titulo,
      cliente: demandas.get(e.task_id)?.cliente ?? null,
      link: `/painel/gestao-tasks/${e.task_id}`,
    });
  }
  for (const p of posts) {
    item.set(p.id, {
      titulo: p.tema,
      cliente: clientes.get(p.client_id) ?? null,
      link: `/painel/social-media?post=${p.id}`,
    });
  }
  for (const d of entregaveis) {
    item.set(d.id, {
      titulo: d.nome,
      cliente: campanhas.get(d.campaign_id) ?? null,
      link: `/painel/aprovacoes/campanhas/${d.campaign_id}`,
    });
  }

  const DIA = 86400000;
  const agora = new Date(`${hoje}T12:00:00Z`).getTime();

  return rodadas
    .filter((r) => item.has(r.content_id))
    .map((r) => {
      const achado = item.get(r.content_id)!;
      return {
        id: r.id,
        titulo: achado.titulo,
        cliente: achado.cliente,
        desdeEmDias: Math.max(0, Math.round((agora - new Date(r.solicitado_em).getTime()) / DIA)),
        link: achado.link,
      };
    })
    .sort((a, b) => b.desdeEmDias - a.desdeEmDias)
    .slice(0, NO_MAXIMO);
}

async function quemTemFilha(ids: string[]): Promise<Set<string>> {
  const limpos = [...new Set(ids)];
  if (limpos.length === 0) return new Set();

  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "etapas agrupadoras do resumo",
    await supabase.from("subtasks").select("parent_id").in("parent_id", limpos),
  );
  return new Set((linhas ?? []).map((l) => l.parent_id).filter((id): id is string => Boolean(id)));
}

async function demandasPublicadas(
  ids: string[],
): Promise<Map<string, { titulo: string; cliente: string | null }>> {
  const limpos = [...new Set(ids)];
  if (limpos.length === 0) return new Map();

  const supabase = await criarClienteServidor();
  const [tasks, clientes] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, titulo, client_id")
      .in("id", limpos)
      .not("publicada_em", "is", null)
      .eq("conta_no_resumo", true)
      .then((r) => ouFalha("demandas do resumo", r)),
    nomesDeClientes(),
  ]);

  return new Map(
    (tasks ?? []).map((t) => [
      t.id,
      { titulo: t.titulo, cliente: t.client_id ? (clientes.get(t.client_id) ?? null) : null },
    ]),
  );
}

async function clientesDasCampanhas(ids: string[]): Promise<Map<string, string | null>> {
  const limpos = [...new Set(ids)];
  if (limpos.length === 0) return new Map();

  const supabase = await criarClienteServidor();
  const [campanhas, clientes] = await Promise.all([
    supabase
      .from("campaigns")
      .select("id, client_id")
      .in("id", limpos)
      .then((r) => ouFalha("campanhas do resumo", r)),
    nomesDeClientes(),
  ]);

  return new Map((campanhas ?? []).map((c) => [c.id, clientes.get(c.client_id) ?? null]));
}

const nomesDeClientes = cache(async (): Promise<Map<string, string>> => {
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "nomes de clientes do resumo",
    await supabase.from("clients").select("id, nome_empresa"),
  );
  return new Map((linhas ?? []).map((c) => [c.id, c.nome_empresa]));
});

async function nomesDeConta(ids: string[]): Promise<Map<string, string>> {
  const limpos = [...new Set(ids.filter(Boolean))];
  if (limpos.length === 0) return new Map();

  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "nomes das contas dos pedidos",
    await supabase.from("clients").select("id, nome_empresa").in("id", limpos),
  );
  return new Map(linhas.map((c) => [c.id, c.nome_empresa]));
}

async function nomesDeVertente(
  ids: (string | null)[],
): Promise<Map<string, string>> {
  const limpos = [...new Set(ids.filter(Boolean))] as string[];
  if (limpos.length === 0) return new Map();

  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "nomes das vertentes dos pedidos",
    await supabase.from("client_vertentes").select("id, nome").in("id", limpos),
  );
  return new Map(linhas.map((v) => [v.id, v.nome]));
}

async function nomesDeTipo(
  ids: (string | null)[],
): Promise<Map<string, string>> {
  const limpos = [...new Set(ids.filter(Boolean))] as string[];
  if (limpos.length === 0) return new Map();

  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "nomes dos tipos de trabalho dos pedidos",
    await supabase.from("request_types").select("id, nome").in("id", limpos),
  );
  return new Map(linhas.map((t) => [t.id, t.nome]));
}

async function nomesDePessoas(ids: (string | null)[]): Promise<Map<string, string>> {
  const limpos = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (limpos.length === 0) return new Map();
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "nomes do resumo",
    await supabase.from("profiles").select("id, nome").in("id", limpos),
  );
  return new Map((linhas ?? []).map((p) => [p.id, p.nome]));
}
