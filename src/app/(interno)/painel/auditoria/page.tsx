import type { Metadata } from "next";
import { Suspense } from "react";
import { forbidden } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

import { Badge } from "@/components/ui/badge";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { ehSocio } from "@/lib/auth/roles";
import { trilhaDeAuditoria, quemApareceNaAuditoria } from "@/lib/dados/auditoria";
import {
  ROTULOS_DE_OPERACAO,
  rotuloDaColuna,
  rotuloDaTabela,
  valorLegivel,
  type Operacao,
} from "@/lib/dominio/auditoria";

import { FiltrosDaAuditoria } from "./filtros";

export const metadata: Metadata = { title: "Auditoria" };

const ROTA = "/painel/auditoria";

/** Quantas linhas por página. */
const POR_PAGINA = 80;

export default async function PaginaDeAuditoria({
  searchParams,
}: PageProps<"/painel/auditoria">) {
  const { profile } = await exigirAcessoARota(ROTA);
  if (!ehSocio(profile.role)) forbidden();

  const parametros = await searchParams;
  const texto = (chave: string): string | null => {
    const valor = parametros[chave];
    const bruto = Array.isArray(valor) ? valor[0] : valor;
    return bruto && bruto.trim() !== "" ? bruto : null;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Auditoria" />

      <p className="text-muted-foreground -mt-4 text-sm">
        Quem mexeu em acesso, gente e dinheiro — e o que foi apagado. Só o sócio
        alcança esta tela, e a recusa é do banco: a trilha guarda o valor que
        mudou no Financeiro, então quem a lê lê o Financeiro.
      </p>

      <Suspense fallback={<LoadingSkeleton />}>
        <Conteudo
          tabela={texto("tabela")}
          quem={texto("quem")}
          de={texto("de")}
          ate={texto("ate")}
          busca={texto("busca")}
        />
      </Suspense>
    </div>
  );
}

async function Conteudo({
  tabela,
  quem,
  de,
  ate,
  busca,
}: {
  tabela: string | null;
  quem: string | null;
  de: string | null;
  ate: string | null;
  busca: string | null;
}) {
  const [pagina, pessoas] = await Promise.all([
    trilhaDeAuditoria({ tabela, quem, de, ate, busca, limite: POR_PAGINA }),
    quemApareceNaAuditoria(),
  ]);

  return (
    <div className="space-y-4">
      <FiltrosDaAuditoria pessoas={pessoas} />

      {pagina.linhas.length === 0 ? (
        <p className="text-muted-foreground bg-surface-card rounded-lg border p-6 text-sm">
          {busca ? (
            <>
              Nada com <strong>{busca}</strong> neste recorte. A busca procura o
              nome de quem mexeu e o conteúdo da mudança — e a trilha guarda só
              as colunas que mudaram, então o nome de um cliente aparece na
              linha em que ele foi cadastrado, apagado ou renomeado.
            </>
          ) : (
            <>
              Nada registrado neste recorte. A trilha guarda mudanças de perfil
              de acesso, de cliente, de ficha da equipe, do Financeiro e do Day
              Off — e o apagamento de demanda, etapa, campanha, post e material.
            </>
          )}
        </p>
      ) : (
        <>
          <div className="bg-surface-card overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[34rem] text-sm">
              <thead className="text-muted-foreground border-b text-left text-xs">
                <tr>
                  <th className="px-3 py-2 font-medium">Quando</th>
                  <th className="px-3 py-2 font-medium">Quem</th>
                  <th className="px-3 py-2 font-medium">O quê</th>
                </tr>
              </thead>
              <tbody>
                {pagina.linhas.map((linha) => (
                  <tr key={linha.id} className="border-b last:border-0 align-top">
                    <td className="text-muted-foreground px-3 py-2.5 whitespace-nowrap tabular-nums">
                      {format(parseISO(linha.quando), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                    </td>
                    <td className="px-3 py-2.5">
                      {linha.quem?.nome ?? (
                        <span className="text-muted-foreground italic">sistema</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <SeloDaOperacao operacao={linha.operacao} />
                        <span>{rotuloDaTabela(linha.tabela)}</span>
                      </div>
                      {linha.encontrado ? (
                        <p className="text-muted-foreground mt-0.5 text-xs">
                          {rotuloDaColuna(linha.encontrado.campo)}:{" "}
                          <span className="text-text-primary font-medium">
                            {valorLegivel(linha.encontrado.valor)}
                          </span>
                        </p>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagina.temMais ? (
            <p className="text-muted-foreground text-sm">
              Mostrando as {POR_PAGINA} mais recentes deste recorte. Estreite o
              período ou escolha o que procurar para ver o resto.
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">
              {pagina.linhas.length === 1
                ? "1 registro neste recorte."
                : `${pagina.linhas.length} registros neste recorte.`}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function SeloDaOperacao({ operacao }: { operacao: Operacao }) {
  const tom =
    operacao === "DELETE"
      ? "bg-danger-soft text-danger"
      : operacao === "INSERT"
        ? "bg-success-soft text-success"
        : "bg-neutral-soft text-text-secondary";

  return (
    <Badge className={`${tom} border-0`} variant="secondary">
      {ROTULOS_DE_OPERACAO[operacao]}
    </Badge>
  );
}
