import type { Metadata } from "next";
import { Suspense } from "react";
import { endOfMonth, format, startOfMonth } from "date-fns";
import { forbidden } from "next/navigation";

import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { ehGestor, ehSocio } from "@/lib/auth/roles";
import {
  PRIMEIRO_MES_DO_CALENDARIO,
  ULTIMO_MES_DO_CALENDARIO,
} from "@/lib/dominio/full-days";
import {
  contarPorStatus,
  descansoDoCiclo,
  diasBloqueadosDaArea,
  feriadosComNome,
  feriadosEntre,
  filaDeAprovacoes,
  lancamentosDaGestao,
  listarTime,
  matrizDoPeriodo,
  minhasSolicitacoes,
  relatorioDoPeriodo,
} from "@/lib/dados/full-days";
import type { HrStatus, UserRole } from "@/lib/supabase/database.types";

import { AbasDoFullDays, type Aba } from "./abas";
import { Aprovacoes } from "./aprovacoes";
import { Feriados } from "./feriados";
import { Lancamentos } from "./lancamentos";
import { MatrizDaEquipe } from "./matriz";
import { RelatorioGerencial } from "./relatorio";
import { Solicitar } from "./solicitar";

export const metadata: Metadata = { title: "Day Off" };

const QUEM_VE: Record<Aba, (role: UserRole) => boolean> = {
  // TODA A EQUIPE VÊ a matriz, o relatório e os feriados (0188) — pedido do
  // usuário. Ver não é mexer: editar a matriz e gravar feriado seguem da
  // gestão (`podeEditar`), e decidir pedido e registrar período anterior
  // continuam abas fechadas logo abaixo.
  matriz: () => true,
  relatorio: () => true,
  solicitar: () => true,
  aprovacoes: ehSocio,
  lancamentos: ehGestor,
  // GESTÃO E NÃO SÓ O SÓCIO, pela razão da aba de cima: decidir que a casa
  // fecha numa sexta é combinado de operação, e `holidays_write` é
  // `is_gestor()` desde a 0011 — uma pergunta mais apertada aqui recusaria
  // quem o banco aceita, que é a lição da 0059.
  feriados: () => true,
};

const PADRAO: Aba = "solicitar";

function lerAba(valor: string | string[] | undefined): Aba {
  const texto = typeof valor === "string" ? valor : PADRAO;
  return (
    [
      "matriz",
      "relatorio",
      "solicitar",
      "aprovacoes",
      "lancamentos",
      "feriados",
    ] as Aba[]
  ).includes(
    texto as Aba,
  )
    ? (texto as Aba)
    : PADRAO;
}

export default async function PaginaDoFullDays({
  searchParams,
}: PageProps<"/painel/full-days">) {
  const sessao = await exigirAcessoARota("/painel/full-days");
  const parametros = await searchParams;

  const aba = lerAba(parametros.aba);

  // Esconder a aba não é proteção: quem digitar ?aba=aprovacoes na barra de
  // endereço tem que receber 403, e é isto que devolve.
  if (!QUEM_VE[aba](sessao.profile.role)) forbidden();

  const visiveis = (Object.keys(QUEM_VE) as Aba[]).filter((chave) =>
    QUEM_VE[chave](sessao.profile.role),
  );

  // Hoje, o início e o fim do período são calculados AQUI e descem prontos.
  // Se cada componente lesse o próprio relógio, o navegador em outro fuso
  // classificaria um dia de day off num mês diferente do que o contador soma.
  const hoje = new Date();
  const hojeISO = format(hoje, "yyyy-MM-dd");
  const mes =
    typeof parametros.mes === "string"
      ? parametros.mes
      : format(hoje, "yyyy-MM");
  const referencia = new Date(`${mes}-01T12:00:00`);
  const valida = Number.isNaN(referencia.getTime()) ? hoje : referencia;
  const inicio = format(startOfMonth(valida), "yyyy-MM-dd");
  const fim = format(endOfMonth(valida), "yyyy-MM-dd");

  return (
    <div className="space-y-6">
      <AbasDoFullDays
        atual={aba}
        visiveis={visiveis}
        acoes={
          <div className="bg-surface-card rounded-card border px-3 py-1.5">
            <p className="text-text-muted text-[11px]">Quem responde</p>
            <p className="text-sm font-medium">Sócio — retorno final dos pedidos</p>
          </div>
        }
      />

      <Suspense
        key={aba}
        fallback={<LoadingSkeleton variant="table" rows={6} />}
      >
        {aba === "matriz" ? (
          <ConteudoDaMatriz
            inicio={inicio}
            fim={fim}
            mes={mes}
            podeEditar={ehGestor(sessao.profile.role)}
            quemSouEu={sessao.usuarioId}
          />
        ) : aba === "relatorio" ? (
          <ConteudoDoRelatorio
            inicio={inicio}
            fim={fim}
            mes={mes}
            hojeISO={hojeISO}
          />
        ) : aba === "aprovacoes" ? (
          <ConteudoDasAprovacoes
            status={lerStatus(parametros.fila)}
            hojeISO={hojeISO}
            quemSouEu={sessao.usuarioId}
          />
        ) : aba === "lancamentos" ? (
          <ConteudoDosLancamentos hojeISO={hojeISO} />
        ) : aba === "feriados" ? (
          <ConteudoDosFeriados
            hojeISO={hojeISO}
            podeEditar={ehGestor(sessao.profile.role)}
          />
        ) : (
          <ConteudoDeSolicitar usuarioId={sessao.usuarioId} hojeISO={hojeISO} />
        )}
      </Suspense>
    </div>
  );
}

