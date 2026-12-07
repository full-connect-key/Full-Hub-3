import "server-only";

import { obterSessao } from "@/lib/auth/dal";
import { ouFalha } from "@/lib/dados/consulta";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { TourStatus, UserRole } from "@/lib/supabase/database.types";
import type { ProgressoDeTour } from "@/lib/tour/passos";

export async function meusTours(): Promise<ProgressoDeTour[]> {
  const sessao = await obterSessao();
  if (!sessao) return [];

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("tour_progresso")
    .select("tour_id, versao, status, passo_atual, finalizado_em")
    .eq("user_id", sessao.usuarioId);

  if (error) {
    console.error("[consulta:meus tours]", error);
    return [];
  }

  return (data ?? []).map((linha) => ({
    tourId: linha.tour_id,
    versao: linha.versao,
    status: linha.status,
    passoAtual: linha.passo_atual,
    finalizadoEm: linha.finalizado_em,
  }));
}

export type LinhaDoAcompanhamentoDeTour = {
  userId: string;
  pessoa: string;
  role: UserRole;
  tourId: string | null;
  status: TourStatus | null;
  passoAtual: number | null;
  pulados: string[];
  semAncora: string[];
};

export async function acompanhamentoDosTours(): Promise<
  LinhaDoAcompanhamentoDeTour[]
> {
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "o acompanhamento dos tours",
    await supabase.rpc("tour_acompanhamento"),
  );

  return linhas.map((l) => ({
    userId: l.user_id,
    pessoa: l.pessoa,
    role: l.role,
    tourId: l.tour_id,
    status: l.status,
    passoAtual: l.passo_atual,
    pulados: l.passos_pulados ?? [],
    semAncora: l.passos_sem_ancora ?? [],
  }));
}
