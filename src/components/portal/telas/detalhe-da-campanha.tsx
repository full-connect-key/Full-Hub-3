import { andamentoDaCampanhaNoPortal } from "@/lib/dados/campanhas";
import { DemandasEmAndamento } from "@/components/portal/demandas-em-andamento";
import { demandasDaCampanha } from "@/lib/dados/demandas-do-portal";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Plus, TriangleAlert } from "lucide-react";

import { ArvoreDeEntregaveis } from "@/components/portal/arvore-de-entregaveis";
import { BarraDeProgresso } from "@/components/shared/barra-de-progresso";
import { CartaoDeNumero } from "@/components/shared/cartao-de-numero";
import { Button } from "@/components/ui/button";
import { CapaDoCartao } from "@/components/shared/capa-do-cartao";
import { EmptyState } from "@/components/shared/empty-state";
import {
  entregaveisDaCampanha,
  obterCampanha,
  urlsDosArquivos,
} from "@/lib/dados/campanhas";
import {
  alertaDePrazo,
  diasAte,
  duracaoEmDias,
  emArvore,
  folhas,
  pendentes,
  esperandoOCliente,
  periodoCurto,
  progresso,
  ROTULO_DA_CAMPANHA,
  visiveisNoPortal,
} from "@/lib/dominio/campanhas";

