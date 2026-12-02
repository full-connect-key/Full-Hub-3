import type { Metadata } from "next";
import { Suspense } from "react";

import { InicioDoPortal } from "@/components/portal/telas/inicio-do-portal";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { obterClientePeloSlug } from "@/lib/dados/portais-de-clientes";

export const metadata: Metadata = { title: "Portal do cliente" };

export default async function PaginaDoPortalDoCliente({
  params,
}: PageProps<"/portal/[slug]">) {
  const { slug } = await params;
  const cliente = await obterClientePeloSlug(slug);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[clamp(24px,3.4vw,34px)] leading-[1.1] font-bold tracking-[-0.045em] text-balance">
          {cliente?.nome_empresa ?? "Portal do cliente"}
        </h1>
      </div>

      <Suspense fallback={<LoadingSkeleton variant="table" rows={5} />}>
        <InicioDoPortal
          base={`/portal/${slug}`}
          clienteId={cliente?.id ?? ""}
          comoEquipe
          nome=""
        />
      </Suspense>
    </div>
  );
}
