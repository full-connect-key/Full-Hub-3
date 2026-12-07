import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { listarPortaisDeClientes } from "@/lib/dados/portais-de-clientes";

import { PortaisDeClientes } from "./grade";

export const metadata: Metadata = { title: "Portal do Cliente" };

const ROTA = "/painel/portais";

export default async function PaginaDePortaisDeClientes() {
  await exigirAcessoARota(ROTA);

  const clientes = await listarPortaisDeClientes();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Portal do Cliente"
        subtitulo={
          clientes.length === 1
            ? "1 cliente ativo"
            : `${clientes.length} clientes ativos`
        }
      />

      <p className="text-text-secondary max-w-prose text-sm">
        Abrir um portal mostra a tela que aquele cliente vê, em modo leitura e
        em uma aba nova. Você continua conectado como você — a visita fica
        registrada na ficha dele.
      </p>

      <PortaisDeClientes clientes={clientes} />
    </div>
  );
}
