import type { Metadata } from "next";

import { exigirAcessoARota } from "@/lib/auth/dal";
import { ehGestor } from "@/lib/auth/roles";
import { forbidden } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { FormularioDoItem } from "./formulario";
import { Voltar } from "@/components/shared/voltar";

export const metadata: Metadata = { title: "Novo item · Acervo" };

export default async function PaginaDeNovoItem() {
  const sessao = await exigirAcessoARota("/painel/academy");
  if (!ehGestor(sessao.profile.role)) forbidden();

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <Voltar para="/painel/academy" rotulo="Acervo" />

      <PageHeader title="Novo item" />

      <FormularioDoItem />
    </div>
  );
}
