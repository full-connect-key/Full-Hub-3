import "server-only";

import { ouFalha } from "@/lib/dados/consulta";
import type { DiaDeDisponibilidade, ItemDoDia } from "@/lib/dominio/disponibilidade";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function disponibilidadeDe(
  userId: string,
  inicio: string,
  fim: string,
  projetando = true,
): Promise<DiaDeDisponibilidade[]> {
  const supabase = await criarClienteServidor();

  const linhas = ouFalha(
    "disponibilidade de alguém",
    await supabase.rpc("disponibilidade", {
      p_user_id: userId,
      p_inicio: inicio,
      p_fim: fim,
      // OS DOIS VÃO EXPLÍCITOS mesmo tendo default, porque quem lê a chamada
      // precisa ver o que ela pede. `distribuida` é a estimativa repartida
      // pela janela da etapa; o outro modo responde o que VENCE no dia, que é
      // a outra pergunta e tem outra tela.
      p_modo: "distribuida",
      p_incluir_concluidas: false,
      p_daqui_pra_frente: projetando,
    }),
  );

  return (linhas ?? []).map((l) => ({
    data: l.data,
    diaUtil: l.dia_util,
    capacidadeMinutos: l.capacidade_minutos,
    indisponivelMotivo: l.indisponivel_motivo,
    cargaMinutos: l.carga_minutos,
    etapas: l.etapas_count,
    entregas: l.entregas_count,
    entregasMinutos: l.entregas_minutos,
    ocupacaoPct: l.ocupacao_pct,
    evento: l.evento,
    itens: itensDoDia(l.itens),
  }));
}

function itensDoDia(bruto: unknown): ItemDoDia[] {
  if (!Array.isArray(bruto)) return [];

  const itens: ItemDoDia[] = [];
  for (const linha of bruto) {
    if (typeof linha !== "object" || linha === null) continue;
    const item = linha as Record<string, unknown>;
    if (typeof item.id !== "string" || typeof item.titulo !== "string") continue;
    itens.push({
      id: item.id,
      titulo: item.titulo,
      cliente: typeof item.cliente === "string" ? item.cliente : null,
      minutos: typeof item.minutos === "number" ? item.minutos : 0,
      prazo: typeof item.prazo === "string" ? item.prazo : null,
    });
  }
  return itens;
}
