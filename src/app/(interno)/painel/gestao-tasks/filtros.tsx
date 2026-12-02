"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

import { format, parseISO } from "date-fns";
import { CalendarRange } from "lucide-react";

import { FilterBar, SEM_FILTRO } from "@/components/shared/filter-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PRIORIDADES, ROTULOS_DE_PRIORIDADE, ROTULOS_DE_STATUS, STATUS_DE_TASK } from "@/lib/dominio/tasks";
import { cn } from "@/lib/utils";

export type Visao = "board" | "lista" | "calendario";

export type Filtros = {
  cliente: string;
  vertente: string;
  responsavel: string;
  prioridade: string;
  status: string;
  de: string;
  ate: string;
  atrasadas: boolean;
  visao: Visao;
};

export function lerFiltros(params: URLSearchParams): Filtros {
  const visao = params.get("visao");
  return {
    cliente: params.get("cliente") ?? SEM_FILTRO,
    vertente: params.get("vertente") ?? SEM_FILTRO,
    responsavel: params.get("responsavel") ?? SEM_FILTRO,
    prioridade: params.get("prioridade") ?? SEM_FILTRO,
    status: params.get("status") ?? SEM_FILTRO,
    de: params.get("de") ?? "",
    ate: params.get("ate") ?? "",
    atrasadas: params.get("atrasadas") === "1",
    visao: visao === "lista" || visao === "calendario" ? visao : "board",
  };
}

export function useFiltros() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filtros = lerFiltros(new URLSearchParams(params.toString()));

  const definir = useCallback(
    (campos: Partial<Record<keyof Filtros, string | boolean>>) => {
      const proximos = new URLSearchParams(params.toString());

      for (const [chave, valor] of Object.entries(campos)) {
        const vazio =
          valor === SEM_FILTRO || valor === "" || valor === false || valor === undefined;
        if (vazio) proximos.delete(chave);
        else proximos.set(chave, valor === true ? "1" : String(valor));
      }

      // replace, e não push: filtrar não é navegar. Senão o botão voltar do
      // navegador desfaz filtro por filtro em vez de sair da tela.
      router.replace(`${pathname}?${proximos.toString()}`, { scroll: false });
    },
    [params, pathname, router],
  );

  const limpar = useCallback(() => {
    const proximos = new URLSearchParams();
    if (filtros.visao !== "board") proximos.set("visao", filtros.visao);
    router.replace(`${pathname}?${proximos.toString()}`, { scroll: false });
  }, [filtros.visao, pathname, router]);

  return { filtros, definir, limpar };
}

/** "12/03 → 20/03", ou "de 12/03", ou "até 20/03". Nunca as duas datas por extenso. */
function rotuloDoPrazo(de: string, ate: string) {
  const curta = (iso: string) => format(parseISO(iso), "dd/MM");
  if (de && ate) return `${curta(de)} → ${curta(ate)}`;
  if (de) return `de ${curta(de)}`;
  if (ate) return `até ${curta(ate)}`;
  return "Prazo";
}

