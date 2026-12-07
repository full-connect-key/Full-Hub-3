import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { prazosDeHoje } from "@/lib/dados/minhas-tasks";

import { DemonstracaoDeComponentes } from "./demonstracao";

export const metadata: Metadata = { title: "Componentes" };

export default async function PaginaDeComponentes() {
  await exigirAcessoARota("/painel/dev/componentes");

  return (
    <div className="space-y-10">
      <PageHeader
        title="Componentes compartilhados"
      />
      {/* O agora sai do servidor, como em toda tela: o Cronômetro da vitrine
          começa do mesmo instante no HTML entregue e na hidratação. */}
      <DemonstracaoDeComponentes agoraDoServidor={prazosDeHoje().agora} />
    </div>
  );
}
