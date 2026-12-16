import { QuemEnviaAoCliente } from "@/components/shared/quem-envia-ao-cliente";
import type { Metadata } from "next";
import { Suspense } from "react";

import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { exigirAcessoARota, primeiroNome } from "@/lib/auth/dal";
import { ehGestor } from "@/lib/auth/roles";
import {
  contadoresPessoais,
  etapaEmAndamento,
  itensPessoaisDoCalendario,
  meuDia,
  minhasTasks,
  prazosDeHoje,
  souDoAtendimento,
} from "@/lib/dados/minhas-tasks";
import { resumoDaHome } from "@/lib/dados/home";
import { minhasNovidades } from "@/lib/dados/novidades";
import { disponibilidadeDe } from "@/lib/dados/disponibilidade";
import {
  acharEtapaPeloTitulo,
  cargaDaEquipeNaSemana,
} from "@/lib/dados/pauta-da-equipe";
import type { FocoDoDia } from "@/lib/dominio/tasks";

import { saudacaoDaAgencia } from "@/lib/dominio/datas";

import { AbasDeMinhasTasks } from "./abas";
import { montarLinhas } from "./linhas";
import { PainelPessoal } from "./painel-pessoal";
import { PautaDaEquipe } from "./pauta-da-equipe";
import { Tarefas } from "./tarefas";
import { tarefasRegistradas } from "@/lib/dados/tarefas-registradas";
import { obterMinhasEmpresas } from "@/lib/dados/clientes";
import { hojeNaAgencia } from "@/lib/dominio/datas";
import { lerSecao, type Secao } from "./vocabulario";

export const metadata: Metadata = { title: "Minhas Tasks" };

const VISOES = ["board", "lista", "calendario"] as const;
const FOCOS = ["atrasadas", "hoje", "semana"] as const;

async function Conteudo({
  usuarioId,
  nome,
  souGestor,
  visao,
  foco,
  barra,
}: {
  usuarioId: string;
  nome: string;
  souGestor: boolean;
  visao: (typeof VISOES)[number];
  foco: FocoDoDia | null;
  barra: React.ReactNode;
}) {
  // Uma régua de datas só para tudo nesta tela: contador, lista e calendário
  // classificam o mesmo prazo do mesmo jeito.
  const prazos = prazosDeHoje();

  const [
    tasks,
    itensDeCalendario,
    itensDoDia,
    contadores,
    podeCriarTask,
    novidades,
    correndoAgora,
    resumo,
  ] = await Promise.all([
    minhasTasks(usuarioId, foco, prazos),
    itensPessoaisDoCalendario(usuarioId, foco, prazos),
    meuDia(usuarioId, prazos),
    contadoresPessoais(usuarioId, prazos),
    souDoAtendimento(),
    // O SINAL DE "CHEGOU COISA NOVA" (decisão do usuário). Ele lê as
    // notificações por ler desta pessoa e as separa por área pelo endereço —
    // é o sino visto de outro ângulo, e não um estado novo ao lado dele.
    minhasNovidades(),
    etapaEmAndamento(usuarioId),
    resumoDaHome(),
  ]);

  return (
    // O ATENDIMENTO ENVIA AO CLIENTE DAQUI TAMBÉM, e não só da tela da
    // demanda: a resposta de `is_atendimento()` desce pelo contexto.
    <QuemEnviaAoCliente pode={podeCriarTask}>
    <PainelPessoal
      linhas={montarLinhas(tasks)}
      itensDeCalendario={itensDeCalendario}
      itensDoDia={itensDoDia}
      novidades={novidades}
      contadores={contadores}
      prazos={prazos}
      usuarioId={usuarioId}
      souGestor={souGestor}
      primeiroNome={nome}
      podeCriarTask={podeCriarTask}
      visao={visao}
      foco={foco}
      correndoAgora={correndoAgora}
      foraHoje={resumo.fora_hoje}
      saudacao={saudacaoDaAgencia()}
      dataPorExtenso={format(prazos.agora, "EEEE, d 'de' MMMM", {
        locale: ptBR,
      })}
      agoraDoServidor={prazos.agora}
      barra={barra}
    />
    </QuemEnviaAoCliente>
  );
}

