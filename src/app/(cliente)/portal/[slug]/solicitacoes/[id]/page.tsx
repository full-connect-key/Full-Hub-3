import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { exigirEquipe } from "@/lib/auth/dal";
import { materiaisDaDemanda, prazosDoPortal } from "@/lib/dados/portal";
import { pedido } from "@/lib/dados/solicitacoes";

import { DetalheDoPedido } from "../../../(meu)/solicitacoes/[id]/detalhe";

export const metadata: Metadata = { title: "Pedido do cliente" };

export default async function Pagina({ params }: PageProps<"/portal/[slug]/solicitacoes/[id]">) {
  const { slug, id } = await params;
  await exigirEquipe();

  const dados = await pedido(id);
  if (!dados) notFound();

  const { hoje } = prazosDoPortal();
  const materiais = dados.demanda
    ? await materiaisDaDemanda(dados.client_id, dados.demanda.id)
    : [];

  return (
    <DetalheDoPedido
      pedido={dados}
      base={`/portal/${slug}`}
      hoje={hoje}
      materiais={materiais}
      somenteLeitura
    />
  );
}