function lerStatus(valor: string | string[] | undefined): HrStatus {
  const texto = typeof valor === "string" ? valor : "pendente";
  return (["pendente", "aprovada", "reprovada", "cancelada"] as HrStatus[]).includes(
    texto as HrStatus,
  )
    ? (texto as HrStatus)
    : "pendente";
}

async function ConteudoDaMatriz({
  inicio,
  fim,
  mes,
  podeEditar,
  quemSouEu,
}: {
  inicio: string;
  fim: string;
  mes: string;
  podeEditar: boolean;
  quemSouEu: string;
}) {
  const [linhas, feriados] = await Promise.all([
    matrizDoPeriodo(inicio, fim),
    feriadosComNome(inicio, fim),
  ]);
  return (
    <MatrizDaEquipe
      linhas={linhas.map((linha) => ({
        ...linha,
        dias: Object.fromEntries(linha.dias),
      }))}
      feriados={feriados}
      inicio={inicio}
      fim={fim}
      mes={mes}
      podeEditar={podeEditar}
      quemSouEu={quemSouEu}
    />
  );
}

async function ConteudoDoRelatorio({
  inicio,
  fim,
  mes,
  hojeISO,
}: {
  inicio: string;
  fim: string;
  mes: string;
  hojeISO: string;
}) {
  const [linhas, contagem, feriados] = await Promise.all([
    relatorioDoPeriodo(inicio, fim, hojeISO),
    contarPorStatus(),
    feriadosEntre(inicio, fim),
  ]);

  return (
    <RelatorioGerencial
      linhas={linhas}
      pendentes={contagem.pendente}
      inicio={inicio}
      fim={fim}
      mes={mes}
      feriados={[...feriados]}
      hojeISO={hojeISO}
    />
  );
}

async function ConteudoDasAprovacoes({
  status,
  hojeISO,
  quemSouEu,
}: {
  status: HrStatus;
  hojeISO: string;
  quemSouEu: string;
}) {
  const [fila, contagem] = await Promise.all([
    filaDeAprovacoes(status),
    contarPorStatus(),
  ]);
  return (
    <Aprovacoes
      fila={fila}
      contagem={contagem}
      filaAtual={status}
      hojeISO={hojeISO}
      quemSouEu={quemSouEu}
    />
  );
}

async function ConteudoDeSolicitar({
  usuarioId,
  hojeISO,
}: {
  usuarioId: string;
  hojeISO: string;
}) {
  const janelaInicio = `${PRIMEIRO_MES_DO_CALENDARIO}-01`;
  const janelaFim = `${ULTIMO_MES_DO_CALENDARIO}-31`;

  const [time, solicitacoes, feriados, bloqueados, descanso] = await Promise.all([
    listarTime(),
    minhasSolicitacoes(usuarioId),
    feriadosComNome(janelaInicio, janelaFim),
    diasBloqueadosDaArea(usuarioId, janelaInicio, janelaFim),
    descansoDoCiclo(usuarioId),
  ]);

  const eu = time.find((p) => p.id === usuarioId);

  // O SALDO VEM DO BANCO, e a tela não o recalcula. Ele depende do ciclo de
  // 12 meses contado da entrada da pessoa (migration 0039), e a data de
  // entrada não viaja na lista de pedidos — somar aqui daria um número que a
  // trava do `insert` não cumpre.
  return (
    <Solicitar
      solicitacoes={solicitacoes}
      feriados={feriados}
      bloqueados={Object.fromEntries(bloqueados)}
      hojeISO={hojeISO}
      diasPorAno={eu?.diasFeriasAno ?? 15}
      descanso={descanso}
      minhaArea={eu?.area ?? "Sem área"}
    />
  );
}

async function ConteudoDosLancamentos({ hojeISO }: { hojeISO: string }) {
  const [lancamentos, time, feriados] = await Promise.all([
    lancamentosDaGestao(),
    listarTime(),
    feriadosComNome(
      `${PRIMEIRO_MES_DO_CALENDARIO}-01`,
      `${ULTIMO_MES_DO_CALENDARIO}-31`,
    ),
  ]);

  return (
    <Lancamentos
      lancamentos={lancamentos}
      time={time}
      feriados={feriados}
      hojeISO={hojeISO}
    />
  );
}

async function ConteudoDosFeriados({
  hojeISO,
  podeEditar,
}: {
  hojeISO: string;
  podeEditar: boolean;
}) {
  const ano = Number(hojeISO.slice(0, 4));
  const feriados = await feriadosComNome(`${ano}-01-01`, `${ano + 2}-12-31`);
  return <Feriados feriados={feriados} hojeISO={hojeISO} podeEditar={podeEditar} />;
}
