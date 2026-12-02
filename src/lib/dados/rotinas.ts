import "server-only";

import { criarClienteServidor } from "@/lib/supabase/server";

export async function rotinasAgendadas(): Promise<boolean> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("rotinas_agendadas");

  if (error) {
    // Sem a 0072 aplicada a RPC não existe, e o log precisa dizer isso: a tela
    // não quebra, e sem esta linha ninguém saberia por que ela insiste em
    // dizer que a geração é manual num banco onde o pg_cron está ligado.
    console.error("[consulta:rotinas agendadas]", error);
    return false;
  }

  return data === true;
}
