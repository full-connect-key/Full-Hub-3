"use client";

import { useEffect } from "react";

/**
 * Quando o link de redefinir a senha cai AQUI em vez de cair na tela dele
 * (acontece se o endereço de volta não estiver na lista do serviço de login),
 * a sessão vem no `#` da URL e a tela de entrar a ignorava. Isto a leva para
 * onde ela é lida.
 */
export function LinkDeEmailNaEntrada() {
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes("access_token=") && hash.includes("type=recovery")) {
      window.location.replace(`/redefinir-senha/entrar${hash}`);
    }
  }, []);
  return null;
}
