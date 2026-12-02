import "server-only";

export const DESVIO_PADRAO = "delivered@resend.dev";

export const REMETENTE_PADRAO = "Full Hub <onboarding@resend.dev>";

/** A chave da API do Resend. Vazia quer dizer "não configurado". */
export function chaveDoResend(): string {
  return (process.env.RESEND_API_KEY ?? "").trim();
}

/** Dá para enviar alguma coisa? */
export function emailConfigurado(): boolean {
  return chaveDoResend().length > 0;
}

/** De quem a mensagem vem. */
export function remetente(): string {
  return (process.env.EMAIL_REMETENTE ?? "").trim() || REMETENTE_PADRAO;
}

export function envioAoVivo(): boolean {
  return (process.env.EMAIL_AO_VIVO ?? "").trim().toLowerCase() === "true";
}

/** Para onde vai tudo o que não pode ir para o destinatário de verdade. */
export function enderecoDeDesvio(): string {
  return (process.env.EMAIL_DESVIO ?? "").trim() || DESVIO_PADRAO;
}

export type Destino = {
  /** O endereço que o Resend vai receber. */
  para: string;
  /** Este envio foi desviado do destinatário de verdade? */
  desviado: boolean;
  /** Para quem ele iria se estivesse ao vivo. */
  pretendido: string;
};

export function destinoDoEnvio(pretendido: string): Destino {
  const limpo = pretendido.trim();

  if (envioAoVivo()) {
    return { para: limpo, desviado: false, pretendido: limpo };
  }

  return { para: enderecoDeDesvio(), desviado: true, pretendido: limpo };
}

export function assuntoDoEnvio(assunto: string, destino: Destino): string {
  return destino.desviado ? `[teste → ${destino.pretendido}] ${assunto}` : assunto;
}
