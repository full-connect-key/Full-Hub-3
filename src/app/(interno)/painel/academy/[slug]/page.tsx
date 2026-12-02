import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { exigirAcessoARota } from "@/lib/auth/dal";
import { ehGestor } from "@/lib/auth/roles";
import { abrirItem, minhaAnotacao } from "@/lib/dados/academy";

import { DetalheDoItem } from "./detalhe";
import { Voltar } from "@/components/shared/voltar";

export const metadata: Metadata = { title: "Acervo" };

export default async function PaginaDoItem({
  params,
}: PageProps<"/painel/academy/[slug]">) {
  const sessao = await exigirAcessoARota("/painel/academy");
  const { slug } = await params;

  const aberto = await abrirItem(slug, sessao.usuarioId);
  if (!aberto) notFound();

  const anotacao = await minhaAnotacao(aberto.item.id, null, sessao.usuarioId);

  return (
    <div className="space-y-6">
      <Voltar para="/painel/academy" rotulo="Acervo" />

      <DetalheDoItem
        aberto={aberto}
        anotacaoInicial={anotacao}
        podeEditar={ehGestor(sessao.profile.role)}
      />
    </div>
  );
}