export async function DetalheDaCampanha({
  campanhaId,
  base,
  clienteId,
  hoje,
}: {
  campanhaId: string;
  base: string;
  clienteId: string | null;
  hoje: string;
}) {
  const campanha = await obterCampanha(campanhaId, clienteId ?? undefined);

  // 404 E NÃO 403, como no post: para quem não pode ver, a campanha não
  // existe. Um 403 confirmaria que existe uma campanha com aquele id.
  if (!campanha) notFound();

  const andamento = await andamentoDaCampanhaNoPortal(campanha.id);
  // Só as peças de verdade contam: quem tem sub-item é grupo, não entrega.
  const pais = new Set(andamento.map((a) => a.paiId).filter(Boolean));
  const pecasDaCampanha = andamento.filter((a) => !pais.has(a.id));
  const pecasEntregues = pecasDaCampanha.filter(
    (a) => a.status !== "em_producao",
  ).length;

  // AS DEMANDAS LIGADAS (0166) VÊM INTEIRAS, concluídas inclusive (0195):
  // dentro da campanha o que acabou é histórico e fica.
  const daCampanha = await demandasDaCampanha(campanha.id);
  const trabalhosConcluidos = daCampanha.filter((d) => d.concluida).length;

  const entregaveis = visiveisNoPortal(
    await entregaveisDaCampanha(campanha.id),
  );
  const arvore = emArvore(entregaveis);
  const itens = folhas(arvore);
  const conta = progresso(itens);

  const miniaturas = await urlsDosArquivos(itens.map((i) => i.thumbnailUrl));

  const esperando = esperandoOCliente(itens);
  const emAndamento = conta.total - conta.aprovados - esperando;

  const alerta = alertaDePrazo(campanha, pendentes(itens), hoje);
  const restantes = diasAte(campanha.dataFim, hoje);
  const faltamParaComecar = campanha.dataInicio
    ? diasAte(campanha.dataInicio, hoje)
    : 0;

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={base}
            className="text-text-muted hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors"
          >
            <ArrowLeft aria-hidden className="size-4" />
            Voltar às campanhas
          </Link>

          {base === "/portal/campanhas" ? (
            // `asChild` E NÃO CLASSES À MÃO: o par de hover da pílula preta é
            // medido (19,43:1) e mora no `Button`. Reescrevê-lo aqui seria a
            // segunda definição do mesmo botão, e a que divergisse é esta.
            <Button asChild>
              <Link
                href={`/portal/solicitacoes?novo=1&campanha=${campanha.id}`}
              >
                <Plus aria-hidden />
                Nova solicitação nesta campanha
              </Link>
            </Button>
          ) : null}
        </div>

        <CapaDoCartao
          url={campanha.capaAssinada}
          alt={campanha.nome}
          className="max-h-48"
        />

        <div className="space-y-2">
          <h1 className="text-[clamp(24px,3.4vw,34px)] leading-[1.1] font-bold tracking-[-0.045em] text-balance">
            {campanha.nome}
          </h1>
          <p className="text-text-muted text-sm tabular-nums">
            {periodoCurto(campanha.dataInicio, campanha.dataFim)}
            <span aria-hidden> · </span>
            {duracaoEmDias(campanha.dataInicio, campanha.dataFim)} dias
            <span aria-hidden> · </span>
            <span>{ROTULO_DA_CAMPANHA[campanha.status]}</span>
          </p>
          {campanha.descricao ? (
            <p className="text-sm">{campanha.descricao}</p>
          ) : null}
          {/* A CONTAGEM PARA O INÍCIO — pedido do usuário. Só existe enquanto a
              campanha ainda não começou; depois, quem fala é o "quanto falta"
              logo abaixo. */}
          {faltamParaComecar > 0 ? (
            <p className="bg-action-soft text-action inline-flex items-baseline gap-2 rounded-xl px-4 py-2.5">
              <span className="text-2xl leading-none font-bold tabular-nums">
                {faltamParaComecar}
              </span>
              <span className="text-sm font-medium">
                {faltamParaComecar === 1
                  ? "dia para a campanha começar"
                  : "dias para a campanha começar"}
              </span>
            </p>
          ) : null}
        </div>
      </div>

      {conta.total > 0 ? (
        <section className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <CartaoDeNumero rotulo="Materiais" valor={conta.total} />
            <CartaoDeNumero rotulo="Em produção" valor={emAndamento} />
            <CartaoDeNumero
              rotulo="Esperando você"
              valor={esperando}
              tom={esperando > 0 ? "atencao" : "neutro"}
              href={esperando > 0 ? "#materiais" : undefined}
            />
            <CartaoDeNumero
              rotulo="Aprovados"
              valor={conta.aprovados}
              tom={conta.aprovados === conta.total ? "bom" : "neutro"}
            />
          </div>

          <div className="bg-surface-card rounded-card shadow-cartao space-y-3 border p-4">
            <BarraDeProgresso
              nome="Materiais aprovados"
              valor={conta.aprovados}
              total={conta.total}
              tom={conta.aprovados === conta.total ? "sucesso" : "marca"}
              rotulo={`${conta.percentual}% aprovado`}
            />
            {alerta ? null : (
              <p className="text-text-muted text-sm tabular-nums">
                {textoDosDias(restantes)}
              </p>
            )}
          </div>
        </section>
      ) : daCampanha.length > 0 ? (
        // CAMPANHA FEITA DE TRABALHOS LIGADOS (0195): sem peça enviada, o
        // andamento é o dos trabalhos — e não "ainda em produção", que dizia
        // isso de campanha já entregue.
        <section className="bg-surface-card rounded-card shadow-cartao space-y-3 border p-4">
          <BarraDeProgresso
            nome="Trabalhos concluídos"
            valor={trabalhosConcluidos}
            total={daCampanha.length}
            tom={
              trabalhosConcluidos === daCampanha.length ? "sucesso" : "marca"
            }
            rotulo={`${trabalhosConcluidos} de ${daCampanha.length} ${daCampanha.length === 1 ? "trabalho concluído" : "trabalhos concluídos"}`}
          />
        </section>
      ) : (
        // SEM MATERIAL ENVIADO não há quatro números para mostrar: quatro
        // zeros numa fileira leem como campanha que deu errado, e o que está
        // acontecendo é que ela está sendo montada. A frase diz isso, e os
        // dias restantes continuam, porque eles existem desde o planejamento.
        <section className="bg-surface-card rounded-card shadow-cartao space-y-3 border p-4">
          <p className="text-text-muted text-sm">
            Os materiais desta campanha ainda estão em produção.
          </p>
          <p className="text-text-muted text-sm tabular-nums">
            {textoDosDias(restantes)}
          </p>
        </section>
      )}

      {/* O ALERTA É `--warning`, NUNCA `--danger`. Ele avisa que o tempo está
          acabando com material na mão do cliente — é um lembrete, não um erro,
          e vermelho num portal que a pessoa abre uma vez por semana treina
          exatamente o hábito de ignorar vermelho. */}
      {alerta ? (
        <p
          role="status"
          className="bg-warning-soft text-warning flex items-start gap-2 rounded-xl p-4 text-sm"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {alerta}
        </p>
      ) : null}

      {pecasDaCampanha.length > 0 ? (
        <section className="space-y-4">
          <h2 className="text-xl font-bold tracking-[-0.02em]">
            Andamento da campanha
          </h2>
          <div className="bg-surface-card rounded-card shadow-cartao border p-4">
            <BarraDeProgresso
              nome="Peças entregues"
              valor={pecasEntregues}
              total={pecasDaCampanha.length}
              tom={
                pecasEntregues === pecasDaCampanha.length ? "sucesso" : "marca"
              }
              rotulo={`${pecasEntregues} de ${pecasDaCampanha.length} ${
                pecasDaCampanha.length === 1
                  ? "peça entregue"
                  : "peças entregues"
              }`}
            />
          </div>
        </section>
      ) : null}

      {/* OS OUTROS TRABALHOS DA CAMPANHA (0166): o que foi aberto fora dela e
          ligado depois. Cada box leva às entregas daquele trabalho. */}
      {daCampanha.length > 0 ? (
        <section className="space-y-4">
          <h2 className="text-xl font-bold tracking-[-0.02em]">
            {arvore.length === 0
              ? "Trabalhos desta campanha"
              : "Outros trabalhos desta campanha"}
          </h2>
          <DemandasEmAndamento
            demandas={daCampanha}
            base={base.replace(/\/campanhas$/, "")}
            comoEquipe={clienteId !== null}
          />
        </section>
      ) : null}

      {/* "NADA ENVIADO AINDA" NÃO VALE para a campanha feita só de trabalhos
          ligados: eles já estão logo acima. */}
      {arvore.length === 0 && daCampanha.length > 0 ? null : (
        <section id="materiais" className="scroll-mt-20 space-y-4">
          <h2 className="text-xl font-bold tracking-[-0.02em]">Materiais</h2>

          {arvore.length === 0 ? (
            <EmptyState
              title="Nada enviado ainda"
              description="Assim que a agência enviar o primeiro material desta campanha, ele aparece aqui para você decidir."
            />
          ) : (
            <ArvoreDeEntregaveis
              arvore={arvore}
              base={`${base}/${campanha.id}`}
              hoje={hoje}
              miniaturas={miniaturas}
            />
          )}
        </section>
      )}
    </div>
  );
}

function textoDosDias(dias: number): string {
  if (dias < 0) {
    const passados = -dias;
    return `A campanha terminou há ${passados} ${passados === 1 ? "dia" : "dias"}.`;
  }
  if (dias === 0) return "A campanha termina hoje.";
  return `Faltam ${dias} ${dias === 1 ? "dia" : "dias"} para o fim da campanha.`;
}
