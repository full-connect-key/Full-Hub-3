import "server-only";

import { ouFalha } from "@/lib/dados/consulta";
import { competenciaDoMes, mesAnterior } from "@/lib/dominio/relatorio-do-social";
import type {
  NumeroDoRelatorio,
  RelatorioDoSocial,
} from "@/lib/dominio/relatorio-do-social";
import { PLATAFORMAS } from "@/lib/dominio/posts";
import type { PlataformaSocial } from "@/lib/supabase/database.types";
import { criarClienteServidor } from "@/lib/supabase/server";

export type RelatorioComNumeros = {
  relatorio: RelatorioDoSocial | null;
  numeros: NumeroDoRelatorio[];
  /** Os números do mês anterior PUBLICADO, para a comparação. */
  anteriores: NumeroDoRelatorio[];
};

export async function relatoriosDoMes(
  clienteIds: string[],
  mes: string,
): Promise<Map<string, RelatorioComNumeros>> {
  const limpos = [...new Set(clienteIds.filter(Boolean))];
  const mapa = new Map<string, RelatorioComNumeros>();
  if (limpos.length === 0) return mapa;

  const supabase = await criarClienteServidor();

  const relatorios: RelatorioDoSocial[] = ouFalha(
    "o relatório do social",
    await supabase
      .from("social_reports")
      .select("*")
      .in("client_id", limpos)
      .eq("competencia", competenciaDoMes(mes)),
  );
  if (relatorios.length === 0) return mapa;

  const numeros: NumeroDoRelatorio[] = ouFalha(
    "os números do relatório do social",
    await supabase
      .from("social_report_metrics")
      .select("*")
      .in(
        "report_id",
        relatorios.map((r) => r.id),
      ),
  );

  // O MÊS ANTERIOR SÓ É LIDO PARA QUEM TEM NÚMERO NESTE, e não para toda conta
  // da lista: a comparação é desenhada ao lado de um número, então uma conta
  // cujo mês está em branco não tem onde pôr o ganho.
  const comNumero = new Set(numeros.map((n) => n.report_id));
  const contasComNumero = relatorios
    .filter((r) => comNumero.has(r.id))
    .map((r) => r.client_id);

  const anteriores =
    contasComNumero.length > 0
      ? await numerosDoMesAnterior(supabase, contasComNumero, mes)
      : new Map<string, NumeroDoRelatorio[]>();

  for (const relatorio of relatorios) {
    mapa.set(relatorio.client_id, {
      relatorio,
      numeros: numeros.filter((n) => n.report_id === relatorio.id),
      anteriores: anteriores.get(relatorio.client_id) ?? [],
    });
  }
  return mapa;
}

export async function relatorioDoMes(
  clienteId: string,
  mes: string,
): Promise<RelatorioComNumeros> {
  const mapa = await relatoriosDoMes([clienteId], mes);
  return (
    mapa.get(clienteId) ?? { relatorio: null, numeros: [], anteriores: [] }
  );
}

async function numerosDoMesAnterior(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  clienteIds: string[],
  mes: string,
): Promise<Map<string, NumeroDoRelatorio[]>> {
  const porConta = new Map<string, NumeroDoRelatorio[]>();

  const antes: RelatorioDoSocial[] = ouFalha(
    "o relatório do mês anterior",
    await supabase
      .from("social_reports")
      .select("*")
      .in("client_id", clienteIds)
      .eq("competencia", competenciaDoMes(mesAnterior(mes)))
      .not("publicado_em", "is", null),
  );
  if (antes.length === 0) return porConta;

  const numeros: NumeroDoRelatorio[] = ouFalha(
    "os números do mês anterior do social",
    await supabase
      .from("social_report_metrics")
      .select("*")
      .in(
        "report_id",
        antes.map((r) => r.id),
      ),
  );

  for (const r of antes) {
    porConta.set(
      r.client_id,
      numeros.filter((n) => n.report_id === r.id),
    );
  }
  return porConta;
}

export async function estadoDosRelatorios(
  clienteIds: string[],
): Promise<Map<string, RelatorioDoSocial>> {
  const limpos = [...new Set(clienteIds.filter(Boolean))];
  if (limpos.length === 0) return new Map();

  const supabase = await criarClienteServidor();
  const linhas: RelatorioDoSocial[] = ouFalha(
    "os relatórios do social",
    await supabase
      .from("social_reports")
      .select("*")
      .in("client_id", limpos)
      .order("competencia", { ascending: false }),
  );

  // A CHAVE É `cliente|mes`, que é o `unique (client_id, competencia)` da
  // 0150 escrito do lado de cá: uma conta tem no máximo um relatório por mês,
  // e é isso que faz o mapa poder ser lido direto pela faixa de meses.
  const mapa = new Map<string, RelatorioDoSocial>();
  for (const l of linhas) {
    mapa.set(`${l.client_id}|${l.competencia.slice(0, 7)}`, l);
  }
  return mapa;
}

export async function redesDoMes(
  clienteId: string,
  mes: string,
): Promise<PlataformaSocial[]> {
  const supabase = await criarClienteServidor();

  const demanda: { id: string }[] = ouFalha(
    "a demanda do mês de social",
    await supabase
      .from("tasks")
      .select("id")
      .eq("client_id", clienteId)
      .eq("social_do_mes", `${mes}-01`)
      .limit(1),
  );
  if (demanda.length === 0) return [];

  const linhas: { plataformas: PlataformaSocial[] }[] = ouFalha(
    "as redes do mês de social",
    await supabase
      .from("posts")
      .select("plataformas")
      .eq("social_task_id", demanda[0].id),
  );

  const usadas = new Set(linhas.flatMap((l) => l.plataformas ?? []));
  return PLATAFORMAS.filter((p) => usadas.has(p));
}
