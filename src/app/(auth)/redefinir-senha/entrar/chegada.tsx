"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { entrarPeloLinkDeEmail } from "@/lib/auth/acoes";

export function ChegadaDoLink() {
  const [erro, setErro] = useState<string | null>(null);
  const feito = useRef(false);

  useEffect(() => {
    if (feito.current) return;
    feito.current = true;

    void (async () => {
      const dados = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const acesso = dados.get("access_token");
      const renovacao = dados.get("refresh_token");

      // Tira os dados da barra de endereço antes de qualquer outra coisa.
      window.history.replaceState(null, "", window.location.pathname);

      if (!acesso || !renovacao) {
        await Promise.resolve();
        setErro(
          "Este link não vale mais. Ele expira em uma hora e só funciona uma vez.",
        );
        return;
      }

      const resposta = await entrarPeloLinkDeEmail(acesso, renovacao);
      if (resposta?.erro) setErro(resposta.erro);
    })();
  }, []);

  if (!erro) {
    return (
      <p className="text-text-secondary text-sm" role="status">
        Conferindo o seu link…
      </p>
    );
  }

  return (
    <div className="bg-warning-soft space-y-2 rounded-lg border p-4 text-sm">
      <p className="font-bold">Não foi possível abrir o link.</p>
      <p>{erro}</p>
      <Link
        href="/esqueci-senha"
        className="text-action-text block font-medium hover:underline"
      >
        Pedir um novo link
      </Link>
    </div>
  );
}
