"use client";

import { addMonths, endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Info } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";

import { DiaDeTrabalho } from "@/components/shared/dia-de-trabalho";
import { Button } from "@/components/ui/button";
import { chamarAcao } from "@/lib/acoes/cliente";
import type { Resultado } from "@/lib/acoes/resultado";
import { COR_DO_NIVEL, nivelDaCarga, ROTULOS_DE_NIVEL } from "@/lib/dominio/calendario";
import {
  avisoDoPeriodoEscolhido,
  resumoDoPeriodo,
  rotuloDoMotivo,
  type DiaDeDisponibilidade,
} from "@/lib/dominio/disponibilidade";
import { diasEntre, ordenar } from "@/lib/dominio/full-days";
import { formatarMinutosCurto } from "@/lib/dominio/tempo";
import { cn } from "@/lib/utils";

type Props = {
  /** Quem vai receber o trabalho. */
  userId: string;
  nome: string;
  /** A primeira ponta do período gravado hoje, em ISO. */
  inicio: string | null;
  /** A segunda ponta. Igual ao início quer dizer um período de um dia. */
  fim: string | null;
  /**
   * Devolve o período escolhido. `fim` é nulo no PRIMEIRO clique, e quem
   * grava decide o que isso significa — a razão está no cabeçalho.
   */
  aoEscolher: (inicio: string, fim: string | null) => void;
  buscar: (
    userId: string,
    inicio: string,
    fim: string,
  ) => Promise<Resultado<DiaDeDisponibilidade[]>>;
  rotuloDoClique?: string;
};

/** Onde o dia cai dentro do período escolhido. */
type NaSelecao = "fora" | "ponta" | "meio";

const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

