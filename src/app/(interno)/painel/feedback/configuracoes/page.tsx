import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { configDoFeedback, gestoresAtivos } from "@/lib/dados/feedback";

import { FormularioDaConfig } from "./formulario";

export const metadata: Metadata = { title: "Configurações do feedback" };

export default async function Pagina() {
  await exigirAcessoARota("/painel/feedback/configuracoes");

  const [config, gestores] = await Promise.all([
    configDoFeedback(),
    gestoresAtivos(),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageHeader title="Configurações do feedback" />

      {config ? (
        <FormularioDaConfig config={config} gestores={gestores} />
      ) : (
        <p className="text-text-muted text-sm">
          A linha de configuração não foi encontrada. Aplique a migration 0075.
        </p>
      )}
    </div>
  );
}
