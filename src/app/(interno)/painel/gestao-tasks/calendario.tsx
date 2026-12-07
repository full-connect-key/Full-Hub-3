"use client";

import {
  type ComponentPropsWithoutRef,
  type Ref,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  isValid,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserAvatar } from "@/components/shared/user-avatar";
import {
  LEGENDA_DO_CALENDARIO,
  ROTULO_DO_ITEM_DE_CALENDARIO,
  ROTULOS_DE_PRIORIDADE,
  TINTA_DA_SITUACAO,
  situacaoDoPrazo,
} from "@/lib/dominio/tasks";
import type { ItemDeCalendario } from "@/lib/dados/tasks";
import { cn } from "@/lib/utils";

const DIAS_DA_SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

const PREFIXO_DA_ETAPA = "subtarefa-";

function comecoDoItem(item: ItemDeCalendario) {
  return item.inicio && item.inicio <= item.prazo ? item.inicio : item.prazo;
}

function dataDaChave(chave: string) {
  return new Date(`${chave}T12:00:00`);
}

/** Um trecho de faixa dentro de UMA semana da grade. */
type PedacoDaSemana = {
  item: ItemDeCalendario;
  /** 1 a 7, como `gridColumnStart`. */
  col: number;
  /** Exclusivo, como `gridColumnEnd`: 8 é "até o fim da semana". */
  colFim: number;
  /** A faixa começa ANTES desta semana — o canto achatado e sem a barra. */
  continua: boolean;
  /** A faixa termina DEPOIS desta semana. */
  segue: boolean;
  /** A linha da grade onde o pedaço cabe, contada do zero. */
  trilha: number;
};

function pedacosDaSemana(
  semana: string[],
  itens: ItemDeCalendario[],
  teto: number,
) {
  const primeiro = semana[0];
  const ultimo = semana[semana.length - 1];

  const crus = itens
    .map((item) => {
      const de = comecoDoItem(item);
      if (de > ultimo || item.prazo < primeiro) return null;
      const col = semana.indexOf(de > primeiro ? de : primeiro) + 1;
      const colFim =
        item.prazo < ultimo ? semana.indexOf(item.prazo) + 2 : semana.length + 1;
      return {
        item,
        col,
        colFim,
        continua: de < primeiro,
        segue: item.prazo > ultimo,
      };
    })
    .filter((pedaco): pedaco is NonNullable<typeof pedaco> => pedaco !== null)
    .sort(
      (a, b) =>
        a.col - b.col ||
        (b.colFim - b.col) - (a.colFim - a.col) ||
        a.item.prazo.localeCompare(b.item.prazo) ||
        a.item.chave.localeCompare(b.item.chave),
    );

  const fimDaTrilha: number[] = [];
  const pedacos: PedacoDaSemana[] = [];
  const escondidos = new Map<string, number>();

  for (const cru of crus) {
    let trilha = fimDaTrilha.findIndex((fim) => fim < cru.col);
    if (trilha === -1) {
      trilha = fimDaTrilha.length;
      fimDaTrilha.push(0);
    }
    fimDaTrilha[trilha] = cru.colFim - 1;

    if (trilha < teto) {
      pedacos.push({ ...cru, trilha });
      continue;
    }
    for (let coluna = cru.col; coluna < cru.colFim; coluna += 1) {
      const chave = semana[coluna - 1];
      escondidos.set(chave, (escondidos.get(chave) ?? 0) + 1);
    }
  }

  return { pedacos, escondidos, trilhas: Math.min(fimDaTrilha.length, teto) };
}

