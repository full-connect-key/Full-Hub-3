"use server";

import { exigirEquipeNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { avaisEsperandoPorMim, type AvalEsperando } from "@/lib/dados/aprovacoes";

/**
 * A fila do aviso fixo, relida pela tela de tempos em tempos: é assim que o
 * cartão aparece sem recarregar a página e some quando alguém aprova.
 */
export async function lerAvaisEsperando(): Promise<Resultado<AvalEsperando[]>> {
  return executarAcao("lerAvaisEsperando", async () => {
    await exigirEquipeNaAcao();
    return sucesso("ok", await avaisEsperandoPorMim());
  });
}
