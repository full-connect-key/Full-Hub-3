import { vertentesDasContas } from "@/lib/dados/vertentes";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { Suspense } from "react";

import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { listarClientes } from "@/lib/dados/clientes";
import { listarEquipeAtiva } from "@/lib/dados/equipe";
import { feriadosDeClientes } from "@/lib/dados/calendario";
import { feriadosComNome } from "@/lib/dados/full-days";
import { souDoAtendimento } from "@/lib/dados/minhas-tasks";
import { fluxosDeSocial } from "@/lib/dados/social-flows";
import { driveConfigurado } from "@/lib/drive/config";
import { mapaDeFeriados } from "@/components/shared/aviso-de-feriado";
import { hojeNaAgencia } from "@/lib/dominio/datas";

import { AbrirOMes } from "../abrir-o-mes";

export const metadata: Metadata = { title: "Abrir o mês de social" };

async function Conteudo() {
  await exigirAcessoARota("/painel/social-media");

  if (!(await souDoAtendimento())) forbidden();

  const anoCorrente = Number(hojeNaAgencia().slice(0, 4));

  const inicioDaJanela = `${anoCorrente - 1}-01-01`;
  const fimDaJanela = `${anoCorrente + 3}-12-31`;

  const [clientes, equipe, fluxos, feriados, feriadosPorConta] = await Promise.all([
    listarClientes(),
    listarEquipeAtiva(),
    // SÓ OS ATIVOS: a tela oferece o que dá para aplicar, e um fluxo
    // desativado é um que a agência tirou do ar sem apagar — oferecê-lo
    // abriria um mês com a corrente que ela aposentou.
    fluxosDeSocial({ apenasAtivos: true }),
    feriadosComNome(inicioDaJanela, fimDaJanela),
    // O FERIADO DE CADA CONTA vem INTEIRO, e não recortado: a conta é
    // escolhida na tela, e uma leitura por troca de cliente seria uma volta ao
    // servidor no meio do preenchimento. Quem recorta é o componente.
    feriadosDeClientes(inicioDaJanela, fimDaJanela),
  ]);

  // AS VERTENTES DE CADA CONTA (0200): conta com vertente abre um social por
  // vertente no mesmo mês, e a tela pede qual.
  const vertentesPorConta = Object.fromEntries(
    [
      ...(await vertentesDasContas(clientes.filter((c) => c.ativo).map((c) => c.id))),
    ].map(([id, lista]) => [
      id,
      lista.filter((v) => v.ativa).map((v) => ({ id: v.id, nome: v.nome })),
    ]),
  );

  return (
    <AbrirOMes
      vertentesPorConta={vertentesPorConta}
      clientes={clientes
        .filter((c) => c.ativo)
        .map((c) => ({ id: c.id, nome_empresa: c.nome_empresa }))}
      equipe={equipe.map((p) => ({
        id: p.id,
        nome: p.nome,
        avatar_url: p.avatar_url,
      }))}
      fluxos={fluxos}
      feriados={mapaDeFeriados(feriados)}
      feriadosPorConta={feriadosPorConta}
      driveLigado={driveConfigurado()}
    />
  );
}

export default function PaginaDeAbrirOMes() {
  return (
    <Suspense fallback={<LoadingSkeleton />}>
      <Conteudo />
    </Suspense>
  );
}
