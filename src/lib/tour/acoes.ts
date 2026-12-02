"use server";

import { exigirSessaoNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { TourStatus } from "@/lib/supabase/database.types";

export type EstadoDoTour = {
  tourId: string;
  versao: number;
  status: TourStatus;
  passoAtual: number;
  /** Os passos que a PESSOA escolheu pular. */
  pulados: string[];
  /** Os passos cujo elemento não apareceu em 2s. É o alarme de tour quebrado. */
  semAncora: string[];
};

export async function salvarOTour(estado: EstadoDoTour): Promise<Resultado> {
  return executarAcao("salvarOTour", async () => {
    const sessao = await exigirSessaoNaAcao();
    const supabase = await criarClienteServidor();

    const { error } = await supabase.from("tour_progresso").upsert(
      {
        // `user_id` VEM DA SESSÃO e nunca do navegador, e isto não é zelo: o
        // `with check` da policy recusaria o de outra pessoa, mas a recusa
        // chegaria como erro de RLS numa tela que está só anotando um passo.
        // A trava é a policy; aqui é a pergunta certa.
        user_id: sessao.usuarioId,
        tour_id: estado.tourId,
        versao: estado.versao,
        status: estado.status,
        passo_atual: estado.passoAtual,
        passos_pulados: estado.pulados,
        passos_sem_ancora: estado.semAncora,
      },
      { onConflict: "user_id,tour_id" },
    );

    if (error) return falha(error.message);

    return sucesso("Pronto.");
  });
}
