import type { Metadata } from "next";
import Link from "next/link";

import { FormularioDeLogin } from "./formulario";
import { LinkDeEmailNaEntrada } from "./link-de-email";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaDeLogin({ searchParams }: PageProps<"/login">) {
  const { redirecionar, motivo, error_code: codigoDoErro } = await searchParams;

  /* O LINK DE E-MAIL QUE NÃO VALE MAIS. Quando o link de redefinir a senha
     expira ou já foi usado, o serviço de login devolve a pessoa para cá com
     `error_code=otp_expired` na URL — e a tela mostrava o formulário de
     entrar, calada, como se nada tivesse acontecido (relato do usuário). O
     link vale uma hora e uma vez só; alguns programas de e-mail o abrem
     sozinhos para conferir, e isso o gasta. */
  const linkVencido =
    codigoDoErro === "otp_expired" || codigoDoErro === "access_denied";

  return (
    <>
      <LinkDeEmailNaEntrada />
      {linkVencido ? (
        <div className="bg-warning-soft mb-4 space-y-2 rounded-lg border p-4 text-sm">
          <p className="font-bold">Este link não vale mais.</p>
          <p>
            O link de redefinir a senha expira em uma hora e só funciona uma
            vez. Peça um novo e abra o e-mail mais recente.
          </p>
          <Link
            href="/esqueci-senha"
            className="text-action-text block font-medium hover:underline"
          >
            Pedir um novo link
          </Link>
        </div>
      ) : null}
    <FormularioDeLogin
      destino={typeof redirecionar === "string" ? redirecionar : ""}
      saiuPorInatividade={motivo === "inatividade"}
    />
    </>
  );
}
