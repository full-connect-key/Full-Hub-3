import { redirect } from "next/navigation";

import { obterSessao } from "@/lib/auth/dal";
import { rotaInicialDoRole } from "@/lib/auth/roles";

export default async function Raiz() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  redirect(rotaInicialDoRole(sessao.profile.role));
}
