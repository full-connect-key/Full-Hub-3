import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { exigirCliente } from "@/lib/auth/dal";
import { campanhasParaEscolher } from "@/lib/dados/campanhas";
import { obterMinhasEmpresas } from "@/lib/dados/clientes";
import {
  contaAceitaPedidos,
  meusPedidos,
  tiposDePedido,
} from "@/lib/dados/solicitacoes";
import { ListaDePedidos } from "./lista";
import { PainelDeNovaSolicitacao } from "./painel-de-nova-solicitacao";

export const metadata: Metadata = { title: "Solicitações" };

async function Conteudo() {
  const [pedidos, empresas, tipos, campanhas] = await Promise.all([
    meusPedidos(),
    obterMinhasEmpresas(),
    tiposDePedido(),
    // SEM `clienteId`: o RLS já recorta por empresa, e quem responde por duas
    // contas precisa das duas listas — o formulário filtra pela empresa que
    // estiver escolhida no momento.
    campanhasParaEscolher(),
  ]);

  // COM MAIS DE UMA EMPRESA, o botão aparece se QUALQUER uma aceitar — e a
  // escolha de qual acontece no formulário, que é onde ela decide alguma
  // coisa. Perguntar aqui poria um seletor de empresa acima de uma lista que
  // já mostra as duas.
  const aceitam = await Promise.all(
    empresas.map((e) => contaAceitaPedidos(e.id)),
  );

  // SÓ AS EMPRESAS QUE ACEITAM entram no painel: o formulário pergunta para
  // qual delas é o pedido, e oferecer a desligada seria oferecer um caminho
  // que o `with check` da policy recusa no clique de enviar.
  const podeAbrir = empresas.filter((_, i) => aceitam[i]);

  return (
    <>
      <ListaDePedidos
        pedidos={pedidos}
        base="/portal"
        podeAbrir={podeAbrir.length > 0}
      />

      {podeAbrir.length > 0 ? (
        <PainelDeNovaSolicitacao
          empresas={podeAbrir}
          tipos={tipos.filter((t) => t.ativo)}
          campanhas={campanhas}
          base="/portal"
        />
      ) : null}
    </>
  );
}

export default async function Pagina({
  searchParams,
}: PageProps<"/portal/solicitacoes">) {
  await exigirCliente();
  // `searchParams` continua sendo aguardado porque o painel de nova
  // solicitação lê `?novo=1` de dentro dele, no cliente — o que esta função
  // deixou de ler é o `?fase=`.
  await searchParams;

  return (
    <div className="space-y-6">
      <PageHeader title="Solicitações" />

      <Suspense fallback={<LoadingSkeleton variant="table" rows={4} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}