export function CalendarioDeTasks({
  itens,
  prazos,
  aoAbrir,
  aoMover,
}: {
  itens: ItemDeCalendario[];
  /** Régua de datas calculada no servidor, para não classificar por fuso. */
  prazos: { hoje: string; fimDaSemana: string };
  /** Quando existe, o item abre isto em vez de navegar para a página. */
  aoAbrir?: (taskId: string) => void;
  aoMover?: (
    etapa: { id: string; taskId: string },
    datas: { data_inicio: string | null; prazo: string },
  ) => Promise<{ ok: boolean; error?: string }>;
}) {
  const router = useRouter();
  // O MÊS E O MODO MORAM NA URL (`?cal=` e `?calmodo=`), como todo filtro
  // do produto. Eram `useState` e se perdiam ao abrir uma demanda: o "Voltar"
  // devolvia a lista de filtros certa e o calendário no mês de hoje.
  const caminho = usePathname();
  const parametros = useSearchParams();
  const daUrl = parametros.get("cal");
  const lida = daUrl ? parseISO(daUrl) : null;
  const [referencia, setReferenciaLocal] = useState(
    lida && isValid(lida) ? lida : new Date(),
  );
  const [modo, setModoLocal] = useState<"mes" | "semana">(
    parametros.get("calmodo") === "semana" ? "semana" : "mes",
  );

  function gravarNaUrl(data: Date, novoModo: "mes" | "semana") {
    const proximos = new URLSearchParams(parametros.toString());
    proximos.set("cal", format(data, "yyyy-MM-dd"));
    if (novoModo === "semana") proximos.set("calmodo", "semana");
    else proximos.delete("calmodo");
    router.replace(`${caminho}?${proximos.toString()}`, { scroll: false });
  }

  function setReferencia(valor: Date | ((atual: Date) => Date)) {
    const nova = typeof valor === "function" ? valor(referencia) : valor;
    setReferenciaLocal(nova);
    gravarNaUrl(nova, modo);
  }

  function setModo(novo: "mes" | "semana") {
    setModoLocal(novo);
    gravarNaUrl(referencia, novo);
  }
  // O DIA ABERTO EMBAIXO DA GRADE — decisão do usuário: *"quando tiver muitas
  // tasks no mesmo dia, deixe uma aba a ser aberta para mostrar todas"*.
  const [diaAberto, setDiaAberto] = useState<string | null>(null);

  const dias = useMemo(() => {
    if (modo === "semana") {
      const inicio = startOfWeek(referencia, { weekStartsOn: 1 });
      return eachDayOfInterval({ start: inicio, end: addDays(inicio, 6) });
    }
    // A grade do mês começa na segunda da primeira semana e termina no domingo
    // da última, para as colunas ficarem alinhadas.
    return eachDayOfInterval({
      start: startOfWeek(startOfMonth(referencia), { weekStartsOn: 1 }),
      end: endOfWeek(endOfMonth(referencia), { weekStartsOn: 1 }),
    });
  }, [modo, referencia]);

  const semanas = useMemo(() => {
    const chaves = dias.map((dia) => format(dia, "yyyy-MM-dd"));
    const fatias: string[][] = [];
    for (let i = 0; i < chaves.length; i += 7) fatias.push(chaves.slice(i, i + 7));
    return fatias;
  }, [dias]);

  const [movidos, setMovidos] = useState<
    Record<string, { inicio: string | null; prazo: string }>
  >({});

  const itensNaTela = useMemo(
    () =>
      itens.map((item) =>
        movidos[item.chave] ? { ...item, ...movidos[item.chave] } : item,
      ),
    [itens, movidos],
  );

  const porDia = useMemo(() => {
    const mapa = new Map<string, ItemDeCalendario[]>();
    for (const semana of semanas) {
      for (const chave of semana) {
        mapa.set(
          chave,
          itensNaTela.filter(
            (item) => comecoDoItem(item) <= chave && chave <= item.prazo,
          ),
        );
      }
    }
    return mapa;
  }, [semanas, itensNaTela]);

  const cabemNaCelula = modo === "semana" ? 6 : 3;

  const chavesNaGrade = useMemo(
    () => new Set(dias.map((dia) => format(dia, "yyyy-MM-dd"))),
    [dias],
  );
  const aberto = diaAberto && chavesNaGrade.has(diaAberto) ? diaAberto : null;
  const itensDoDiaAberto = aberto ? (porDia.get(aberto) ?? []) : [];

  // UM LUGAR SÓ DECIDE PARA ONDE O CHIP LEVA, e ele é lido pela célula e pelo
  // painel: duas cópias divergiriam no destino, que é a única coisa que o
  // chip faz.
  function abrir(item: ItemDeCalendario) {
    // A campanha tem destino próprio e não abre o painel lateral de demanda:
    // ela não é uma, e o painel mostraria campos que ela não tem.
    if (item.href) return router.push(item.href);
    if (aoAbrir) return aoAbrir(item.taskId);
    router.push(`/painel/gestao-tasks/${item.taskId}`);
  }

  const podeMover = (item: ItemDeCalendario) =>
    Boolean(aoMover) && item.tipo === "subtarefa" && !item.concluida;

  const [arrastando, setArrastando] = useState<string | null>(null);
  const itemArrastado = arrastando
    ? (itensNaTela.find((item) => item.chave === arrastando) ?? null)
    : null;

  const sensores = useSensors(
    // Só começa a arrastar depois de 6px, como o board: sem isso um clique
    // para abrir a etapa viraria um arrasto acidental.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  async function aoSoltar(evento: DragEndEvent) {
    setArrastando(null);
    if (!aoMover) return;

    const chave = String(evento.active.id);
    const destino = evento.over ? String(evento.over.id) : null;
    if (!destino) return;

    const item = itensNaTela.find((atual) => atual.chave === chave);
    if (!item || !podeMover(item)) return;

    const de = comecoDoItem(item);
    if (de === destino) return;

    const duracao = differenceInCalendarDays(
      dataDaChave(item.prazo),
      dataDaChave(de),
    );
    const prazo = format(addDays(dataDaChave(destino), duracao), "yyyy-MM-dd");
    const datas = { data_inicio: item.inicio ? destino : null, prazo };

    const antes = { inicio: item.inicio, prazo: item.prazo };
    setMovidos((atual) => ({
      ...atual,
      [chave]: { inicio: datas.data_inicio, prazo },
    }));

    const resultado = await aoMover(
      { id: chave.slice(PREFIXO_DA_ETAPA.length), taskId: item.taskId },
      datas,
    );
    if (!resultado.ok) {
      setMovidos((atual) => ({ ...atual, [chave]: antes }));
      toast.error(resultado.error ?? "Não foi possível mover a etapa.");
      return;
    }
    router.refresh();
  }

  // O PAINEL ROLA PARA A VISTA, e isto não é enfeite: a grade do mês tem seis
  // semanas e passa de mil pixels, então o painel nasce abaixo da dobra —
  // clicar no "+2" pareceria não fazer nada. `block: "nearest"` e não
  // `"center"`: quando ele já está visível, nada se mexe.
  const painelDoDia = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (aberto) painelDoDia.current?.scrollIntoView({ block: "nearest" });
  }, [aberto]);

  function navegar(passo: number) {
    setReferencia((atual) =>
      modo === "semana" ? addWeeks(atual, passo) : addMonths(atual, passo),
    );
  }

  const titulo =
    modo === "semana"
      ? `${format(startOfWeek(referencia, { weekStartsOn: 1 }), "d 'de' MMM", { locale: ptBR })} – ${format(endOfWeek(referencia, { weekStartsOn: 1 }), "d 'de' MMM 'de' yyyy", { locale: ptBR })}`
      : format(referencia, "MMMM 'de' yyyy", { locale: ptBR });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            onClick={() => navegar(-1)}
            aria-label="Anterior"
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => navegar(1)}
            aria-label="Próximo"
          >
            <ChevronRight aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setReferencia(new Date())}
          >
            Hoje
          </Button>
        </div>

        {/* first-letter, e não capitalize: este maiúsculiza cada palavra e
            produziria "Setembro De 2026". */}
        <h2 className="text-sm font-medium first-letter:uppercase">{titulo}</h2>

        <div className="ml-auto flex items-center gap-2">
          <Select
            value={modo}
            onValueChange={(v) => setModo(v as "mes" | "semana")}
          >
            <SelectTrigger aria-label="Visualização" size="sm" className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="mes">Mês</SelectItem>
              <SelectItem value="semana">Semana</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="bg-surface-card overflow-hidden rounded-xl border">
        <div className="bg-muted text-muted-foreground grid grid-cols-7 border-b text-xs">
          {DIAS_DA_SEMANA.map((dia) => (
            <div key={dia} className="px-2 py-1.5 text-center font-medium">
              {dia}
            </div>
          ))}
        </div>

        <DndContext
          sensors={sensores}
          collisionDetection={pointerWithin}
          onDragStart={(evento) => setArrastando(String(evento.active.id))}
          onDragCancel={() => setArrastando(null)}
          onDragEnd={aoSoltar}
        >
          {semanas.map((semana) => {
            const { pedacos, escondidos, trilhas } = pedacosDaSemana(
              semana,
              itensNaTela,
              cabemNaCelula,
            );

            return (
              <div
                key={semana[0]}
                className={cn(
                  "relative min-h-32",
                  modo === "semana" && "min-h-64",
                )}
              >
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 grid grid-cols-7"
                >
                  {semana.map((chave) => (
                    <CelulaDoDia
                      key={chave}
                      dia={chave}
                      foraDoMes={
                        modo === "mes" &&
                        !isSameMonth(dataDaChave(chave), referencia)
                      }
                      alvo={Boolean(arrastando)}
                    />
                  ))}
                </div>

                <div className="relative grid grid-cols-7 gap-y-1 py-1.5">
                  {semana.map((chave, coluna) => (
                    <div
                      key={`numero-${chave}`}
                      className="px-1.5"
                      style={{ gridColumnStart: coluna + 1, gridRow: 1 }}
                    >
                      <span
                        className={cn(
                          "inline-flex size-5 items-center justify-center rounded-full text-xs tabular-nums",
                          // `text-muted-foreground` inteiro, sem o `/60`: a
                          // 60% o número do dia dava 2,68:1. O dia de outro
                          // mês já se distingue pelo fundo da célula.
                          modo === "mes" &&
                            !isSameMonth(dataDaChave(chave), referencia) &&
                            "text-muted-foreground",
                          isToday(dataDaChave(chave)) &&
                            "bg-brand text-brand-foreground font-medium",
                        )}
                      >
                        {format(dataDaChave(chave), "d")}
                      </span>
                    </div>
                  ))}

                  {pedacos.map((pedaco) => (
                    <div
                      // A CHAVE LEVA A SEMANA, porque a mesma faixa aparece
                      // em duas linhas quando ela atravessa a virada — dois
                      // elementos para um item só, e com a chave do item
                      // sozinha o React veria duplicata.
                      key={`${pedaco.item.chave}-${semana[0]}`}
                      // `min-w-0` é o que faz o `truncate` do título valer:
                      // sem ele o item de grade se recusa a ficar menor que o
                      // conteúdo e a faixa estoura a coluna — é a coluna de
                      // domingo do Cronograma pela quarta vez.
                      className={cn(
                        "min-w-0 px-1.5",
                        pedaco.continua && "pl-0",
                        pedaco.segue && "pr-0",
                      )}
                      style={{
                        gridColumnStart: pedaco.col,
                        gridColumnEnd: pedaco.colFim,
                        gridRow: pedaco.trilha + 2,
                      }}
                    >
                      <PedacoArrastavel
                        pedaco={pedaco}
                        prazos={prazos}
                        abrir={abrir}
                        arrastavel={podeMover(pedaco.item)}
                        arrastando={arrastando === pedaco.item.chave}
                      />
                    </div>
                  ))}

                  {semana.map((chave, coluna) => {
                    const sobraram = escondidos.get(chave) ?? 0;
                    if (sobraram === 0) return null;
                    const doDia = porDia.get(chave) ?? [];

                    return (
                      <div
                        key={`mais-${chave}`}
                        className="px-1.5"
                        style={{
                          gridColumnStart: coluna + 1,
                          gridRow: trilhas + 2,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setDiaAberto(aberto === chave ? null : chave)
                          }
                          // O RÓTULO ACESSÍVEL DIZ O DIA, e o visível não:
                          // quem lê a tela vê o "+2" dentro da célula de 12
                          // de março e não precisa que ele se repita; quem
                          // OUVE chega no botão sem o contexto da célula.
                          aria-label={`Ver os ${doDia.length} itens de ${format(dataDaChave(chave), "d 'de' MMMM", { locale: ptBR })}`}
                          aria-expanded={aberto === chave}
                          className="text-text-secondary hover:text-text-primary w-full rounded px-1 py-0.5 text-left text-[11px] font-medium underline-offset-2 hover:underline"
                        >
                          {aberto === chave
                            ? "fechar"
                            : `+${sobraram} ${sobraram === 1 ? "item" : "itens"}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <DragOverlay dropAnimation={null}>
            {itemArrastado ? (
              <div className="w-36">
                <ChipDoItem item={itemArrastado} prazos={prazos} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {aberto && itensDoDiaAberto.length > 0 ? (
        <section
          ref={painelDoDia}
          className="bg-surface-card rounded-card shadow-cartao space-y-2 border p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-text-primary text-sm font-semibold">
              {format(new Date(`${aberto}T12:00:00`), "EEEE, d 'de' MMMM", {
                locale: ptBR,
              })}
              <span className="text-text-secondary ml-2 font-normal">
                {itensDoDiaAberto.length === 1
                  ? "1 item"
                  : `${itensDoDiaAberto.length} itens`}
              </span>
            </h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDiaAberto(null)}
            >
              Fechar
            </Button>
          </div>

          {/* DUAS COLUNAS A PARTIR DE `sm`, e não uma lista corrida: o chip é
              estreito por desenho — ele foi feito para uma célula de 158px —,
              e numa faixa de 1100px uma coluna só deixaria dois terços da
              linha vazios. */}
          <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {itensDoDiaAberto.map((item) => (
              <li key={item.chave}>
                <ChipDoItem
                  item={item}
                  prazos={prazos}
                  onClick={() => abrir(item)}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* E A LEGENDA ERA O MESMO BURACO, numa caixa própria: `rounded-lg
          border` sem fundo, logo abaixo da grade. Com a grade branca ela
          ficaria sendo a única faixa cinza da tela. Branco e borda, sem
          sombra: ela é informação subordinada, não um cartão a levantar. */}
      <div className="bg-surface-card text-text-secondary flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border px-3 py-2 text-xs">
        <span className="text-text-primary font-medium">Legenda</span>
        {LEGENDA_DO_CALENDARIO.map(({ situacao, rotulo }) => {
          const tinta = TINTA_DA_SITUACAO[situacao];
          return (
            <span key={situacao} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className={cn(
                  "relative h-4 w-6 overflow-hidden rounded",
                  tinta.chip,
                )}
              >
                <span
                  className={cn("absolute inset-y-0 left-0 w-1", tinta.barra)}
                />
              </span>
              {rotulo}
            </span>
          );
        })}
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="border-border size-2.5 rounded border border-dotted"
          />
          Campanha — abre em outro módulo
        </span>
      </div>
    </div>
  );
}

function CelulaDoDia({
  dia,
  foraDoMes,
  alvo,
}: {
  dia: string;
  foraDoMes: boolean;
  alvo: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: dia, disabled: !alvo });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "border-r border-b last:border-r-0",
        foraDoMes && "bg-surface-page",
        // O MESMO PAR DO BOARD DE DEMANDAS (`bg-accent`), porque é o mesmo
        // gesto: duas telas pintando o alvo de duas cores fariam a pessoa
        // reaprender o que o realce quer dizer.
        isOver && "bg-accent",
      )}
    />
  );
}

function PedacoArrastavel({
  pedaco,
  prazos,
  abrir,
  arrastavel,
  arrastando,
}: {
  pedaco: PedacoDaSemana;
  prazos: { hoje: string; fimDaSemana: string };
  abrir: (item: ItemDeCalendario) => void;
  arrastavel: boolean;
  arrastando: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: pedaco.item.chave,
    disabled: !arrastavel,
  });

  // O dnd-kit devolve `role="button"` e `tabIndex` em `attributes`, e o chip
  // JÁ É um `<button>`: espalhá-los daria o papel repetido e duas paradas de
  // Tab para a mesma coisa — `nested-interactive`, crítico no axe, que o
  // cartão do board de demandas já pagou uma vez.
  const { role: _papel, tabIndex: _parada, ...aria } = attributes;

  return (
    <ChipDoItem
      ref={setNodeRef}
      item={pedaco.item}
      prazos={prazos}
      continua={pedaco.continua}
      segue={pedaco.segue}
      arrastavel={arrastavel}
      arrastando={arrastando || isDragging}
      // O NATIVO `click` SAI DEPOIS DO `pointerup`, então soltar a faixa
      // abriria a demanda por cima do calendário que a pessoa acabou de
      // reorganizar. A guarda é a do board, palavra por palavra.
      onClick={(evento) => {
        if (isDragging) {
          evento.preventDefault();
          return;
        }
        abrir(pedaco.item);
      }}
      {...aria}
      {...listeners}
    />
  );
}

function ChipDoItem({
  item,
  prazos,
  continua = false,
  segue = false,
  arrastavel = false,
  arrastando = false,
  ref,
  ...resto
}: ComponentPropsWithoutRef<"button"> & {
  item: ItemDeCalendario;
  prazos: { hoje: string; fimDaSemana: string };
  /** A faixa começou numa semana anterior: a ponta da esquerda fica reta. */
  continua?: boolean;
  /** Ela segue na semana seguinte: a ponta da direita fica reta. */
  segue?: boolean;
  arrastavel?: boolean;
  arrastando?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  const situacao = situacaoDoPrazo(
    item.prazo,
    item.concluida,
    prazos.hoje,
    prazos.fimDaSemana,
  );
  // A PRODUZIR É CINZA (pedido do usuário): a etapa que não começou não fica
  // azul de "em produção" só porque a demanda dela anda. Vencida ou de hoje
  // continua com a cor do prazo.
  const tinta =
    item.naoIniciada && (situacao === "semana" || situacao === "futura")
      ? TINTA_DA_SITUACAO["sem-prazo"]
      : TINTA_DA_SITUACAO[situacao];
  const rotulo = ROTULO_DO_ITEM_DE_CALENDARIO[item.tipo];
  // A LINHAGEM É UMA LINHA PARA CADA, e não um `Cliente ·
  // Demanda` só: decisão do usuário, a proposta C. Juntas
  // numa linha de 158px, a primeira que trunca é a demanda
  // — e é ela que diz de que trabalho a etapa é.
  const descricao = [
    item.cliente,
    item.demanda,
    rotulo ? `${rotulo}: ${item.titulo}` : item.titulo,
    // O PERÍODO ENTRA AQUI e não numa linha do chip: a faixa já o DESENHA —
    // ela vai do início ao prazo —, e quem usa leitor de tela não tem a
    // largura. Com uma data só ele não aparece: repetir o dia que o chip já
    // está ocupando seria a mesma informação duas vezes.
    item.inicio && item.inicio !== item.prazo
      ? `de ${format(dataDaChave(item.inicio), "dd/MM")} a ${format(dataDaChave(item.prazo), "dd/MM")}`
      : null,
    item.responsavel ? `com ${item.responsavel.nome}` : null,
    `prioridade ${ROTULOS_DE_PRIORIDADE[item.prioridade].toLowerCase()}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <button
        ref={ref}
        type="button"
        title={descricao}
        aria-label={descricao}
        className={cn(
          "relative w-full overflow-hidden border border-transparent py-1 text-left text-xs transition-opacity hover:opacity-85",
          // AS PONTAS SÃO UM PAR `rounded-l`/`rounded-r`, e nunca um
          // `rounded` com um `rounded-l-none` atrás: o tailwind-merge
          // descarta a classe ANTERIOR em conflito, então o atalho perderia
          // também os cantos da direita.
          continua ? "rounded-l-none" : "rounded-l",
          segue ? "rounded-r-none" : "rounded-r",
          // A barra da esquerda só existe onde a faixa COMEÇA, e o respiro
          // acompanha: no pedaço que continua, ela seria um segundo começo no
          // meio da mesma etapa.
          continua ? "pr-1.5 pl-1.5" : "pr-1.5 pl-2.5",
          arrastavel && "cursor-grab active:cursor-grabbing",
          // O ORIGINAL FICA NO LUGAR, apagado, e quem segue o ponteiro é a
          // cópia do `DragOverlay` — a decisão do board de demandas.
          arrastando && "opacity-60",
          // A COR É O CHIP. Era um cartão branco com um fio
          // de quatro pixels, e quatro fios numa célula não
          // se leem à distância de que a grade do mês é
          // olhada.
          tinta.chip,
          // Pontilhado para o que não é etapa de demanda:
          // a campanha vive em outro módulo, e o traço diz
          // isso sem ocupar espaço.
          rotulo && "border-border border-dotted",
        )}
        {...resto}
      >
        {/* A barra é a cor cheia, e ela fica: sobre o chip
          tingido ela é a borda de leitura que separa uma
          linha da de baixo quando as duas são do mesmo
          tom. */}
        {continua ? null : (
          <span
            aria-hidden
            className={cn("absolute inset-y-0 left-0 w-1", tinta.barra)}
          />
        )}

        {item.cliente ? (
          <span className="text-text-secondary block truncate text-[10px] font-medium">
            {item.cliente}
          </span>
        ) : null}

        {item.demanda ? (
          <span className="text-text-muted block truncate text-[10px] leading-tight">
            {item.demanda}
          </span>
        ) : null}

        <span className="mt-0.5 flex items-center gap-1">
          {rotulo ? (
            <span
              className={cn(
                "shrink-0 text-[10px] font-medium uppercase",
                tinta.rotulo,
              )}
            >
              {rotulo}
            </span>
          ) : null}
          <span
            className={cn(
              "text-text-primary min-w-0 flex-1 truncate text-[13px] leading-tight font-semibold",
              item.concluida && "line-through",
            )}
          >
            {item.titulo}
          </span>
          {/* Sem tooltip: o chip é um botão, e um gatilho
            interativo dentro dele é nested-interactive. */}
          {item.responsavel ? (
            <UserAvatar
              name={item.responsavel.nome}
              src={item.responsavel.avatar_url}
              size="xs"
              tooltip={false}
              className="ring-background shrink-0 ring-1"
            />
          ) : null}
        </span>
      </button>
  );
}
