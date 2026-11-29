import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { exigirEquipe } from "@/lib/auth/dal";
import { ehGestor } from "@/lib/auth/roles";
import { tiposDeEntregavel } from "@/lib/dados/campanhas";
import { listarClientes } from "@/lib/dados/clientes";
import { souDoAtendimento } from "@/lib/dados/minhas-tasks";

import { CadastroDeTipos } from "./cadastro";

export const metadata: Metadata = { title: "Tipos de entregável" };

export default async function PaginaDeTiposDeEntregavel() {
  const [{ profile }, tipos, clientes, podeEditar] = await Promise.all([
    exigirEquipe(),
    tiposDeEntregavel(),
    listarClientes(),
    souDoAtendimento(),
  ]);

  return (
    <div className="space-y-6">
      <Link
        href="/painel/aprovacoes"
        className="text-text-muted inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Campanhas
      </Link>
      <PageHeader title="Tipos de entregável" />
      <CadastroDeTipos
        tipos={tipos}
        contas={clientes
          .filter((c) => c.ativo)
          .map((c) => ({ id: c.id, nome: c.nome_empresa }))}
        podeEditar={podeEditar}
        podeApagar={ehGestor(profile.role)}
      />
    </div>
  );
}
