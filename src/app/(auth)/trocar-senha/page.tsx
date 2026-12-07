import type { Metadata } from "next";

import { exigirSessaoParaTrocarSenha } from "@/lib/auth/dal";
import { rotaInicialDoRole } from "@/lib/auth/roles";
import { redirect } from "next/navigation";

import { FormularioDeTroca } from "./formulario";

export const metadata: Metadata = { title: "Primeiro acesso" };

export default async function PaginaDeTrocaDeSenha() {
  const sessao = await exigirSessaoParaTrocarSenha();

  if (!sessao.profile.deve_trocar_senha) {
    redirect(rotaInicialDoRole(sessao.profile.role));
  }

  return <FormularioDeTroca nome={sessao.profile.nome} />;
}
