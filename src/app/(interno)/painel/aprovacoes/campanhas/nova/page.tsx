import { tiposDeEntregavel } from "@/lib/dados/campanhas";
import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { forbidden } from "next/navigation";

import { exigirAcessoARota } from "@/lib/auth/dal";
import { listarClientes } from "@/lib/dados/clientes";
import { listarEquipeAtiva } from "@/lib/dados/equipe";
import { listarWorkflows } from "@/lib/dados/workflows";
import { vertentesDasContas } from "@/lib/dados/vertentes";
import { souDoAtendimento } from "@/lib/dados/minhas-tasks";
import { pedido } from "@/lib/dados/solicitacoes";
import { composicaoDoPedido } from "@/lib/dominio/campanhas";
import { briefingDoPedido, camposDoRoteiro } from "@/lib/dominio/solicitacoes";

import { FormularioDeCampanha } from "./formulario";

export const metadata: Metadata = { title: "Nova campanha" };

export default async function PaginaDeNovaCampanha({
  searchParams,
}: {
  searchParams: Promise<{ pedido?: string }>;
}) {
  await exigirAcessoARota("/painel/aprovacoes");

  if (!(await souDoAtendimento())) forbidden();

  // OS MODELOS DE CAMPANHA SAÍRAM (0157), por decisão do usuário: *"pode
  // excluir os modelos de campanha e deixe só o workflow"*. A tela de montar
  // modelo não existe mais, então eles não tinham como ser editados nem
  // apagados — e o seletor oferecia uma lista que ninguém mantinha.
  const tiposCadastrados = await tiposDeEntregavel();
  const [clientes, workflows, pessoas] = await Promise.all([
    listarClientes(),
    listarWorkflows(),
    listarEquipeAtiva(),
  ]);

  const vertentesPorConta = await vertentesDasContas(
    clientes.filter((c) => c.ativo).map((c) => c.id),
  );

  const { pedido: pedidoId } = await searchParams;
  const oPedido = pedidoId ? await pedido(pedidoId) : null;

  const prefill = oPedido
    ? {
        id: oPedido.id,
        clienteId: oPedido.client_id,
        nome: oPedido.titulo,
        vertenteId: oPedido.vertente_id,
        inicio: oPedido.campanha_inicio,
        fim: oPedido.campanha_fim,
        // O BRIEFING SAI DA MESMA FUNÇÃO QUE `converterEmDemanda` USA, e é por
        // isso que ela mora em `lib/dominio/`: as duas rotas de conversão
        // dizem a mesma coisa sobre o mesmo pedido, e a que divergiria seria
        // esta, que se abre menos.
        briefingTexto: briefingDoPedido(
          { ...oPedido, empresa: oPedido.empresa },
          camposDoRoteiro(oPedido.roteiro?.campos_json),
        ),
        composicao: composicaoDoPedido(oPedido.composicao),
      }
    : undefined;

  return (
    <div className="space-y-8">
      <div>
        <PageHeader title="Nova campanha" />
      </div>

      {oPedido ? (
        <p className="bg-accent text-accent-foreground flex flex-wrap items-center gap-2 rounded-lg p-3 text-sm">
          <Megaphone aria-hidden className="size-4 shrink-0" />
          <span>
            Os campos vieram do pedido de <strong>{oPedido.empresa}</strong>.
            Edite o que precisar — ao criar a campanha, o pedido passa a
            aparecer como em produção para o cliente.
          </span>
          <Link
            href={`/painel/solicitacoes/${oPedido.id}`}
            className="font-medium underline underline-offset-2"
          >
            Ver o pedido
          </Link>
        </p>
      ) : null}

      <FormularioDeCampanha
        clientes={clientes
          .filter((c) => c.ativo)
          .map((c) => ({ id: c.id, nome: c.nome_empresa }))}
        templates={[]}
        workflows={workflows
          .filter((w) => w.ativo && w.workflow !== null)
          .map((w) => ({
            id: w.id,
            // O NOME DIZ DE QUEM É quando o workflow é de uma conta: no
            // seletor de uma campanha da Mundo Verde, "Campanha" da Óptica
            // Visão e "Campanha" da casa seriam duas linhas iguais.
            nome: w.cliente ? `${w.nome} · ${w.cliente.nome_empresa}` : w.nome,
            descricao: w.descricao,
            etapas: w.workflow!.etapas,
          }))}
        tipos={tiposCadastrados
          .filter((t) => t.ativo)
          .map((t) => ({ nome: t.nome, clienteId: t.clienteId }))}
        pessoas={pessoas.map((p) => ({
          id: p.id,
          nome: p.nome,
          funcao: p.funcao,
          avatar: "avatar_url" in p ? ((p.avatar_url as string | null) ?? null) : null,
        }))}
        pedido={prefill}
        vertentes={Object.fromEntries(
          [...vertentesPorConta].map(([conta, lista]) => [
            conta,
            // SÓ AS ATIVAS, e aqui não há a exceção da "já escolhida" que
            // `vertentesParaEscolher()` faz: uma campanha que está nascendo
            // não aponta para frente nenhuma ainda.
            lista
              .filter((v) => v.ativa)
              .map((v) => ({ id: v.id, nome: v.nome })),
          ]),
        )}
      />
    </div>
  );
}
