"use server";

import { z } from "zod";

import { buscarNaPlataforma } from "@/lib/dados/busca";
import { exigirEquipeNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { MINIMO_PARA_BUSCAR, type GrupoDaBusca } from "@/lib/dominio/busca";

export async function buscarNoPainel(
  termo: unknown,
): Promise<Resultado<{ grupos: GrupoDaBusca[]; termo: string }>> {
  return executarAcao("buscarNoPainel", async () => {
    await exigirEquipeNaAcao();

    // TERMO CURTO OU INVÁLIDO DEVOLVE VAZIO, e não recusa: quem está digitando
    // passa pelo primeiro caractere sempre, e uma recusa ali seria um toast por
    // tecla. `recusaDeValidacao` existe para o campo que a pessoa terminou de
    // preencher; aqui o campo está sendo preenchido.
    const validado = z.string().safeParse(termo);
    const limpo = validado.success ? validado.data.trim() : "";
    if (limpo.length < MINIMO_PARA_BUSCAR) {
      return sucesso("", { grupos: [], termo: limpo });
    }

    // O TERMO VOLTA JUNTO, e não é redundância: as respostas chegam fora de
    // ordem quando alguém digita rápido, e sem ele a paleta desenharia o
    // resultado de "mun" depois de a pessoa já ter escrito "mundo verde".
    return sucesso("", { grupos: await buscarNaPlataforma(limpo), termo: limpo });
  });
}
