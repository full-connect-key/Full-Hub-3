import type { Metadata } from "next";

import { DetalheDoEntregavel } from "@/components/portal/telas/detalhe-do-entregavel";
import { obterClientePeloSlug } from "@/lib/dados/portais-de-clientes";

export const metadata: Metadata = { title: "Material do cliente" };

export default async function EntregavelVistoPelaEquipe({
  params,
}: PageProps<"/portal/[slug]/campanhas/[id]/[entregavelId]">) {
  const { slug, id, entregavelId } = await params;
  const cliente = await obterClientePeloSlug(slug);

  return (
    <DetalheDoEntregavel
      entregavelId={entregavelId}
      campanhaId={id}
      base={`/portal/${slug}/campanhas`}
      clienteId={cliente?.id ?? ""}
      comoEquipe
      nomeDaEmpresa={cliente?.nome_empresa ?? "O cliente"}
      agora={new Date().toISOString()}
    />
  );
}