export function FaixaDeDisponibilidade({
  userId,
  nome,
  inicio,
  fim,
  aoEscolher,
  buscar,
  rotuloDoClique = "Clique num dia para abrir o período e noutro para fechar.",
}: Props) {
  // O MÊS ABRE NO DO PERÍODO quando há um, e no corrente quando não há: quem
  // está mexendo numa etapa já datada quer ver aquele mês, não este. A
  // primeira ponta manda — abrir no fim de um período de três semanas
  // esconderia justamente o começo dele.
  const [ancora, setAncora] = useState(() =>
    startOfMonth(inicio ?? fim ? parseISO((inicio ?? fim) as string) : new Date()),
  );
  // A PONTA ABERTA: o primeiro clique de uma seleção que ainda espera a
  // segunda. Ela mora AQUI e não no pai porque é transitório do gesto — o
  // período gravado continua sendo propriedade, como no calendário rolável,
  // e é isso que a faz sobreviver a trocar de mês quantas vezes for.
  const [pendente, setPendente] = useState<string | null>(null);
  // O dia sob o cursor, para a prévia do intervalo entre os dois cliques. Sem
  // ela, o segundo clique é uma aposta: nada na tela diz o que ele vai pegar.
  const [sobrevoo, setSobrevoo] = useState<string | null>(null);
  const [dias, setDias] = useState<DiaDeDisponibilidade[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [carregado, setCarregado] = useState<string | null>(null);

  // `useTransition` CONTINUA, e só pelo embrulho das escritas: o
  // `react-hooks/set-state-in-effect` do projeto reprova `setState` no corpo
  // de um efeito, e `startTransition` é o que o satisfaz. O que ele NÃO serve
  // é para dizer se a busca está em curso — a razão está logo abaixo.
  const [, iniciarBusca] = useTransition();

  // A JANELA É A UNIÃO DO MÊS COM A SELEÇÃO, e é ela que faz o período
  // atravessar meses sem mentir no resumo. `min`/`max` de texto bastam:
  // `yyyy-MM-dd` ordena igual como string e como data.
  const mesInicio = format(ancora, "yyyy-MM-dd");
  const mesFim = format(endOfMonth(ancora), "yyyy-MM-dd");
  const pontas = [inicio, fim, pendente].filter(Boolean) as string[];
  const janelaInicio = [mesInicio, ...pontas].reduce((a, b) => (a <= b ? a : b));
  const janelaFim = [mesFim, ...pontas].reduce((a, b) => (a >= b ? a : b));

  const chave = `${userId}|${janelaInicio}|${janelaFim}|${tentativa}`;
  const buscando = carregado !== chave;

  useEffect(() => {
    let cancelado = false;
    void (async () => {
      const r = await chamarAcao(() => buscar(userId, janelaInicio, janelaFim));
      if (cancelado) return;
      iniciarBusca(() => {
        if (r.ok) {
          setDias(r.dados ?? []);
          setErro(null);
        } else {
          setDias(null);
          setErro(r.error ?? "Não foi possível ler os dias.");
        }
        setCarregado(chave);
      });
    })();
    return () => {
      cancelado = true;
    };
  }, [userId, janelaInicio, janelaFim, buscar, chave]);

  const porData = useMemo(() => {
    const mapa = new Map<string, DiaDeDisponibilidade>();
    for (const d of dias ?? []) mapa.set(d.data, d);
    return mapa;
  }, [dias]);

  const celulas = useMemo(() => montarGrade(ancora), [ancora]);

  const faixa = useMemo<[string, string] | null>(() => {
    if (pendente) return ordenar(pendente, sobrevoo ?? pendente);
    if (inicio && fim) return ordenar(inicio, fim);
    if (inicio) return [inicio, inicio];
    if (fim) return [fim, fim];
    return null;
  }, [pendente, sobrevoo, inicio, fim]);

  const diasDaFaixa = useMemo(
    () => (faixa ? diasEntre(faixa[0], faixa[1]) : []),
    [faixa],
  );

  // OS DIAS DO PERÍODO QUE JÁ VOLTARAM DO BANCO. Enquanto a busca da janela
  // nova não chega, o resumo conta o que tem — e é por isso que ele some
  // durante o carregamento em vez de mostrar um número pela metade.
  const diasEscolhidos = useMemo(
    () => diasDaFaixa.map((d) => porData.get(d)).filter(Boolean) as DiaDeDisponibilidade[],
    [diasDaFaixa, porData],
  );

  const aviso =
    diasEscolhidos.length === diasDaFaixa.length
      ? avisoDoPeriodoEscolhido(
          diasEscolhidos,
          nome.split(" ")[0],
          diasEscolhidos[0]
            ? format(parseISO(diasEscolhidos[0].data), "d 'de' MMMM", { locale: ptBR })
            : "",
        )
      : null;

  function aoClicar(dia: string) {
    if (pendente) {
      const [de, ate] = ordenar(pendente, dia);
      setPendente(null);
      setSobrevoo(null);
      aoEscolher(de, ate);
      return;
    }
    setPendente(dia);
    aoEscolher(dia, null);
  }

  return (
    <div className="bg-surface-card space-y-3 rounded-xl border p-3">
      <div className="flex items-center gap-2">
        <p className="grow text-sm font-semibold">Os dias de {nome.split(" ")[0]}</p>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-7"
          aria-label="Mês anterior"
          onClick={() => setAncora((m) => addMonths(m, -1))}
        >
          <ChevronLeft className="size-3.5" />
        </Button>
        <span className="min-w-[96px] text-center text-xs font-medium">
          {format(ancora, "MMMM 'de' yyyy", { locale: ptBR })}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-7"
          aria-label="Mês seguinte"
          onClick={() => setAncora((m) => addMonths(m, 1))}
        >
          <ChevronRight className="size-3.5" />
        </Button>
      </div>

      {erro ? (
        <div className="bg-danger-soft text-danger space-y-1 rounded-lg px-3 py-2 text-xs">
          <p>{erro}</p>
          <button
            type="button"
            onClick={() => setTentativa((n) => n + 1)}
            disabled={buscando}
            className="font-semibold underline disabled:opacity-60"
          >
            {buscando ? "Tentando…" : "Tentar de novo"}
          </button>
        </div>
      ) : null}

      <div>
        <div className="grid grid-cols-7">
          {SEMANA.map((d, i) => (
            <div
              key={`${d}-${i}`}
              aria-hidden
              className="text-muted-foreground pb-1 text-center text-[9px] font-bold tracking-wider uppercase"
            >
              {d}
            </div>
          ))}
        </div>
        <div
          className={cn("grid grid-cols-7", buscando && "opacity-60")}
          onMouseLeave={() => setSobrevoo(null)}
        >
          {celulas.map((celula) => {
            const dia = porData.get(celula.iso);
            const na: NaSelecao = !faixa
              ? "fora"
              : celula.iso === faixa[0] || celula.iso === faixa[1]
                ? "ponta"
                : celula.iso > faixa[0] && celula.iso < faixa[1]
                  ? "meio"
                  : "fora";
            return (
              <Celula
                key={celula.iso}
                iso={celula.iso}
                numero={celula.numero}
                doMes={celula.doMes}
                dia={dia}
                na={na}
                aberta={pendente !== null}
                aoClicar={aoClicar}
                aoSobrevoar={setSobrevoo}
              />
            );
          })}
        </div>
      </div>

      {/* A LEGENDA É A DO PRODUTO, e o "vazio" fica de fora: aqui ele é a
          maioria das células, e um item de legenda para a ausência de carga
          é um item que não informa nada. */}
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {(["folgado", "cheio", "estourado"] as const).map((nivel) => (
          <span key={nivel} className="text-muted-foreground flex items-center gap-1.5 text-[10px]">
            <span className={cn("h-1.5 w-4 rounded-full", COR_DO_NIVEL[nivel])} />
            {ROTULOS_DE_NIVEL[nivel]}
          </span>
        ))}
      </div>

      {diasEscolhidos.length === 1 ? (
        <DiaDeTrabalho dia={diasEscolhidos[0]} />
      ) : diasEscolhidos.length > 1 ? (
        <PeriodoEscolhido dias={diasEscolhidos} />
      ) : null}

      {/* A PONTA ABERTA DIZ QUE ESTÁ ABERTA. Sem esta linha, entre o primeiro
          e o segundo clique a tela fica idêntica à de um dia escolhido, e
          quem parou no meio não tem como saber que o próximo clique vai
          esticar o período em vez de trocá-lo. */}
      {pendente ? (
        <p className="text-accent-strong text-[11px] font-medium">
          Período aberto em{" "}
          {format(parseISO(pendente), "d 'de' MMMM", { locale: ptBR })}. Clique
          noutro dia para fechar.
        </p>
      ) : null}

      {aviso ? (
        <p className="bg-warning-soft text-warning flex items-start gap-2 rounded-lg px-3 py-2 text-xs">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {aviso}
        </p>
      ) : null}

      <p className="text-muted-foreground text-[11px]">
        {rotuloDoClique}
      </p>
    </div>
  );
}

function Celula({
  iso,
  numero,
  doMes,
  dia,
  na,
  aberta,
  aoClicar,
  aoSobrevoar,
}: {
  iso: string;
  numero: number;
  doMes: boolean;
  dia: DiaDeDisponibilidade | undefined;
  na: NaSelecao;
  /** Há uma ponta esperando a segunda: o rótulo acessível muda por isso. */
  aberta: boolean;
  aoClicar: (data: string) => void;
  aoSobrevoar: (data: string | null) => void;
}) {
  const motivo = rotuloDoMotivo(dia?.indisponivelMotivo ?? null);
  const semCapacidade = dia ? dia.capacidadeMinutos === 0 : false;
  const nivel = dia
    ? nivelDaCarga({ minutos: dia.cargaMinutos, etapas: dia.etapas }, dia.capacidadeMinutos)
    : "vazio";

  // O RÓTULO ACESSÍVEL CARREGA O QUE A CÉLULA NÃO CABE. Em 62px não entra nem
  // o motivo nem a ocupação, e quem usa leitor de tela não tem a cor.
  const partes = [format(parseISO(iso), "d 'de' MMMM", { locale: ptBR })];
  if (motivo) partes.push(motivo);
  else if (dia && dia.etapas > 0)
    partes.push(
      `${formatarMinutosCurto(dia.cargaMinutos)} de ${formatarMinutosCurto(dia.capacidadeMinutos)}`,
      ROTULOS_DE_NIVEL[nivel],
    );
  else partes.push(ROTULOS_DE_NIVEL.vazio);

  // O RÓTULO ACESSÍVEL DIZ O QUE O CLIQUE FAZ, e ele muda com a ponta aberta:
  // quem não vê a faixa azul não tem como saber se o próximo clique abre um
  // período novo ou fecha o que está aberto.
  partes.push(aberta ? "fecha o período aqui" : "abre o período aqui");

  return (
    <button
      type="button"
      aria-pressed={na !== "fora"}
      aria-label={partes.join(", ")}
      title={partes.join(" · ")}
      onClick={() => aoClicar(iso)}
      onMouseEnter={() => aoSobrevoar(iso)}
      onFocus={() => aoSobrevoar(iso)}
      className={cn(
        // A FAIXA É CONTÍNUA, e as pontas é que são arredondadas: um raio em
        // toda célula partiria o intervalo em sete pílulas. É o desenho do
        // calendário rolável do Day Off, que resolve a mesma seleção.
        "flex cursor-pointer flex-col items-center gap-1 border border-transparent px-0.5 py-1.5",
        na === "fora" && "rounded-lg hover:border-input",
        na === "meio" && "bg-accent",
        na === "ponta" && "bg-accent-strong rounded-lg text-white",
      )}
    >
      <span
        className={cn(
          "text-xs font-semibold tabular-nums",
          // A PONTA LEVA O TEXTO BRANCO DO PRÓPRIO FUNDO, e o recuo de tom
          // dos outros dois casos não vale sobre ela: `--text-muted` sobre
          // `--accent-strong` seria um par que ninguém mediu.
          na !== "ponta" && (!doMes || semCapacidade) && "text-muted-foreground",
        )}
      >
        {numero}
      </span>
      <span
        aria-hidden
        className={cn(
          "h-1.5 w-[70%] rounded-full",
          semCapacidade ? "bg-transparent" : COR_DO_NIVEL[nivel],
        )}
      />
    </button>
  );
}

function PeriodoEscolhido({ dias }: { dias: DiaDeDisponibilidade[] }) {
  const resumo = resumoDoPeriodo(dias);
  const primeiro = dias[0];
  const ultimo = dias[dias.length - 1];

  return (
    <div className="bg-accent space-y-1.5 rounded-lg px-3 py-2">
      <p className="text-accent-strong text-xs font-semibold">
        {format(parseISO(primeiro.data), "d 'de' MMM", { locale: ptBR })} a{" "}
        {format(parseISO(ultimo.data), "d 'de' MMM", { locale: ptBR })} ·{" "}
        {resumo.dias} dias
      </p>

      <dl className="space-y-0.5 text-[11px]">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">Dias de trabalho</dt>
          <dd className="font-semibold tabular-nums">{resumo.diasComCapacidade}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">Já ocupado</dt>
          <dd className="font-semibold tabular-nums">
            {formatarMinutosCurto(resumo.cargaMinutos)} de{" "}
            {formatarMinutosCurto(resumo.capacidadeMinutos)}
          </dd>
        </div>
        {/* OS DOIS DE BAIXO SOMEM NO ZERO, e é a decisão da matriz do Day Off:
            uma linha dizendo "0 dias acima da capacidade" em todo período
            tranquilo é a linha que ensina a não ler o bloco. A ausência é a
            resposta. */}
        {resumo.diasEstourados > 0 ? (
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">Acima da capacidade</dt>
            <dd className="text-warning font-semibold tabular-nums">
              {resumo.diasEstourados}{" "}
              {resumo.diasEstourados === 1 ? "dia" : "dias"}
            </dd>
          </div>
        ) : null}
        {resumo.diasIndisponiveis > 0 ? (
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">Fora</dt>
            <dd className="text-warning font-semibold tabular-nums">
              {resumo.diasIndisponiveis}{" "}
              {resumo.diasIndisponiveis === 1 ? "dia" : "dias"}
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

function montarGrade(ancora: Date): { iso: string; numero: number; doMes: boolean }[] {
  const primeiro = startOfMonth(ancora);
  const ultimo = endOfMonth(ancora);

  // `getDay()` devolve 0 no domingo; a grade começa na segunda, então o
  // domingo é o sexto recuo e não o nenhum.
  const recuo = (primeiro.getDay() + 6) % 7;
  const celulas: { iso: string; numero: number; doMes: boolean }[] = [];

  const comeco = new Date(primeiro);
  comeco.setDate(comeco.getDate() - recuo);

  const total = Math.ceil((recuo + ultimo.getDate()) / 7) * 7;
  for (let i = 0; i < total; i += 1) {
    const d = new Date(comeco);
    d.setDate(d.getDate() + i);
    celulas.push({
      iso: format(d, "yyyy-MM-dd"),
      numero: d.getDate(),
      doMes: d.getMonth() === primeiro.getMonth(),
    });
  }
  return celulas;
}
