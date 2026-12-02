import type { Instrumentation } from "next";

/**
 * O ERRO DO SERVIDOR VAI PARA O BANCO (0217): em produção a tela só mostra o
 * código do erro, e a mensagem ficava no log da hospedagem. Aqui ela é gravada
 * em `erros_do_servidor`, com a chave de serviço. Nunca derruba a requisição.
 */
export const onRequestError: Instrumentation.onRequestError = async (
  err,
  request,
  context,
) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return;
  const erro = err as { message?: string; stack?: string; digest?: string };
  try {
    await fetch(`${url}/rest/v1/erros_do_servidor`, {
      method: "POST",
      headers: {
        apikey: chave,
        Authorization: `Bearer ${chave}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        digest: erro?.digest ?? null,
        mensagem: String(erro?.message ?? err).slice(0, 2000),
        pilha: (erro?.stack ?? "").slice(0, 8000),
        caminho: request.path,
        metodo: request.method,
        rota: context.routePath,
      }),
    });
  } catch {
    // Gravar o erro nunca pode virar um segundo erro.
  }
};
