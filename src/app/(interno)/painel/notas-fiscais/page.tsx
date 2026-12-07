import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { meusPedidosDeNota, minhasNotas } from "@/lib/dados/notas-fiscais";
import { mesesParaEmitir } from "@/lib/dominio/notas-fiscais";

import { FaixaDoPedido } from "./faixa-do-pedido";
import { MinhasNotas } from "./minhas-notas";

export const metadata: Metadata = { title: "Notas Fiscais" };

export default async function Pagina({
  searchParams,
}: PageProps<"/painel/notas-fiscais">) {
  const sessao = await exigirAcessoARota("/painel/notas-fiscais");
  const parametros = await searchParams;

  if (parametros.aba === "conferir") {
    // O FILTRO VIAJA JUNTO: o sino não o carrega, mas um link colado numa
    // conversa carrega — "olha as notas de setembro da Carla" é um endereço
    // que alguém mandou, e perdê-lo no caminho faria o redirect abrir a fila
    // inteira para quem pediu um recorte.
    const destino = new URLSearchParams();
    for (const chave of ["mes", "pessoa"]) {
      const valor = parametros[chave];
      if (typeof valor === "string") destino.set(chave, valor);
    }
    destino.set("aba", "notas");
    redirect(`/painel/financeiro?${destino.toString()}`);
  }

  // HOJE SAI DO SERVIDOR e desce pronto, como em toda tela do produto: se a
  // lista de meses fosse montada no navegador, quem estivesse num fuso à frente
  // veria um mês que ainda não terminou no topo do seletor.
  const agora = new Date();
  const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`;
  const hojeISO = `${hoje}-${String(agora.getDate()).padStart(2, "0")}`;

  return (
    <div className="space-y-6">
      <PageHeader title="Notas Fiscais" subtitulo="Só você e o sócio enxergam a sua." />

      {/* A FAIXA FICA ACIMA DA LISTA, e não dentro do diálogo de envio:
          quem abre esta tela precisa saber que foi cobrado ANTES de decidir
          se vai mandar algo hoje. Dentro do diálogo ela só apareceria para
          quem já tinha decidido. */}
      <FaixaDoPedido pedidos={await meusPedidosDeNota()} hojeISO={hojeISO} />

      <MinhasNotas
        notas={await minhasNotas()}
        usuarioId={sessao.usuarioId}
        mesesDisponiveis={mesesParaEmitir(hoje)}
      />
    </div>
  );
}
