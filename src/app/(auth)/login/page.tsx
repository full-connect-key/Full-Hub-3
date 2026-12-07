import type { Metadata } from "next";
import Link from "next/link";

import { FormularioDeLogin } from "./formulario";
import { LinkDeEmailNaEntrada } from "./link-de-email";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaDeLogin({ searchParams }: PageProps<"/login">) {
  const { redirecionar, motivo, error_code: codigoDoErro } = await searchParams;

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