function ChipDePrazo({
  de,
  ate,
  aoDefinir,
}: {
  de: string;
  ate: string;
  aoDefinir: (campos: Partial<Record<keyof Filtros, string | boolean>>) => void;
}) {
  const ativo = Boolean(de || ate);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Filtrar por prazo"
          className={cn(
            "focus-visible:ring-ring/50 inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:ring-[3px] focus-visible:outline-none",
            ativo
              ? "border-blue-muted bg-accent text-accent-strong"
              : // `border-input` NO DESLIGADO, e é a mesma conta do botão
                // `outline`: sem ele o chip herda `--border` (1,07:1 sobre a
                // página) e o contorno de um controle não se vê. O ligado
                // tem a cor do `--accent` para carregar, e não precisa.
                "border-input text-muted-foreground hover:bg-accent hover:text-accent-foreground",
          )}
        >
          <CalendarRange aria-hidden className="size-3.5 shrink-0" />
          <span className="tabular-nums">{rotuloDoPrazo(de, ate)}</span>
        </button>
      </PopoverTrigger>

      {/* Mesmo motivo do seletor de status: o popover e um role="dialog". */}
      <PopoverContent align="start" aria-label="Prazo" className="w-64 space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="prazo-de" className="text-muted-foreground text-xs">
            De
          </Label>
          <Input
            id="prazo-de"
            type="date"
            className="h-8"
            value={de}
            onChange={(e) => aoDefinir({ de: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prazo-ate" className="text-muted-foreground text-xs">
            Até
          </Label>
          <Input
            id="prazo-ate"
            type="date"
            className="h-8"
            value={ate}
            onChange={(e) => aoDefinir({ ate: e.target.value })}
          />
        </div>

        {/* Limpar SÓ o prazo, e não a barra inteira: "Limpar filtros" da
            `FilterBar` derruba os quatro selects junto, e quem abriu este
            popover veio mexer numa coisa só. */}
        {ativo ? (
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => aoDefinir({ de: "", ate: "" })}
          >
            Limpar o prazo
          </Button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

export function BarraDeFiltrosDeTask({
  clientes,
  equipe,
  vertentes,
}: {
  clientes: { id: string; nome_empresa: string; fotoAssinada: string | null }[];
  equipe: { id: string; nome: string; avatar_url: string | null }[];
  vertentes: { id: string; nome: string; ativa: boolean }[];
}) {
  const { filtros, definir, limpar } = useFiltros();

  return (
    <FilterBar
      selects={[
        {
          id: "cliente",
          label: "Cliente",
          value: filtros.cliente,
          allLabel: "Todos os clientes",
          onChange: (v) => definir({ cliente: v, vertente: SEM_FILTRO }),
          options: clientes.map((c) => ({
            value: c.id,
            label: c.nome_empresa,
            avatar: {
              nome: c.nome_empresa,
              src: c.fotoAssinada,
              forma: "conta" as const,
            },
          })),
        },
        // A VERTENTE SÓ APARECE COM O CLIENTE ESCOLHIDO E A CONTA TENDO
        // ALGUMA. Um seletor vazio em "Todos os clientes" é um filtro que não
        // tem o que oferecer, e a maioria das contas não tem vertente
        // nenhuma — é a mesma decisão do campo na tela da demanda.
        ...(filtros.cliente !== SEM_FILTRO && vertentes.length > 0
          ? [
              {
                id: "vertente",
                label: "Vertente",
                value: filtros.vertente,
                allLabel: "Todas as vertentes",
                onChange: (v: string) => definir({ vertente: v }),
                options: vertentes.map((v) => ({
                  value: v.id,
                  // A DESATIVADA CONTINUA NA LISTA, dizendo que está: ela
                  // classifica demandas que já existem, e sem ela não haveria
                  // como achá-las.
                  label: v.ativa ? v.nome : `${v.nome} (desativada)`,
                })),
              },
            ]
          : []),
        {
          id: "responsavel",
          label: "Responsável",
          value: filtros.responsavel,
          allLabel: "Todos os responsáveis",
          onChange: (v) => definir({ responsavel: v }),
          options: equipe.map((p) => ({
            value: p.id,
            label: p.nome,
            avatar: { nome: p.nome, src: p.avatar_url },
          })),
        },
        {
          id: "prioridade",
          label: "Prioridade",
          value: filtros.prioridade,
          allLabel: "Todas as prioridades",
          onChange: (v) => definir({ prioridade: v }),
          options: PRIORIDADES.map((p) => ({ value: p, label: ROTULOS_DE_PRIORIDADE[p] })),
        },
        {
          id: "status",
          label: "Status",
          value: filtros.status,
          allLabel: "Todos os status",
          onChange: (v) => definir({ status: v }),
          options: STATUS_DE_TASK.map((s) => ({ value: s, label: ROTULOS_DE_STATUS[s] })),
        },
      ]}
      chips={[
        {
          id: "atrasadas",
          label: "Só atrasadas",
          active: filtros.atrasadas,
          onToggle: () => definir({ atrasadas: !filtros.atrasadas }),
        },
      ]}
      onClear={limpar}
    >
      <ChipDePrazo de={filtros.de} ate={filtros.ate} aoDefinir={definir} />
    </FilterBar>
  );
}
