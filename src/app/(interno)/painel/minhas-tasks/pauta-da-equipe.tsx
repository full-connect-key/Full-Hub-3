"use client";

import { useState } from "react";

import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarClock, Search, Users } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { DateBadge } from "@/components/shared/date-badge";
import { DiaDeTrabalho } from "@/components/shared/dia-de-trabalho";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Input } from "@/components/ui/input";
import type { BuscaNaPauta, CargaDaEquipe } from "@/lib/dados/pauta-da-equipe";
import type { DiaDeDisponibilidade } from "@/lib/dominio/disponibilidade";
import { MINIMO_PARA_BUSCAR } from "@/lib/dominio/busca";
import {
  COR_DO_NIVEL,
  ROTULOS_DE_NIVEL,
  nivelDaCarga,
} from "@/lib/dominio/calendario";
import type { Prazos } from "@/lib/dados/minhas-tasks";
import { formatarMinutos } from "@/lib/dominio/tempo";
import { cn } from "@/lib/utils";

import { destinoDaEtapa, type LinhaPessoal } from "./linhas";
import { MinhaLista } from "./minha-lista";
import { PainelLateralDaTask } from "./painel-lateral";

export function PautaDaEquipe({
  carga,
  pessoa,
  linhas,
  diaEscolhido,
  prazos,
  usuarioId,
  souGestor,
  busca,
  assumeAoMexer,
}: {
  /** Nulo quando a leitura da carga falhou — a grade diz isso em vez de mentir. */
  carga: CargaDaEquipe | null;
  /** Quem está escolhido, e o nome dela para o cabeçalho da pauta. */
  pessoa: { id: string; nome: string } | null;
  /** A pauta de quem está escolhido. Vazia quando ninguém está. */
  linhas: LinhaPessoal[];
  diaEscolhido: DiaDeDisponibilidade | null;
  prazos: Prazos;
  usuarioId: string;
  souGestor: boolean;
  busca: BuscaNaPauta | null;
  assumeAoMexer: boolean;
}) {
  const router = useRouter();
  const caminho = usePathname();
  const parametros = useSearchParams();
  const [taskAberta, setTaskAberta] = useState<string | null>(null);

  const linhaAberta = taskAberta
    ? linhas.find((l) => l.taskId === taskAberta)
    : undefined;
  const destinoDaTaskAberta = linhaAberta ? destinoDaEtapa(linhaAberta) : null;

  function escolher(id: string | null, dia: string | null) {
    const proximos = new URLSearchParams(parametros.toString());
    if (id === null) proximos.delete("pessoa");
    else proximos.set("pessoa", id);
    if (dia === null) proximos.delete("dia");
    else proximos.set("dia", dia);
    router.replace(`${caminho}?${proximos.toString()}`, { scroll: false });
  }

  function buscar(valor: string) {
    const limpo = valor.trim();
    if (limpo === (busca?.termo ?? "")) return;

    const proximos = new URLSearchParams(parametros.toString());
    if (limpo === "") proximos.delete("busca");
    else proximos.set("busca", limpo);
    router.replace(`${caminho}?${proximos.toString()}`, { scroll: false });
  }

  // O DIA MARCADO SAI DO QUE O SERVIDOR RESOLVEU, nunca do parâmetro cru: é a
  // mesma régua da pessoa, que se resolve pela lista da grade. Um `?dia=` de
  // outra semana não marca célula nenhuma, porque não existe célula dele.
  const diaAtual = diaEscolhido?.data ?? null;

  return (
    <div className="space-y-5">
      <section
        aria-labelledby="pauta-semana"
        className="bg-card rounded-card shadow-cartao border-input overflow-hidden border"
      >
        <header className="border-input flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <h2
            id="pauta-semana"
            className="text-text-primary flex items-center gap-2 text-sm font-semibold"
          >
            <CalendarClock aria-hidden className="text-text-secondary size-4" />
            A semana da equipe
          </h2>
          <ul className="text-text-secondary flex flex-wrap items-center gap-3 text-[11px]">
            {(["folgado", "cheio", "estourado"] as const).map((nivel) => (
              <li key={nivel} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className={cn("size-3 rounded-sm", COR_DO_NIVEL[nivel])}
                />
                {ROTULOS_DE_NIVEL[nivel]}
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="border-text-muted size-3 rounded-sm border border-dashed"
              />
              fora
            </li>
          </ul>
        </header>

        {carga === null ? (
          /* A LEITURA FALHOU, e a grade diz isso. Desenhá-la vazia afirmaria
             que ninguém tem nada nesta semana, que é o pior jeito de uma
             leitura falhar — é a decisão de `--warning` e nunca `--danger`:
             não há erro de ninguém aqui. */
          <p className="text-warning px-4 py-6 text-sm">
            Não foi possível ler a carga da equipe agora. A pauta de cada
            pessoa continua abrindo pelo nome.
          </p>
        ) : carga.pessoas.length === 0 ? (
          <p className="text-text-secondary px-4 py-6 text-sm">
            Ninguém com ficha ativa na equipe.
          </p>
        ) : (
          <div
            className="focus-visible:ring-ring overflow-x-auto rounded-md focus-visible:ring-2 focus-visible:outline-none"
            tabIndex={0}
            role="region"
            aria-label="A carga da equipe nos cinco dias úteis desta semana"
          >
            <table className="w-full min-w-[34rem] border-collapse text-sm">
              <caption className="sr-only">
                Minutos comprometidos de cada pessoa da equipe em cada dia útil
                desta semana.
              </caption>
              <thead>
                <tr className="text-text-secondary text-[11px] uppercase">
                  <th scope="col" className="px-4 py-2 text-left font-medium">
                    Pessoa
                  </th>
                  {carga.dias.map((dia) => (
                    <th
                      key={dia}
                      scope="col"
                      className={cn(
                        "px-2 py-2 text-center font-medium",
                        /* HOJE FICA MARCADO, e é a única coluna que recebe
                           peso: numa grade de cinco dias iguais a pessoa
                           conta no dedo qual é o de hoje. */
                        dia === carga.hoje && "text-text-primary font-semibold",
                      )}
                    >
                      {format(parseISO(dia), "EEE d", { locale: ptBR })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {carga.pessoas.map((p) => (
                  <tr key={p.id} className="border-input border-t">
                    <th scope="row" className="px-4 py-2 text-left font-normal">
                      {/* O NOME É O BOTÃO, e não uma seta ao lado: numa lista
                          de quinze linhas, quinze setas são quinze alvos
                          gritando — é a decisão do chevron do seletor de
                          responsável, pelo outro lado. */}
                      <button
                        type="button"
                        onClick={() =>
                          escolher(p.id === pessoa?.id ? null : p.id, null)
                        }
                        aria-pressed={p.id === pessoa?.id}
                        className={cn(
                          "flex items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors",
                          p.id === pessoa?.id
                            ? "bg-action-soft text-action-text font-semibold"
                            : "text-text-primary hover:bg-muted",
                        )}
                      >
                        <UserAvatar
                          name={p.nome}
                          src={p.avatar_url}
                          size="xs"
                          tooltip={false}
                        />
                        <span className="truncate">{p.nome}</span>
                      </button>
                    </th>
                    {p.dias.map((d) => {
                      const nivel = nivelDaCarga(d, p.capacidadeMinutos);
                      return (
                        <td key={d.dia} className="px-1.5 py-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              escolher(
                                p.id,
                                p.id === pessoa?.id && d.dia === diaAtual
                                  ? null
                                  : d.dia,
                              )
                            }
                            aria-pressed={p.id === pessoa?.id && d.dia === diaAtual}
                            title={`${p.nome} · ${format(parseISO(d.dia), "d 'de' MMMM", { locale: ptBR })} · ${d.etapas} etapa(s), ${ROTULOS_DE_NIVEL[nivel]}`}
                            className={cn(
                              "text-text-primary focus-visible:ring-ring inline-flex min-w-11 justify-center rounded-md px-1.5 py-1 text-xs tabular-nums transition-shadow focus-visible:ring-2 focus-visible:outline-none",
                              COR_DO_NIVEL[nivel],
                              d.ausente && "border-text-muted border border-dashed",
                              p.id === pessoa?.id &&
                                d.dia === diaAtual &&
                                "ring-accent-strong ring-offset-card ring-2 ring-offset-1",
                            )}
                          >
                            <span className="sr-only">
                              {p.nome}, {format(parseISO(d.dia), "EEEE", { locale: ptBR })}:{" "}
                              {d.ausente ? "fora, " : ""}
                              {d.etapas} etapa{d.etapas === 1 ? "" : "s"},{" "}
                              {ROTULOS_DE_NIVEL[nivel]}. Abrir o dia.{" "}
                            </span>
                            <span aria-hidden>
                              {d.etapas === 0 ? "—" : formatarMinutos(d.minutos)}
                            </span>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        aria-labelledby="pauta-busca"
        className="bg-card rounded-card shadow-cartao border-input space-y-3 border p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="pauta-busca"
            className="text-text-primary flex items-center gap-2 text-sm font-semibold"
          >
            <Search aria-hidden className="size-4" />
            Achar uma etapa pelo título
          </h2>
          <div className="relative">
            <Search
              aria-hidden
              className="text-text-muted pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
            />
            <Input
              /* O CAMPO É SOLTO, COM `key` NA PALAVRA DA URL, e não um
                 `useState` ressincronizado por efeito: `setState` no corpo de
                 um efeito dispara renderização em cascata, e o `react-hooks`
                 do projeto reprova. É a decisão da busca da auditoria. */
              key={busca?.termo ?? ""}
              defaultValue={busca?.termo ?? ""}
              type="search"
              aria-label="Achar uma etapa pelo título"
              placeholder="Título da etapa ou da demanda…"
              className="h-9 w-64 pl-8"
              onBlur={(e) => buscar(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  buscar(e.currentTarget.value);
                }
              }}
            />
          </div>
        </div>

        {busca === null ? (
          <p className="text-text-secondary text-xs">
            Procura em toda a pauta da equipe, desde sempre — pelo nome da etapa
            ou da demanda. O resultado diz de quem ela é.
          </p>
        ) : busca.termo.length < MINIMO_PARA_BUSCAR ? (
          <p className="text-text-secondary text-xs">
            Escreva ao menos {MINIMO_PARA_BUSCAR} letras.
          </p>
        ) : busca.achadas.length === 0 ? (
          /* AS DUAS FRASES DO VAZIO SÃO DUAS, como na trilha de auditoria: o
             repouso diz o que a busca alcança, e esta diz que o termo não
             achou — sem ela, quem procura e não acha conclui que a pauta não
             guarda o trabalho antigo. */
          <p className="text-text-secondary text-xs">
            Nenhuma etapa com <strong>{busca.termo}</strong> no título, nem na
            demanda. Rascunho não entra: ele é de quem o criou.
          </p>
        ) : (
          <div className="space-y-2">
            <p className="text-text-secondary text-xs">
              {busca.achadas.length === busca.total
                ? `${busca.total} ${busca.total === 1 ? "etapa" : "etapas"}`
                : /* O CORTE DIZ QUANTOS SOBRARAM, que é a regra do Resumo da
                     Agência: cortar calado faz a pessoa concluir que aquilo é
                     tudo. E o total conta ETAPAS e não linhas, porque uma
                     etapa com duas pessoas é uma etapa. */
                  `${busca.achadas.length} de ${busca.total} etapas — escreva mais para estreitar`}
            </p>
            <ul className="space-y-2">
              {busca.achadas.map((a) => (
                <li
                  key={a.subtaskId}
                  className="border-input bg-card rounded-card flex flex-wrap items-center gap-x-3 gap-y-1 border px-3 py-2"
                >
                  {/* O TÍTULO TEM PISO E É O PRIMEIRO A NÃO CEDER LARGURA:
                      ele é a única coisa que a linha existe para dizer, e é a
                      terceira vez que esta casa paga isso. */}
                  <div className="min-w-[14rem] flex-1">
                    <p className="text-text-primary truncate text-sm font-medium">
                      {a.etapa}
                    </p>
                    <p className="text-text-muted truncate text-xs">
                      {a.cliente ? `${a.cliente} · ` : ""}
                      {a.demanda}
                    </p>
                  </div>

                  <StatusBadge status={a.status} />
                  {a.prazo ? <DateBadge date={a.prazo} /> : null}

                  {a.pessoas.length === 0 ? (
                    <span className="text-warning text-xs font-medium">
                      Sem responsável
                    </span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1">
                      {a.pessoas.map((pes) => (
                        <button
                          key={pes.id}
                          type="button"
                          onClick={() => escolher(pes.id, null)}
                          aria-pressed={pes.id === pessoa?.id}
                          className={cn(
                            "border-input bg-card flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs transition",
                            pes.id === pessoa?.id
                              ? "bg-action-soft text-action-text border-transparent"
                              : "text-text-secondary hover:border-action-text",
                          )}
                        >
                          <UserAvatar
                            name={pes.nome}
                            src={pes.avatar_url}
                            size="xs"
                            tooltip={false}
                          />
                          {pes.nome}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {pessoa !== null && diaEscolhido !== null ? (
        <section aria-labelledby="pauta-do-dia" className="space-y-2">
          <h2
            id="pauta-do-dia"
            className="text-text-primary text-sm font-semibold"
          >
            O dia de {pessoa.nome}
          </h2>
          <DiaDeTrabalho dia={diaEscolhido} />
        </section>
      ) : null}

      {/* ------------------------------------------------------------------
          A PAUTA DE QUEM FOI ESCOLHIDO
         ------------------------------------------------------------------ */}
      {pessoa === null ? (
        <EmptyState
          className="bg-card rounded-card shadow-cartao border-solid"
          icon={Users}
          title="Escolha uma pessoa"
          description="Clique num nome da grade acima para ver a pauta dela, etapa por etapa — ou num dia, para ver o que ocupa aquele dia."
        />
      ) : (
        <section aria-labelledby="pauta-da-pessoa" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="pauta-da-pessoa"
              className="text-text-primary text-sm font-semibold"
            >
              A pauta de {pessoa.nome}
            </h2>
            {linhas.length > 0 ? (
              <p className="text-text-muted text-xs">
                {linhas.length}{" "}
                {linhas.length === 1 ? "etapa" : "etapas"}, de todos os meses —
                não só desta semana.
              </p>
            ) : null}
            <p className="text-text-secondary text-xs">
              {assumeAoMexer
                ? "Mexer numa etapa daqui faz a responsabilidade dela passar a ser sua."
                : "Mexer numa etapa daqui fica registrado no seu nome, sem trocar o responsável."}
            </p>
          </div>

          <MinhaLista
            linhas={linhas}
            prazos={prazos}
            usuarioId={usuarioId}
            souGestor={souGestor}
            souDaEquipe
            aoAbrir={setTaskAberta}
          />
        </section>
      )}

      <PainelLateralDaTask
        taskId={taskAberta}
        destino={destinoDaTaskAberta}
        aoFechar={() => setTaskAberta(null)}
      />
    </div>
  );
}
