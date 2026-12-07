import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { listarClientes } from "@/lib/dados/clientes";
import {
  itensDoCalendario,
  obterEvento,
  pessoasDaEquipeNoCalendario,
} from "@/lib/dados/calendario";
import { souDoAtendimento } from "@/lib/dados/minhas-tasks";
import { ehVisao, type VisaoDoCalendario } from "@/lib/dominio/calendario";

import { CalendarioFull } from "./calendario-full";
import { janelaDoPeriodo, lerMes } from "./periodo";

export const metadata: Metadata = { title: "Calendário Full" };

async function Conteudo({
  visao,
  mes,
  parametros,
  usuarioId,
  podeEscrever,
}: {
  visao: VisaoDoCalendario;
  mes: string;
  parametros: Record<string, string | string[] | undefined>;
  usuarioId: string;
  podeEscrever: boolean;
}) {
  const janela = janelaDoPeriodo(mes, visao);

  const lista = (chave: string): string[] => {
    const valor = parametros[chave];
    if (!valor) return [];
    return (Array.isArray(valor) ? valor : valor.split(",")).filter(Boolean);
  };

  const eventoAberto = typeof parametros.evento === "string" ? parametros.evento : null;

  // A LISTA DE PESSOAS FICA, e ela não é filtro: quem a lê é o formulário de
  // evento (os participantes) e o detalhe. Foi o FILTRO "Filtrar por
  // responsável" que saiu na 0105, não a consulta.
  const [itens, clientes, pessoas, evento] = await Promise.all([
    itensDoCalendario({
      de: janela.de,
      ate: janela.ate,
      clientes: lista("cliente"),
    }),
    listarClientes(),
    pessoasDaEquipeNoCalendario(),
    eventoAberto ? obterEvento(eventoAberto) : Promise.resolve(null),
  ]);

  return (
    <CalendarioFull
      visao={visao}
      mes={mes}
      janela={janela}
      itens={itens}
      clientes={clientes.map((c) => ({ id: c.id, nome: c.nome_empresa }))}
      pessoas={pessoas}
      evento={evento}
      usuarioId={usuarioId}
      podeEscrever={podeEscrever}
    />
  );
}

export default async function PaginaDoCalendario({
  searchParams,
}: PageProps<"/painel/calendario">) {
  const sessao = await exigirAcessoARota("/painel/calendario");
  const parametros = await searchParams;

  const visao: VisaoDoCalendario = ehVisao(parametros.visao) ? parametros.visao : "mes";
  const mes = lerMes(parametros.mes);

  // Quem escreve evento é `is_atendimento()`, e a pergunta vai ao BANCO pela
  // mesma RPC que o botão "Nova task" usa. Repetir a consulta aqui faria o
  // botão e a policy divergirem no dia em que alguém mudasse uma das duas.
  const podeEscrever = await souDoAtendimento();

  return (
    <div className="space-y-6">
      <PageHeader title="Calendário Full" />

      <Suspense key={`${visao}-${mes}`} fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <Conteudo
          visao={visao}
          mes={mes}
          parametros={parametros}
          usuarioId={sessao.usuarioId}
          podeEscrever={podeEscrever}
        />
      </Suspense>
    </div>
  );
}