async function ConteudoDaEquipe({
  usuarioId,
  nome,
  souGestor,
  pessoaPedida,
  diaPedido,
  termoPedido,
  barra,
}: {
  usuarioId: string;
  nome: string;
  souGestor: boolean;
  pessoaPedida: string;
  diaPedido: string;
  termoPedido: string;
  barra: React.ReactNode;
}) {
  const prazos = prazosDeHoje();

  const [carga, ehDoAtendimento] = await Promise.all([
    cargaDaEquipeNaSemana(),
    souDoAtendimento(),
  ]);

  const pessoa =
    carga?.pessoas.find((p) => p.id === pessoaPedida) ?? null;

  // O DIA SE RESOLVE PELA GRADE, como a pessoa: só vira consulta se for uma
  // das cinco colunas desta semana. Um `?dia=2019-01-01` colado na URL não
  // existe como célula, então não existe como leitura — e `disponibilidade()`
  // tem teto de 62 dias, que é outra razão para o parâmetro nunca chegar cru.
  const dia =
    pessoa && carga?.dias.includes(diaPedido) ? diaPedido : null;

  const [linhas, diaEscolhido, busca] = await Promise.all([
    pessoa
      ? minhasTasks(pessoa.id, null, prazos).then(montarLinhas)
      : Promise.resolve([]),
    pessoa && dia
      ? disponibilidadeDe(pessoa.id, dia, dia, false).then(
          (dias) => dias[0] ?? null,
        )
      : Promise.resolve(null),
    termoPedido ? acharEtapaPeloTitulo(termoPedido) : Promise.resolve(null),
  ]);

  return (
    <>
      <PageHeader
        title={`${saudacaoDaAgencia()},`}
        titleSecundario={nome}
        subtitulo={
          <span className="inline-block first-letter:uppercase">
            {format(prazos.agora, "EEEE, d 'de' MMMM", { locale: ptBR })}
          </span>
        }
      />
      {barra}
      <PautaDaEquipe
        carga={carga}
        pessoa={pessoa ? { id: pessoa.id, nome: pessoa.nome } : null}
        linhas={linhas}
        diaEscolhido={diaEscolhido}
        prazos={prazos}
        usuarioId={usuarioId}
        souGestor={souGestor}
        busca={busca}
        assumeAoMexer={!souGestor && !ehDoAtendimento}
      />
    </>
  );
}

/** TAREFAS (0252): o que foi feito sem task oficial, e a avaliação disso. */
async function ConteudoDeTarefas({ barra }: { barra: React.ReactNode }) {
  const [tarefas, clientes, avalio] = await Promise.all([
    tarefasRegistradas(),
    obterMinhasEmpresas(),
    souDoAtendimento(),
  ]);

  return (
    <>
      {barra}
      <Tarefas
        tarefas={tarefas}
        clientes={clientes}
        hoje={hojeNaAgencia()}
        avalio={avalio}
      />
    </>
  );
}

export default async function PaginaDeMinhasTasks({
  searchParams,
}: PageProps<"/painel/minhas-tasks">) {
  const sessao = await exigirAcessoARota("/painel/minhas-tasks");
  const params = await searchParams;

  const aba: Secao = lerSecao(
    typeof params.aba === "string" ? params.aba : undefined,
  );

  const visaoPedida = typeof params.visao === "string" ? params.visao : "";
  const visao = (VISOES as readonly string[]).includes(visaoPedida)
    ? (visaoPedida as (typeof VISOES)[number])
    : "lista";

  const focoPedido = typeof params.foco === "string" ? params.foco : "";
  const foco = (FOCOS as readonly string[]).includes(focoPedido)
    ? (focoPedido as FocoDoDia)
    : null;

  const pessoaPedida = typeof params.pessoa === "string" ? params.pessoa : "";
  const diaPedido = typeof params.dia === "string" ? params.dia : "";
  const termoPedido = typeof params.busca === "string" ? params.busca : "";

  const nome = primeiroNome(sessao.profile.nome);

  const barra = <AbasDeMinhasTasks ativa={aba} />;

  return (
    <div className="space-y-6">
      <Suspense
        key={aba}
        fallback={<LoadingSkeleton variant="table" rows={6} />}
      >
        {aba === "tarefas" ? (
          <ConteudoDeTarefas barra={barra} />
        ) : aba === "equipe" ? (
          <ConteudoDaEquipe
            usuarioId={sessao.usuarioId}
            nome={nome}
            souGestor={ehGestor(sessao.profile.role)}
            pessoaPedida={pessoaPedida}
            diaPedido={diaPedido}
            termoPedido={termoPedido}
            barra={barra}
          />
        ) : (
          <Conteudo
            usuarioId={sessao.usuarioId}
            nome={nome}
            souGestor={ehGestor(sessao.profile.role)}
            visao={visao}
            foco={foco}
            barra={barra}
          />
        )}
      </Suspense>
    </div>
  );
}
