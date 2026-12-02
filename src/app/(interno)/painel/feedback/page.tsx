import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { ehSocio } from "@/lib/auth/roles";
import {
  alertasDeCarga,
  configDoFeedback,
  filaDoPeriodo,
  relatorioComConversa,
} from "@/lib/dados/feedback";
import { hojeNaAgencia } from "@/lib/dominio/datas";
import { periodoFechadoAnterior } from "@/lib/dominio/feedback";
import { temChaveDaAnthropic } from "@/lib/feedback/gerar";

import { AlertasDeCarga } from "./alertas-de-carga";
import { FilaDoFeedback } from "./fila";
import { RevisaoDoFeedback } from "./revisao";
import { lerPeriodicidade, lerPeriodo } from "./vocabulario";

export const metadata: Metadata = { title: "Feedback" };

export default async function Pagina({
  searchParams,
}: PageProps<"/painel/feedback">) {
  const sessao = await exigirAcessoARota("/painel/feedback");
  const parametros = await searchParams;

  const config = await configDoFeedback();

  const periodicidade = lerPeriodicidade(
    typeof parametros.periodicidade === "string"
      ? parametros.periodicidade
      : (config?.periodicidade ?? undefined),
  );

  // O "hoje" é o DA AGÊNCIA e não o do processo: num servidor em UTC, das 21h à
  // meia-noite o dia já virou e o período padrão sairia um mês adiante.
  const padrao = periodoFechadoAnterior(hojeNaAgencia(), periodicidade);
  const periodo = lerPeriodo(
    typeof parametros.periodo === "string" ? parametros.periodo : undefined,
    padrao,
    periodicidade,
  );

  const selecionado =
    typeof parametros.relatorio === "string" ? parametros.relatorio : null;

  const [{ fila, relatorios }, alertas, aberto] = await Promise.all([
    filaDoPeriodo(periodo.inicio, periodo.fim, periodicidade),
    alertasDeCarga(periodo.inicio),
    selecionado ? relatorioComConversa(selecionado) : Promise.resolve(null),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Feedback de desenvolvimento"
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/painel/feedback/sobre">Como funciona</Link>
            </Button>
            {ehSocio(sessao.profile.role) ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/painel/feedback/configuracoes">Configurações</Link>
              </Button>
            ) : null}
          </div>
        }
      />

      {/* A FRASE FICA NA TELA, e em `--neutral` e não em `--warning`: ela não é
          um alerta, é o enquadramento do módulo. Âmbar aqui competiria com os
          alertas de verdade, que são os da verificação do texto. */}
      <p className="bg-neutral-soft text-text-secondary rounded-lg p-3 text-sm">
        Isto não é avaliação de desempenho, nota nem ranking, e não entra em
        decisão sobre remuneração ou continuidade. É uma ferramenta para a pessoa
        enxergar padrões no próprio trabalho. A comparação é sempre com o período
        anterior dela — nunca com colegas.
      </p>

      <AlertasDeCarga alertas={alertas} />

      <div className="border-border bg-card rounded-lg border p-4 lg:p-6">
        <FilaDoFeedback
          fila={fila}
          relatorios={relatorios}
          periodo={periodo}
          periodicidade={periodicidade}
          minimo={config?.minimo_subtarefas ?? 5}
          temChave={temChaveDaAnthropic()}
          selecionado={selecionado}
        />
      </div>

      {aberto ? (
        <div className="border-border bg-card rounded-lg border p-4 lg:p-6">
          {/* `key` E NÃO EFEITO: trocar de relatório remonta o editor, senão o
              texto de um apareceria no lugar do outro até a próxima
              renderização. É a lição do editor de post no Sprint 14. */}
          <RevisaoDoFeedback
            key={aberto.relatorio.id}
            relatorio={aberto.relatorio}
            respostas={aberto.respostas}
            exigeRevisao={config?.exige_revisao ?? true}
          />
        </div>
      ) : null}
    </div>
  );
}
