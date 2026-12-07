"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  COR_DO_ANIVERSARIO,
  COR_DO_TIPO_DE_EVENTO,
  ROTULO_DO_ANIVERSARIO,
  ROTULOS_DE_VISAO,
  VISOES,
  montarIcs,
  rotuloDoEvento,
  type ItemDoCalendario,
  type VisaoDoCalendario,
  type EventoDetalhado,
  type PessoaDoCalendario,
} from "@/lib/dominio/calendario";

import { cn } from "@/lib/utils";

import { DetalheDoEvento } from "./detalhe-do-evento";
import { FormularioDeEvento } from "./formulario-de-evento";
import { somarMeses, type Janela } from "./periodo";
import { VisaoDeMes } from "./visao-mes";
import { VisaoDeSemana } from "./visao-semana";

const LEGENDA: { cor: string; rotulo: string }[] = [
  { cor: COR_DO_TIPO_DE_EVENTO.evento_fullers, rotulo: "Eventos Fullers" },
  { cor: COR_DO_TIPO_DE_EVENTO.convencao, rotulo: "Convenção e feira" },
  { cor: COR_DO_TIPO_DE_EVENTO.lancamento, rotulo: "Lançamento" },
  { cor: COR_DO_TIPO_DE_EVENTO.feriado_cliente, rotulo: "Feriado nacional e do cliente" },
  { cor: COR_DO_TIPO_DE_EVENTO.reuniao, rotulo: "Reunião, treinamento e outro" },
  // O ANIVERSÁRIO FECHA A LISTA (0130), e ele é a única entrada que não sai de
  // `COR_DO_TIPO_DE_EVENTO` — porque não é um tipo de evento: é a outra
  // ORIGEM, derivada da ficha da equipe. A cor continua saindo do mesmo lugar
  // que desenha o chip, que é o que mantém a legenda honesta.
  { cor: COR_DO_ANIVERSARIO, rotulo: ROTULO_DO_ANIVERSARIO },
];

