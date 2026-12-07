import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { ehSocio } from "@/lib/auth/roles";
import { modeloDoTermo } from "@/lib/dados/comodatos";

import { EditorDoTermo } from "./editor";

export const metadata: Metadata = { title: "Modelo do termo de comodato" };

export default async function Pagina() {
  const sessao = await exigirAcessoARota("/painel/comodatos");
  if (!ehSocio(sessao.profile.role)) forbidden();

  const corpo = await modeloDoTermo();

  return (
    <div className="space-y-6">
      <PageHeader title="Modelo do termo de comodato" />
      <p className="text-text-secondary max-w-2xl text-sm">
        Este é o texto que sai no termo de cada entrega. Mexer nele vale para as próximas: cada
        comodato guarda o texto do dia em que foi entregue.
      </p>
      <EditorDoTermo corpo={corpo} />
    </div>
  );
}
