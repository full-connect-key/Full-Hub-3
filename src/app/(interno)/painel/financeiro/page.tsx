import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { listarClientes } from "@/lib/dados/clientes";
import {
  financeiroLiberado,
  gastosVencidos,
  lancamentosDaCompetencia,
  listarCategorias,
  podeFinanceiro,
} from "@/lib/dados/financeiro";
import { filaDeNotas, pedidosDeNota } from "@/lib/dados/notas-fiscais";
import { competenciaDaChave } from "@/lib/dominio/financeiro";
import { porColunaDaFila } from "@/lib/dominio/notas-fiscais";

import { AbasDoFinanceiro } from "./abas";
import { EntrarNoFinanceiro } from "./entrar";
import { NotasRecebidas } from "./notas-recebidas";
import { PedirNotas } from "./pedir-notas";
import { Softwares } from "./softwares";
import { lerAba } from "./vocabulario";
import { hojeNaAgencia } from "@/lib/dominio/datas";

export const metadata: Metadata = { title: "Financeiro" };

export default async function PaginaDoFinanceiro({
  searchParams,
}: PageProps<"/painel/financeiro">) {
  await exigirAcessoARota("/painel/financeiro");
  // QUEM NÃO ESTÁ NA LISTA NEM SABE QUE A PÁGINA EXISTE (0221): 404, e não
  // "sem permissão". Quem está na lista e não entra direto redigita a senha.
  if (!(await podeFinanceiro())) notFound();
  if (!(await financeiroLiberado())) return <EntrarNoFinanceiro />;
  const parametros = await searchParams;

  const aba = lerAba(parametros.aba);

  // Hoje e a competência saem daqui e descem prontos. Se cada tela lesse o
  // próprio relógio, o navegador em outro fuso classificaria um vencimento
  // como atrasado enquanto o contador do cartão ainda o daria em dia.
  const hojeISO = hojeNaAgencia();
  const mes = typeof parametros.mes === "string" ? parametros.mes : undefined;
  const competencia = competenciaDaChave(mes, hojeISO);

  // O ÚLTIMO PEDIDO DESTE MÊS DESCE COM A PÁGINA, e não é buscado pelo
  // diálogo: ele responde "eu já pedi?", que é a pergunta de quem está olhando
  // o botão — buscá-la ao abrir faria a resposta chegar depois da dúvida.
  // O PEDIDO É SEMPRE DO MÊS ANTERIOR (pedido do usuário), então o "eu já
  // pedi?" também é desse mês, e não do mês que a tela mostra.
  const [anoHoje, mesHoje] = hojeISO.split("-").map(Number);
  const mesDoPedido =
    mesHoje === 1
      ? `${anoHoje - 1}-12-01`
      : `${anoHoje}-${String(mesHoje - 1).padStart(2, "0")}-01`;
  const pedidos = await pedidosDeNota(mesDoPedido);

  const fila = await filaDeNotas();
  const aConferir = porColunaDaFila(fila).enviada.length;

  return (
    <div className="space-y-6">
      {/* Sem `PageHeader`: a topbar já diz "Financeiro". O botão subiu para
          a barra de contexto e o `<h1>` mora nela, invisível. */}
      <AbasDoFinanceiro
        atual={aba}
        aConferir={aConferir}
        acoes={
          <PedirNotas
            competencia={competencia}
            hojeISO={hojeISO}
            pedidoAnterior={
              pedidos[0]
                ? {
                    quantasPessoas: pedidos[0].quantasPessoas,
                    criadoEm: pedidos[0].criadoEm,
                  }
                : null
            }
          />
        }
      />

      {aba === "notas" ? (
        <NotasRecebidas notas={fila} />
      ) : (
        <Suspense
          key={competencia}
          fallback={<LoadingSkeleton variant="table" rows={6} />}
        >
          <ConteudoDosGastos competencia={competencia} hojeISO={hojeISO} />
        </Suspense>
      )}
    </div>
  );
}

async function ConteudoDosGastos({
  competencia,
  hojeISO,
}: {
  competencia: string;
  hojeISO: string;
}) {
  const [gastos, vencidos, clientes, categorias] = await Promise.all([
    lancamentosDaCompetencia(competencia, hojeISO),
    gastosVencidos(hojeISO),
    listarClientes(),
    listarCategorias(),
  ]);

  return (
    <Softwares
      gastos={gastos}
      vencidos={vencidos}
      // Cliente desativado continua na lista de filtro: o histórico dele
      // existe, e escondê-lo faria o gasto antigo sumir do filtro sem sumir
      // do total.
      clientes={clientes.map((c) => ({
        id: c.id,
        nome_empresa: c.nome_empresa,
      }))}
      categorias={categorias}
      competencia={competencia}
      hojeISO={hojeISO}
    />
  );
}