export function CalendarioFull({
  visao,
  mes,
  janela,
  itens,
  clientes,
  pessoas,
  evento,
  usuarioId,
  podeEscrever,
}: {
  visao: VisaoDoCalendario;
  mes: string;
  janela: Janela;
  itens: ItemDoCalendario[];
  clientes: { id: string; nome: string }[];
  /** Os participantes do formulário e do detalhe. Não é filtro desde a 0105. */
  pessoas: PessoaDoCalendario[];
  evento: EventoDetalhado | null;
  usuarioId: string;
  podeEscrever: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const parametros = useSearchParams();

  const [emFoco, setEmFoco] = useState<ItemDoCalendario | null>(null);
  const [abrindo, setAbrindo] = useState<{ de: string; ate: string } | null>(
    null,
  );
  const [editando, setEditando] = useState(false);

  function navegar(mudancas: Record<string, string | null>) {
    const busca = new URLSearchParams(parametros.toString());
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor === null) busca.delete(chave);
      else busca.set(chave, valor);
    }
    router.push(`${pathname}?${busca.toString()}`);
  }

  const clienteFiltrado = parametros.get("cliente");

  const titulo = useMemo(
    () => format(parseISO(`${mes}-01`), "MMMM 'de' yyyy", { locale: ptBR }),
    [mes],
  );

  function exportarIcs() {
    // O ARQUIVO SAI DO QUE ESTÁ NA TELA, e não de uma segunda consulta: o
    // botão diz "os eventos filtrados", e buscar de novo com outros
    // parâmetros entregaria um arquivo diferente do que a pessoa está vendo.
    const texto = montarIcs(itens, new Date().toISOString());
    const url = URL.createObjectURL(
      new Blob([texto], { type: "text/calendar;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `full-hub-${mes}.ics`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      {/* NAVEGAÇÃO E VISÃO */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Mês anterior"
            onClick={() => navegar({ mes: somarMeses(mes, -1) })}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button variant="outline" onClick={() => navegar({ mes: null })}>
            Hoje
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Próximo mês"
            onClick={() => navegar({ mes: somarMeses(mes, 1) })}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>

        <h2 className="text-text-primary min-w-[10rem] text-lg font-semibold capitalize">
          {titulo}
        </h2>

        <div className="ml-auto flex flex-wrap items-center gap-1">
          {VISOES.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => navegar({ visao: v === "mes" ? null : v })}
              aria-pressed={visao === v}
              className={cn(
                "rounded-full border border-input bg-card px-3 py-1.5 text-xs transition-colors",
                visao === v
                  ? "border-accent-strong bg-blue-soft text-accent-strong font-medium"
                  : "text-text-secondary hover:bg-muted",
              )}
            >
              {ROTULOS_DE_VISAO[v]}
            </button>
          ))}

          <Button
            variant="outline"
            size="sm"
            onClick={exportarIcs}
            disabled={itens.length === 0}
          >
            <Download aria-hidden className="size-4" />
            .ics
          </Button>

          {podeEscrever ? (
            <Button
              size="sm"
              onClick={() => {
                setEditando(false);
                setAbrindo({ de: janela.inicio, ate: janela.inicio });
              }}
            >
              <Plus aria-hidden className="size-4" />
              Novo evento
            </Button>
          ) : null}
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {LEGENDA.map((entrada) => (
          <li
            key={entrada.rotulo}
            className="text-text-secondary flex shrink-0 items-center gap-1.5"
          >
            <span aria-hidden className={cn("size-2.5 rounded-full", entrada.cor)} />
            {entrada.rotulo}
          </li>
        ))}
      </ul>

      {/* FILTROS */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          value={clienteFiltrado ?? ""}
          onChange={(e) => navegar({ cliente: e.target.value || null })}
          aria-label="Filtrar por cliente"
          className="border-border bg-surface-card text-text-primary rounded-md border px-2 py-1.5"
        >
          <option value="">Todos os clientes</option>
          {clientes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>

      </div>

      {/* A VISÃO */}
      {itens.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Nada neste período"
          description={
            clienteFiltrado
              ? "Nenhum evento desta conta neste período."
              : "Nenhum evento marcado."
          }
        />
      ) : visao === "mes" ? (
        <VisaoDeMes
          mes={mes}
          itens={itens}
          aoAbrir={setEmFoco}
          aoSelecionar={podeEscrever ? setAbrindo : undefined}
        />
      ) : (
        <VisaoDeSemana janela={janela} itens={itens} aoAbrir={setEmFoco} />
      )}

      {/* O DETALHE, em painel lateral: quem está varrendo o mês volta para o
          mesmo ponto, com os mesmos filtros, sem recarregar. É a mesma
          decisão de Minhas Tasks e das Recomendações. */}
      <Sheet open={emFoco !== null} onOpenChange={(v) => !v && setEmFoco(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {emFoco ? (
            <>
              <SheetHeader>
                <SheetTitle>{emFoco.titulo}</SheetTitle>
              </SheetHeader>
              <div className="space-y-4 p-4">
                <p className="text-text-muted text-xs">
                  {rotuloDoEvento(emFoco)}
                  {emFoco.cliente ? ` · ${emFoco.cliente}` : ""}
                </p>
                <p className="text-sm">
                  {emFoco.dataInicio === emFoco.dataFim
                    ? format(parseISO(emFoco.dataInicio), "dd 'de' MMMM", {
                        locale: ptBR,
                      })
                    : `${format(parseISO(emFoco.dataInicio), "dd/MM")} a ${format(parseISO(emFoco.dataFim), "dd/MM")}`}
                </p>
                <Button asChild variant="outline" className="w-full">
                  <a href={emFoco.link}>Abrir</a>
                </Button>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* O EVENTO ABERTO pela URL — é o que faz `?evento=` do sino levar
          direto ao detalhe. */}
      {evento ? (
        <DetalheDoEvento
          evento={evento}
          podeEscrever={podeEscrever}
          aoFechar={() => navegar({ evento: null })}
          aoEditar={() => {
            setEditando(true);
            setAbrindo({ de: evento.dataInicio, ate: evento.dataFim });
          }}
        />
      ) : null}

      {abrindo ? (
        <FormularioDeEvento
          inicial={editando && evento ? evento : null}
          periodo={abrindo}
          clientes={clientes}
          pessoas={pessoas}
          usuarioId={usuarioId}
          aoFechar={() => {
            setAbrindo(null);
            setEditando(false);
          }}
        />
      ) : null}
    </div>
  );
}
