import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { ehGestor } from "@/lib/auth/roles";
import { acompanhamentoDaEquipe, listarAcervo } from "@/lib/dados/academy";
import { acompanhamentoDosTours } from "@/lib/dados/tour";
import { lerFiltrosDoAcervo } from "@/lib/dominio/academy";
import type { FiltrosDoAcervo } from "@/lib/dominio/academy";

import { Acervo } from "./acervo";
import { BarraDaAcademy } from "./barra";
import { PainelDaGestao } from "./painel-da-gestao";
import { AcompanhamentoDosTours } from "./acompanhamento-dos-tours";

export const metadata: Metadata = { title: "Acervo" };

export default async function PaginaDaAcademy({
  searchParams,
}: PageProps<"/painel/academy">) {
  const sessao = await exigirAcessoARota("/painel/academy");
  const parametros = await searchParams;

  const gestor = ehGestor(sessao.profile.role);
  const aba = parametros.aba === "gestao" && gestor ? "gestao" : "acervo";

  // OS QUATRO RECORTES SAEM DE UM LEITOR SÓ, e ele é quem traduz o endereço
  // antigo: `?filtro=playbook` era um FORMATO quando os onze chips eram um
  // grupo só, e hoje é a seleção de formato — um link salvo tem de ABRIR, e não
  // quebrar, que é a decisão de `ehVisao()` e de `ehAbaDeMetrica()`.
  const filtros = lerFiltrosDoAcervo(parametros);

  return (
    <div className="space-y-6">
      <BarraDaAcademy atual={aba} gestor={gestor} />

      {/* A CHAVE COBRE AS QUATRO DIMENSÕES. Com só o recorte dentro dela, trocar
          de formato ou de categoria não remontaria o `Suspense`, e quem está
          esperando a lista veria a antiga parada no lugar. */}
      <Suspense
        key={`${aba}-${filtros.recorte}-${filtros.formatos.join(",")}-${filtros.categoria ?? ""}-${filtros.busca}`}
        fallback={<LoadingSkeleton variant="card" rows={6} />}
      >
        {aba === "gestao" ? (
          <Gestao />
        ) : (
          <Conteudo usuarioId={sessao.usuarioId} filtros={filtros} gestor={gestor} />
        )}
      </Suspense>
    </div>
  );
}

async function Conteudo({
  usuarioId,
  filtros,
  gestor,
}: {
  usuarioId: string;
  filtros: FiltrosDoAcervo;
  gestor: boolean;
}) {
  const acervo = await listarAcervo(usuarioId);

  // As categorias saem do que EXISTE, e não de uma lista fixa: categoria aqui
  // é organização de conteúdo, e um enum obrigaria uma migration para criar
  // uma seção de "Processos da casa". É a decisão que a 0017 já tinha tomado
  // para `area`, e a 0096 manteve.
  const categorias = [
    ...new Set(acervo.map((i) => i.categoria).filter((c): c is string => !!c)),
  ].sort();

  return (
    <Acervo
      itens={acervo}
      categorias={categorias}
      filtros={filtros}
      gestor={gestor}
    />
  );
}

async function Gestao() {
  // AS DUAS LEITURAS JUNTAS, e as duas recusam para quem não é gestão — a
  // primeira pela view `academy_progresso_da_equipe`, a segunda por
  // `is_gestor()` na primeira linha de `tour_acompanhamento()`. Chegar aqui
  // sem ser gestão já foi recusado pela aba.
  const [linhas, tours] = await Promise.all([
    acompanhamentoDaEquipe(),
    acompanhamentoDosTours(),
  ]);

  return (
    <div className="space-y-8">
      <PainelDaGestao linhas={linhas} />
      <AcompanhamentoDosTours linhas={tours} />
    </div>
  );
}
