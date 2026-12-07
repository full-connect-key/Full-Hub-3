import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { exigirEquipe } from "@/lib/auth/dal";
import { obterClientePeloSlug } from "@/lib/dados/portais-de-clientes";
import { meusPedidos } from "@/lib/dados/solicitacoes";

import { ListaDePedidos } from "../../(meu)/solicitacoes/lista";

export const metadata: Metadata = { title: "Pedidos do cliente" };

async function Conteudo({
  clienteId,
  base,
}: {
  clienteId: string;
  base: string;
}) {
  const pedidos = await meusPedidos(clienteId);
  return (
    <ListaDePedidos
      pedidos={pedidos}
      base={base}
      podeAbrir={false}
      somenteLeitura
    />
  );
}

export default async function Pagina({
  params,
}: PageProps<"/portal/[slug]/solicitacoes">) {
  // A guarda e o registro da visita estão no layout de /portal/[slug].
  const { slug } = await params;
  const [, cliente] = await Promise.all([
    exigirEquipe(),
    obterClientePeloSlug(slug),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Solicitações" />

      {/* O `?fase=` SAIU COM AS ABAS, pela razão escrita na tela do cliente:
          a coluna do quadro é a fase. */}
      <Suspense fallback={<LoadingSkeleton variant="table" rows={4} />}>
        <Conteudo clienteId={cliente?.id ?? ""} base={`/portal/${slug}`} />
      </Suspense>
    </div>
  );
}
