import "server-only";

import { ouFalha } from "@/lib/dados/consulta";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type EtapaNoPortal = {
  titulo: string;
  estado: "concluida" | "em_andamento" | "a_fazer";
};

export type DemandaNoPortal = {
  id: string;
  titulo: string;
  prazo: string | null;
  concluida: boolean;
  /** Há material esperando a decisão do cliente. */
  esperando: boolean;
  /** A campanha a que a demanda foi ligada (0166), quando há. */
  campanhaId?: string | null;
  /** `AAAA-MM` quando a demanda é um mês de social (0204): o cartão abre o mês. */
  socialMes?: string | null;
  passos: EtapaNoPortal[];
};

const ESTADOS = new Set(["concluida", "em_andamento", "a_fazer"]);

/**
 * As demandas abertas da conta, como o portal as mostra (0160). Vem de uma
 * função `security definer` que devolve só nome, etapas e o sinal de
 * aprovação — o cliente não tem policy em `tasks` nem em `subtasks`.
 */
export async function demandasDoPortal(
  clienteId?: string | null,
): Promise<DemandaNoPortal[]> {
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "as demandas em andamento",
    await supabase.rpc("demandas_do_portal", {
      p_cliente: clienteId ?? undefined,
    }),
  );

  const demandas = await comMesDeSocial(paraDemandas(linhas));

  // O que espera o cliente sobe; o concluído desce.
  const peso = (d: DemandaNoPortal) => (d.esperando ? 0 : d.concluida ? 2 : 1);
  return demandas.sort((a, b) => peso(a) - peso(b));
}

type LinhaDeDemanda =
  Database["public"]["Functions"]["demandas_do_portal"]["Returns"][number];

function paraDemandas(linhas: LinhaDeDemanda[]): DemandaNoPortal[] {
  return linhas.map((l) => ({
    id: l.task_id,
    titulo: l.titulo,
    prazo: l.prazo,
    concluida: l.concluida,
    esperando: l.esperando,
    campanhaId: l.campanha_id,
    passos: (Array.isArray(l.etapas) ? l.etapas : [])
      .map((e) => e as { titulo?: unknown; estado?: unknown })
      .filter(
        (e) => typeof e.titulo === "string" && ESTADOS.has(String(e.estado)),
      )
      .map((e) => ({
        titulo: e.titulo as string,
        estado: e.estado as EtapaNoPortal["estado"],
      })),
  }));
}

/**
 * AS DEMANDAS DENTRO DE UMA CAMPANHA (0195), concluídas inclusive — dentro
 * da campanha o que acabou é histórico e fica, ao contrário do início.
 */
export async function demandasDaCampanha(
  campanhaId: string,
): Promise<DemandaNoPortal[]> {
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "as demandas da campanha",
    await supabase.rpc("demandas_da_campanha_no_portal", {
      p_campanha: campanhaId,
    }),
  );
  return comMesDeSocial(paraDemandas(linhas));
}

/**
 * QUAIS SÃO MESES DE SOCIAL (0204): o cartão do mês abre o Social naquele
 * mês, e não as Aprovações do projeto (relato do usuário, portal da ABF).
 */
async function comMesDeSocial(
  demandas: DemandaNoPortal[],
): Promise<DemandaNoPortal[]> {
  if (demandas.length === 0) return demandas;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("meses_de_social_das_demandas", {
    p_ids: demandas.map((d) => d.id),
  });
  if (error) {
    console.error("[consulta:os meses de social das demandas]", error);
    return demandas;
  }
  const mes = new Map((data ?? []).map((l) => [l.task_id, l.mes]));
  return demandas.map((d) => ({ ...d, socialMes: mes.get(d.id) ?? null }));
}

/** Quantos trabalhos cada campanha da conta tem, e quantos acabaram (0195). */
export async function trabalhosDasCampanhas(
  clienteId?: string | null,
): Promise<Record<string, { total: number; concluidos: number }>> {
  if (!clienteId) return {};
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "os trabalhos das campanhas",
    await supabase.rpc("trabalhos_das_campanhas_no_portal", {
      p_cliente: clienteId,
    }),
  );
  const mapa: Record<string, { total: number; concluidos: number }> = {};
  for (const l of linhas)
    mapa[l.campanha_id] = { total: l.total, concluidos: l.concluidos };
  return mapa;
}

export type ConteudoEmProducao = {
  id: string;
  tema: string;
  dataPublicacao: string | null;
  formato: string | null;
};

/**
 * Os conteúdos do mês que a agência ainda está produzindo (0161): só tema,
 * data e formato. `mes` chega como `AAAA-MM`.
 */
export async function conteudosEmProducao(
  mes: string,
  clienteId?: string | null,
): Promise<ConteudoEmProducao[]> {
  if (!/^\d{4}-\d{2}$/.test(mes)) return [];
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "os conteúdos em produção",
    await supabase.rpc("posts_em_producao_do_portal", {
      p_mes: `${mes}-01`,
      p_cliente: clienteId ?? undefined,
    }),
  );
  return linhas.map((l) => ({
    id: l.post_id,
    tema: l.tema,
    dataPublicacao: l.data_publicacao,
    formato: l.formato,
  }));
}

export type PastaDoPortal = { id: string; nome: string };

/**
 * AS PASTAS DA CONTA NO PORTAL (0193) e em qual pasta cada demanda está.
 *
 * Duas leituras e não um join: o vínculo é por `task_id`, e o cliente não lê
 * `tasks` — quem junta as duas coisas é a tela, com as demandas que já vieram
 * de `demandas_do_portal`.
 */
export async function pastasDoPortal(clienteId?: string | null): Promise<{
  pastas: PastaDoPortal[];
  pastaDaDemanda: Record<string, string>;
}> {
  if (!clienteId) return { pastas: [], pastaDaDemanda: {} };
  const supabase = await criarClienteServidor();
  const pastas = ouFalha(
    "as pastas do portal",
    await supabase
      .from("portal_pastas")
      .select("id, nome")
      .eq("client_id", clienteId)
      .order("ordem")
      .order("nome"),
  );
  const ids = pastas.map((p) => p.id);
  const vinculos =
    ids.length === 0
      ? []
      : ouFalha(
          "as demandas nas pastas",
          await supabase
            .from("portal_pasta_demandas")
            .select("task_id, pasta_id")
            .in("pasta_id", ids),
        );
  const pastaDaDemanda: Record<string, string> = {};
  for (const v of vinculos) pastaDaDemanda[v.task_id] = v.pasta_id;
  return { pastas, pastaDaDemanda };
}
