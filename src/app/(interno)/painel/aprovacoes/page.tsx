import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { ehGestor } from "@/lib/auth/roles";
import { listarClientes } from "@/lib/dados/clientes";
import { souDoAtendimento } from "@/lib/dados/minhas-tasks";
import {
  campanhasDoCliente,
  entregaveisDaCampanha,
} from "@/lib/dados/campanhas";
import {
  emArvore,
  folhas,
  periodoCurto,
  progresso,
  ROTULO_DA_CAMPANHA,
} from "@/lib/dominio/campanhas";

import { ApagarCampanha } from "./apagar-campanha";
import { ClientesDasCampanhas } from "./clientes-das-campanhas";
import { CapaDaCampanha } from "./capa-da-campanha";

export const metadata: Metadata = { title: "Campanhas" };

export default async function PaginaDeAprovacoes({
  searchParams,
}: PageProps<"/painel/aprovacoes">) {
  const sessao = await exigirAcessoARota("/painel/aprovacoes");
  const parametros = await searchParams;

  const podeApagar = ehGestor(sessao.profile.role);

  const podeAbrir = await souDoAtendimento();

  const [todas, clientes] = await Promise.all([
    campanhasDoCliente(),
    listarClientes(),
  ]);

  const quantasPorCliente = new Map<string, number>();
  for (const c of todas) {
    quantasPorCliente.set(
      c.clienteId,
      (quantasPorCliente.get(c.clienteId) ?? 0) + 1,
    );
  }

  // ID DESCONHECIDO VOLTA PARA "Todas", como `ehVisao()` volta para o mês e
  // `lerMes()` normaliza: parâmetro torto na URL cai no padrão, nunca numa
  // tela que não se explica.
  const pedido =
    typeof parametros.cliente === "string" ? parametros.cliente : null;
  const escolhido =
    pedido && clientes.some((c) => c.id === pedido) ? pedido : null;

  const campanhas = escolhido
    ? todas.filter((c) => c.clienteId === escolhido)
    : todas;
  const arvores = await Promise.all(
    campanhas.map((c) => entregaveisDaCampanha(c.id)),
  );

  const nomeEscolhido = escolhido
    ? (clientes.find((c) => c.id === escolhido)?.nome_empresa ?? null)
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campanhas"
        actions={
          <div className="flex flex-wrap gap-2">
            {/* O CADASTRO DOS TIPOS (0167) mora aqui: é a tela de quem abre
                campanha, e a entrada "Campanhas" não tem submenu. */}
            <Button asChild variant="outline">
              <Link href="/painel/aprovacoes/tipos">Tipos de entregável</Link>
            </Button>
            {podeAbrir ? (
              <Button asChild>
                <Link href="/painel/aprovacoes/campanhas/nova">
                  <Plus aria-hidden className="size-4" />
                  Nova campanha
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
        <ClientesDasCampanhas
          clientes={clientes.map((c) => ({
            id: c.id,
            nome: c.nome_empresa,
            quantas: quantasPorCliente.get(c.id) ?? 0,
          }))}
          total={todas.length}
          escolhido={escolhido}
        />

        <div>
          {campanhas.length === 0 ? (
            <EmptyState
              title={
                nomeEscolhido
                  ? `Nenhuma campanha da ${nomeEscolhido}`
                  : "Nenhuma campanha aberta"
              }
              description={
                /* O VAZIO FILTRADO DIZ OUTRA COISA do vazio da agência: "abra a
               primeira" numa conta sem campanha, com outras oito abertas ao
               lado, é a tela afirmando que nada existe. A coluna continua
               mostrando onde há. */
                nomeEscolhido
                  ? "Esta conta não tem campanha por aqui. As outras continuam na coluna ao lado."
                  : podeAbrir
                    ? "Abra a primeira e a estrutura de entregáveis nasce junto, a partir de um modelo."
                    : "Quando o Atendimento abrir uma campanha, as peças que forem suas aparecem aqui."
              }
            />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {campanhas.map((campanha, i) => {
                const conta = progresso(folhas(emArvore(arvores[i])));
                // O TÍTULO ABRE A TELA DE PRODUÇÃO, e não mais o portal daquele
                // cliente. Era o portal porque a tela de cá não existia; agora
                // existe, e é onde a equipe sobe arquivo, escreve a justificativa
                // e envia. O portal continua a um clique, no topo de lá.
                const href = `/painel/aprovacoes/campanhas/${campanha.id}`;

                return (
                  <li
                    key={campanha.id}
                    className="bg-surface-card rounded-card shadow-cartao hover:border-accent-strong relative flex flex-col gap-3 border p-4 transition-colors"
                  >
                    {/* O CARTÃO INTEIRO ABRE A CAMPANHA (pedido do usuário): o
                        link do título se estica por cima do cartão, e os botões
                        da capa e do pé ficam acima dele. */}
                    <div className="relative z-10">
                      <CapaDaCampanha
                        campanhaId={campanha.id}
                        clienteId={campanha.clienteId}
                        nome={campanha.nome}
                        capaAssinada={campanha.capaAssinada}
                        temCapa={Boolean(campanha.capaUrl)}
                        podeTrocar
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <Link
                        href={href}
                        className="hover:text-accent-strong block text-[15px] font-bold tracking-[-0.015em] transition-colors after:absolute after:inset-0 after:content-['']"
                      >
                        {campanha.nome}
                      </Link>

                      <p className="text-text-muted text-sm tabular-nums">
                        {campanha.cliente}
                        <span aria-hidden> · </span>
                        {periodoCurto(campanha.dataInicio, campanha.dataFim)}
                        <span aria-hidden> · </span>
                        <span>{ROTULO_DA_CAMPANHA[campanha.status]}</span>
                      </p>
                    </div>

                    <div className="mt-auto flex items-center justify-between gap-2">
                      <p className="text-text-muted text-sm tabular-nums">
                        {conta.aprovados} de {conta.total} aprovados
                      </p>
                      {podeApagar ? (
                        <div className="relative z-10">
                          <ApagarCampanha
                            campanhaId={campanha.id}
                            nome={campanha.nome}
                            materiais={conta.total}
                            aprovados={conta.aprovados}
                          />
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
