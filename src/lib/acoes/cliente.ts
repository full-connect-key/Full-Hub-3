"use client";

import { toast } from "sonner";

import type { Resultado } from "./tipos";

function ehAcaoDeOutroBuild(mensagem: string): boolean {
  return (
    mensagem.includes("Failed to find Server Action") ||
    mensagem.includes("was not found on the server")
  );
}

export async function chamarAcao<T>(
  executar: () => Promise<Resultado<T>>,
): Promise<Resultado<T>> {
  try {
    return await executar();
  } catch (erro) {
    console.error("[acao] a chamada não chegou ao fim:", erro);
    const detalhe = erro instanceof Error ? erro.message : String(erro);

    if (ehAcaoDeOutroBuild(detalhe)) {
      return {
        ok: false,
        error:
          "Esta página é de uma versão que saiu do ar. Recarregue (Ctrl+Shift+R) e refaça — nada foi gravado.",
      };
    }

    return {
      ok: false,
      error: `Não foi possível falar com o servidor: ${detalhe}`,
    };
  }
}

/**
 * Mostra o resultado e diz se deu certo, para a tela decidir o que fazer
 * depois. Erro sempre em toast vermelho com a mensagem real.
 */
export function mostrarResultado<T>(resultado: Resultado<T>): resultado is Extract<
  Resultado<T>,
  { ok: true }
> {
  if (!resultado.ok) {
    toast.error(resultado.error);
    return false;
  }
  toast.success(resultado.mensagem);
  return true;
}

/** Atalho para o caso mais comum: chamar, mostrar e devolver o resultado. */
export async function chamarEMostrar<T>(
  executar: () => Promise<Resultado<T>>,
): Promise<Resultado<T>> {
  const resultado = await chamarAcao(executar);
  mostrarResultado(resultado);
  return resultado;
}
