import "server-only";

import { headers } from "next/headers";

import { criarClienteAdmin, servicoConfigurado } from "@/lib/supabase/admin";

import { ErroDeAcao } from "./resultado";

export const LIMITES = {
  /**
   * Login por IP. Dez em quinze minutos é muito acima de quem erra a senha
   * e muito abaixo de quem está adivinhando.
   */
  loginPorIp: { max: 10, janelaSegundos: 15 * 60 },
  loginPorEmail: { max: 20, janelaSegundos: 30 * 60 },
  recuperacaoPorEmail: { max: 5, janelaSegundos: 60 * 60 },
  /** Recuperação por IP, para quem varre uma lista de e-mails. */
  recuperacaoPorIp: { max: 15, janelaSegundos: 60 * 60 },
  comentario: { max: 20, janelaSegundos: 60 },
} as const;

export type Limite = {
  permitido: boolean;
  /** Quanto falta para a janela virar. Vira a frase que a pessoa lê. */
  espereSegundos: number;
};

const LIBERADO: Limite = { permitido: true, espereSegundos: 0 };

let avisouQueEstaDesligado = false;

export async function enderecoDeQuemChama(): Promise<string | null> {
  const h = await headers();

  const real = h.get("x-real-ip")?.trim();
  if (real) return real;

  const encaminhado = h.get("x-forwarded-for");
  if (encaminhado) {
    const partes = encaminhado
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const ultima = partes[partes.length - 1];
    if (ultima) return ultima;
  }

  return null;
}

export async function consumirTentativa(
  chave: string,
  limite: { max: number; janelaSegundos: number },
): Promise<Limite> {
  if (!servicoConfigurado()) {
    if (!avisouQueEstaDesligado) {
      avisouQueEstaDesligado = true;
      console.error(
        "[limite] SUPABASE_SERVICE_ROLE_KEY não configurada: o limite de " +
          "tentativas está DESLIGADO. Login e recuperação de senha aceitam " +
          "repetição sem contar.",
      );
    }
    return LIBERADO;
  }

  try {
    const admin = criarClienteAdmin();
    const { data, error } = await admin.rpc("consumir_tentativa", {
      p_chave: chave,
      p_max: limite.max,
      p_janela: `${limite.janelaSegundos} seconds`,
    });

    if (error) {
      console.error(`[limite:${chave}] o contador recusou:`, error);
      return LIBERADO;
    }

    const linha = data?.[0];
    if (!linha) {
      console.error(`[limite:${chave}] o contador não devolveu linha nenhuma.`);
      return LIBERADO;
    }

    return {
      permitido: linha.permitido,
      espereSegundos: linha.espere_segundos,
    };
  } catch (erro) {
    console.error(`[limite:${chave}] o contador falhou:`, erro);
    return LIBERADO;
  }
}

export async function perdoarTentativas(chave: string): Promise<void> {
  if (!servicoConfigurado()) return;

  try {
    const admin = criarClienteAdmin();
    const { error } = await admin.rpc("perdoar_tentativas", { p_chave: chave });
    if (error) console.error(`[limite:${chave}] não deu para perdoar:`, error);
  } catch (erro) {
    console.error(`[limite:${chave}] não deu para perdoar:`, erro);
  }
}

export function esperePor(segundos: number): string {
  if (segundos <= 60) return "alguns instantes";
  const minutos = Math.ceil(segundos / 60);
  if (minutos === 1) return "1 minuto";
  if (minutos < 60) return `${minutos} minutos`;
  const horas = Math.ceil(minutos / 60);
  return horas === 1 ? "1 hora" : `${horas} horas`;
}

export async function exigirCotaDeComentario(usuarioId: string): Promise<void> {
  const cota = await consumirTentativa(`comentario:${usuarioId}`, LIMITES.comentario);
  if (cota.permitido) return;

  throw new ErroDeAcao(
    `Muitos comentários seguidos. Aguarde ${esperePor(cota.espereSegundos)}.`,
  );
}
