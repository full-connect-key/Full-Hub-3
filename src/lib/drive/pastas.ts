import "server-only";

import { criarClienteServidor } from "@/lib/supabase/server";

import { acharOuCriarPasta } from "./api";
import { driveConfigurado, pastaRaiz } from "./config";

export type PastaDaEntrega = {
  /** O endereço para gravar em `tasks.link_entrega`. */
  url: string;
  /** A pasta do cliente foi criada agora? Vira parte da frase na tela. */
  clienteNasceuAgora: boolean;
};

export async function pastaDaEntregaDaDemanda(
  clienteId: string,
  tituloDaDemanda: string,
): Promise<PastaDaEntrega> {
  if (!driveConfigurado()) {
    throw new Error(
      "Google Drive não configurado. Cole o endereço da pasta à mão, ou peça " +
        "para configurarem a integração em /status.",
    );
  }

  const supabase = await criarClienteServidor();

  const { data: cliente, error } = await supabase
    .from("clients")
    .select("id, nome_empresa, drive_folder_id")
    .eq("id", clienteId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!cliente) throw new Error("Cliente não encontrado.");

  let pastaDoCliente = cliente.drive_folder_id;
  let clienteNasceuAgora = false;

  if (!pastaDoCliente) {
    const criada = await acharOuCriarPasta(cliente.nome_empresa, pastaRaiz());
    pastaDoCliente = criada.id;
    clienteNasceuAgora = true;

    // `.select()` porque uma escrita barrada pelo RLS volta sem erro e sem
    // linha. Aqui o silêncio custaria caro de um jeito específico: a pasta
    // existiria no Drive, o id não ficaria gravado, e a próxima demanda
    // criaria OUTRA pasta para o mesmo cliente.
    const { data: gravado, error: erroGravar } = await supabase
      .from("clients")
      .update({ drive_folder_id: pastaDoCliente })
      .eq("id", clienteId)
      .select("id");

    if (erroGravar) throw new Error(erroGravar.message);
    if (!gravado || gravado.length === 0) {
      throw new Error(
        "A pasta foi criada no Drive, mas seu perfil não pode gravá-la na ficha " +
          "do cliente. Peça para a gestão colar o id lá.",
      );
    }
  }

  const daDemanda = await acharOuCriarPasta(tituloDaDemanda, pastaDoCliente);
  return { url: daDemanda.url, clienteNasceuAgora };
}
