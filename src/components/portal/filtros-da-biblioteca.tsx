"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SEM_VERTENTE, type FiltrosDaBiblioteca } from "@/lib/dominio/biblioteca";
import {
  ROTULO_DA_FRENTE,
  type FrenteDoCronograma,
} from "@/lib/dominio/cronograma";
import type { Vertente } from "@/lib/dominio/vertentes";
import { cn } from "@/lib/utils";

function Chip({
  ativo,
  children,
  aoClicar,
}: {
  ativo: boolean;
  children: React.ReactNode;
  aoClicar: () => void;
}) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      aria-pressed={ativo}
      className={cn(
        // min-h-9 é o alvo mínimo confortável para o polegar.
        "inline-flex min-h-9 items-center gap-2 rounded-full border border-input bg-card px-3.5 text-sm transition-colors",
        ativo
          ? "border-accent-strong bg-accent text-accent-foreground font-medium"
          : "hover:bg-accent",
      )}
    >
      {children}
    </button>
  );
}

function rotuloDoMes(mes: string): string {
  return format(parseISO(`${mes}-01`), "MMMM 'de' yyyy", { locale: ptBR });
}

export function FiltrosDaBiblioteca({
  filtros,
  encontrados,
  temAlgum,
  vertentes,
  porVertente,
  frentes,
  meses,
  formatos,
}: {
  filtros: FiltrosDaBiblioteca;
  encontrados: number;
  /** Sem nada guardado a barra some: filtrar zero é um controle que não decide nada. */
  temAlgum: boolean;
  vertentes: Vertente[];
  porVertente: Record<string, number>;
  /** As frentes que o acervo TEM, na ordem do cronograma. */
  frentes: FrenteDoCronograma[];
  /** Os meses que o acervo TEM, do mais novo para o mais antigo. */
  meses: string[];
  formatos: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const parametros = useSearchParams();

  function navegar(mudancas: Record<string, string | null>) {
    const proximos = new URLSearchParams(parametros.toString());
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor === null || valor === "") proximos.delete(chave);
      else proximos.set(chave, valor);
    }
    router.replace(`${pathname}?${proximos.toString()}`, { scroll: false });
  }

  if (!temAlgum) return null;

  const algumAtivo =
    filtros.busca !== "" ||
    filtros.vertente !== null ||
    filtros.frente !== null ||
    filtros.mes !== null;

  const semVertente = porVertente[SEM_VERTENTE] ?? 0;

  const naFileira = vertentes.filter(
    (v) => v.ativa || (porVertente[v.id] ?? 0) > 0,
  );

  return (
    <div className="space-y-4">
      {naFileira.length > 0 ? (
        <nav aria-label="Vertentes da conta" className="flex flex-wrap gap-2">
          <Chip
            ativo={filtros.vertente === null}
            aoClicar={() => navegar({ vertente: null })}
          >
            Todos os materiais
          </Chip>

          {naFileira.map((v) => (
            <Chip
              key={v.id}
              ativo={filtros.vertente === v.id}
              aoClicar={() =>
                navegar({ vertente: filtros.vertente === v.id ? null : v.id })
              }
            >
              {v.ativa ? v.nome : `${v.nome} (desativada)`}
              <span className="text-text-muted tabular-nums">
                {porVertente[v.id] ?? 0}
              </span>
            </Chip>
          ))}

          {/* ELE FICA QUANDO ESTÁ ESCOLHIDO, mesmo zerado pelos outros
              filtros: um chip ativo que some é a tela negando o que a URL diz,
              e aí não há onde clicar para desfazer. */}
          {semVertente > 0 || filtros.vertente === SEM_VERTENTE ? (
            <Chip
              ativo={filtros.vertente === SEM_VERTENTE}
              aoClicar={() =>
                navegar({
                  vertente:
                    filtros.vertente === SEM_VERTENTE ? null : SEM_VERTENTE,
                })
              }
            >
              Sem vertente
              <span className="text-text-muted tabular-nums">
                {semVertente}
              </span>
            </Chip>
          ) : null}
        </nav>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full min-w-0 sm:w-auto sm:flex-1 sm:basis-auto sm:max-w-xs">
          <Search
            aria-hidden
            className="text-text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            // `defaultValue` E NÃO `value`: com o valor controlado por uma
            // navegação de servidor, o cursor pula para o fim a cada tecla.
            defaultValue={filtros.busca}
            onChange={(evento) => navegar({ busca: evento.target.value })}
            placeholder="Buscar por nome, campanha ou demanda"
            aria-label="Buscar material"
            className="rounded-full pl-9"
          />
        </div>

        {frentes.length > 1
          ? frentes.map((frente) => (
              <Chip
                key={frente}
                ativo={filtros.frente === frente}
                aoClicar={() =>
                  navegar({
                    frente: filtros.frente === frente ? null : frente,
                  })
                }
              >
                {ROTULO_DA_FRENTE[frente]}
              </Chip>
            ))
          : null}

        {/* O FORMATO VEM DEPOIS DA FRENTE E ANTES DO MÊS, que é a ordem do
            que a pessoa procura: a frente diz de que módulo o material é, o
            formato diz o que ele É, e o mês é o recorte de tempo — o último
            porque é o que ela afrouxa quando não acha. */}
        {formatos.length > 1 ? (
          <Select
            value={filtros.formato ?? "todos"}
            onValueChange={(valor) =>
              navegar({ formato: valor === "todos" ? null : valor })
            }
          >
            <SelectTrigger
              className="w-auto min-w-36 rounded-full"
              aria-label="Filtrar por formato de arquivo"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Qualquer formato</SelectItem>
              {formatos.map((formato) => (
                <SelectItem key={formato} value={formato}>
                  {formato}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}

        {meses.length > 1 ? (
          <Select
            value={filtros.mes ?? "todos"}
            onValueChange={(valor) =>
              navegar({ mes: valor === "todos" ? null : valor })
            }
          >
            <SelectTrigger
              className="w-auto min-w-40 rounded-full"
              aria-label="Filtrar por mês"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Qualquer data</SelectItem>
              {meses.map((mes) => (
                <SelectItem key={mes} value={mes}>
                  {rotuloDoMes(mes)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}

        <p className="text-text-muted text-sm">
          {/* A CONTAGEM É A DO RECORTE, e não a do acervo inteiro: ela está ao
              lado dos controles que acabaram de produzi-la, e um número que não
              muda quando se filtra é um número sobre outra coisa. */}
          {encontrados} {encontrados === 1 ? "material" : "materiais"}
        </p>

        {algumAtivo ? (
          <button
            type="button"
            onClick={() =>
              navegar({ busca: null, vertente: null, frente: null, mes: null })
            }
            className="text-text-muted hover:text-foreground inline-flex items-center gap-1 text-sm underline underline-offset-4"
          >
            <X aria-hidden className="size-3.5" />
            Limpar
          </button>
        ) : null}
      </div>
    </div>
  );
}
