import "server-only";

import type { Resultado } from "./tipos";
import { traduzirErroDoBanco } from "./migration-pendente";

export type { Resultado } from "./tipos";

export function sucesso<T = undefined>(mensagem: string, dados?: T): Resultado<T> {
  return { ok: true, mensagem, dados };
}

export function falha<T = undefined>(error: string): Resultado<T> {
  return { ok: false, error: traduzirErroDoBanco(error) };
}

/**
 * Erro previsto de uma action: perfil sem permissão, registro inexistente,
 * confirmação que não confere. A mensagem é escrita para a pessoa ler.
 */
export class ErroDeAcao extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroDeAcao";
  }
}

function digestDe(erro: unknown): string {
  return typeof erro === "object" && erro !== null && "digest" in erro
    ? String((erro as { digest?: unknown }).digest ?? "")
    : "";
}

function ehRedirect(erro: unknown): boolean {
  return digestDe(erro).startsWith("NEXT_REDIRECT");
}

function ehForbidden(erro: unknown): boolean {
  return digestDe(erro).startsWith("NEXT_HTTP_ERROR_FALLBACK;403");
}

export function mensagemDeErro(erro: unknown): string {
  if (erro instanceof Error) return erro.message;
  return String(erro);
}

export async function executarAcao<T = undefined>(
  rotulo: string,
  fn: () => Promise<Resultado<T>>,
): Promise<Resultado<T>> {
  try {
    return await fn();
  } catch (erro) {
    if (ehRedirect(erro)) throw erro;

    if (ehForbidden(erro)) {
      console.error(`[acao:${rotulo}] acesso negado`);
      return falha("Seu perfil não permite esta ação.");
    }

    console.error(`[acao:${rotulo}] falhou:`, erro);

    if (erro instanceof ErroDeAcao) return falha(erro.message);
    return falha(mensagemDeErro(erro));
  }
}
