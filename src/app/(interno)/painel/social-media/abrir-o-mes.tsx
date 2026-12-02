"use client";

import { OpcaoDePessoa } from "@/components/shared/opcao-de-pessoa";
import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, FolderPlus, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AvisoDeFeriado } from "@/components/shared/aviso-de-feriado";
import { FaixaDeDisponibilidade } from "@/components/shared/faixa-de-disponibilidade";
import { PageHeader } from "@/components/shared/page-header";
import { SecaoDoFormulario } from "@/components/shared/secao-do-formulario";
import { SeletorDeRedes } from "@/components/shared/seletor-de-redes";
import { chamarAcao } from "@/lib/acoes/cliente";
import { ROTULOS_DE_FUNCAO } from "@/lib/dominio/equipe";
import {
  ROTULO_DA_PLATAFORMA,
  nomeDaPastaDoMes,
  rotuloDoDiaDaEtapa,
} from "@/lib/dominio/posts";
import {
  funcoesDoFluxo,
  periodosSugeridosDoFluxo,
  type PeriodoSugerido as Periodo,
  type FluxoDeSocial,
} from "@/lib/dominio/social-flows";

import { abrirMesDeSocial, criarPastaDoMesDeSocial } from "./acoes";
import { buscarDisponibilidade } from "../gestao-tasks/acoes-de-itens";

import type { PlataformaSocial } from "@/lib/supabase/database.types";

const SEM_VALOR = "__sem__";

type Linha = {
  id: number;
  redes: PlataformaSocial[];
  quantidade: string;
};

function diasSugeridos(mes: string, etapas: { nome: string }[]) {
  return Object.fromEntries(
    Object.entries(periodosSugeridosDoFluxo(mes, etapas)).map(([nome, periodo]) => [
      nome,
      { inicio: periodo.inicio, fim: "" },
    ]),
  ) as Record<string, Periodo>;
}

const TETO = 60;

export function AbrirOMes({
  clientes,
  equipe,
  fluxos,
  feriados,
  feriadosPorConta,
  driveLigado = false,
  vertentesPorConta = {},
}: {
  /** As vertentes ativas de cada conta (0200): com vertente, um social por vertente. */
  vertentesPorConta?: Record<string, { id: string; nome: string }[]>;
  clientes: { id: string; nome_empresa: string }[];
  equipe: { id: string; nome: string; avatar_url?: string | null }[];
  fluxos: FluxoDeSocial[];
  feriados: Record<string, string>;
  feriadosPorConta?: Record<string, { data: string; nome: string }[]>;
  driveLigado?: boolean;
}) {
  const router = useRouter();
  const [enviando, enviar] = useTransition();

  const [cliente, setCliente] = useState("");
  const [vertente, setVertente] = useState("");
  const vertentesDaConta = vertentesPorConta[cliente] ?? [];
  const [mes, setMes] = useState(() => {
    // O MÊS QUE VEM, e não este: quem abre o mês de social está planejando, e
    // no dia 20 de outubro o mês que se abre é novembro. Abrir em outubro
    // criaria doze posts com vinte dias de atraso no nascimento.
    const d = new Date();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + 1);
    return d.toISOString().slice(0, 7);
  });
  const [linhas, setLinhas] = useState<Linha[]>(() => [
    { id: 1, redes: ["instagram"], quantidade: "" },
  ]);
  const proximoId = useRef(2);
  const [pasta, setPasta] = useState("");
  const [criandoPasta, criarPasta] = useTransition();
  const [responsaveis, setResponsaveis] = useState<Record<string, string>>({});
  const [faixasEscondidas, setFaixasEscondidas] = useState<Set<string>>(
    () => new Set(),
  );

  const feriadosDoCliente = useMemo(() => {
    if (!cliente) return undefined;
    const lista = feriadosPorConta?.[cliente];
    if (!lista || lista.length === 0) return undefined;
    return Object.fromEntries(lista.map((f) => [f.data, f.nome]));
  }, [cliente, feriadosPorConta]);

  // O TOTAL CONTA POSTS, e nunca posts vezes redes — é a conta inteira desta
  // mudança, e a mesma que `abrir_mes_de_social()` faz do outro lado. Se as
  // duas discordarem, o diálogo promete um número e o banco abre outro.
  const total = useMemo(
    () =>
      linhas.reduce((soma, l) => {
        const n = Number.parseInt(l.quantidade, 10);
        return soma + (Number.isFinite(n) && n > 0 ? n : 0);
      }, 0),
    [linhas],
  );

  // UMA LINHA COM NÚMERO E SEM REDE é recusada pelo banco, e a tela desliga o
  // botão antes em vez de deixar a recusa chegar depois de tudo preenchido.
  const linhaSemRede = linhas.some(
    (l) => Number.parseInt(l.quantidade, 10) > 0 && l.redes.length === 0,
  );

  const [fluxoId, setFluxoId] = useState("");

  const etapasDoFluxo = useMemo(() => {
    const escolhido = fluxos.find((f) => f.id === fluxoId);
    return (escolhido ?? fluxos[0])?.etapas ?? [];
  }, [fluxos, fluxoId]);

  const porFuncao = useMemo(() => {
    const mapa: Record<string, { etapas: string; quantas: number }> = {};
    for (const { funcao, etapas } of funcoesDoFluxo(etapasDoFluxo)) {
      mapa[funcao] = {
        etapas,
        quantas: etapasDoFluxo.filter((e) => e.funcao === funcao).length,
      };
    }
    return mapa;
  }, [etapasDoFluxo]);

  const [prazos, setPrazos] = useState<Record<string, Periodo>>(() =>
    diasSugeridos(mes, fluxos[0]?.etapas ?? []),
  );

  function trocarMes(novo: string) {
    const antes = diasSugeridos(mes, etapasDoFluxo);
    const depois = diasSugeridos(novo, etapasDoFluxo);
    setPrazos((atual) =>
      Object.fromEntries(
        etapasDoFluxo.map((e) => {
          const meu = atual[e.nome] ?? { inicio: "", fim: "" };
          return [
            e.nome,
            {
              inicio:
                meu.inicio === antes[e.nome]?.inicio ? depois[e.nome]?.inicio : meu.inicio,
              fim: meu.fim,
            },
          ];
        }),
      ),
    );
    setMes(novo);
  }

  function trocarFluxo(novo: string) {
    const escolhido = fluxos.find((f) => f.id === novo);
    setFluxoId(novo);
    setPrazos(diasSugeridos(mes, (escolhido ?? fluxos[0])?.etapas ?? []));
  }

  const excede = total > TETO;
  const periodoInvertido = etapasDoFluxo.some((e) => {
    const p = prazos[e.nome];
    return !!p && p.inicio !== "" && p.fim !== "" && p.inicio > p.fim;
  });

  const podeAbrir =
    !!cliente &&
    // CONTA COM VERTENTE PEDE A VERTENTE (0200): sem ela o mês nasceria sem
    // dono entre os socials da conta.
    (vertentesDaConta.length === 0 || !!vertente) &&
    total > 0 &&
    !excede &&
    !linhaSemRede &&
    !periodoInvertido &&
    pasta.trim().length > 0;

  function criarNoDrive() {
    criarPasta(async () => {
      const r = await chamarAcao(() => criarPastaDoMesDeSocial(cliente, mes));
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setPasta(r.dados ?? "");
      toast.success(r.mensagem);
    });
  }

  function enviarFormulario() {
    // A LINHA ZERADA NÃO VIAJA: ela é só uma linha que ninguém preencheu, e
    // mandá-la faria o banco recusar falando de rede quando o que falta é
    // número.
    const combinacoes = linhas
      .map((l) => ({ redes: l.redes, quantidade: Number.parseInt(l.quantidade, 10) }))
      .filter((l) => Number.isFinite(l.quantidade) && l.quantidade > 0);

    enviar(async () => {
      const r = await chamarAcao(() =>
        abrirMesDeSocial({
          client_id: cliente,
          mes,
          vertente_id: vertente || null,
          // NULO E NÃO "" QUANDO NINGUÉM ESCOLHEU: a função lê nulo como "o
          // padrão da conta, senão o da casa", e o uuid vazio seria um valor
          // inválido num campo que a validação recusaria.
          flow_id: fluxoId || null,
          quantidades: combinacoes,
          responsaveis: Object.fromEntries(
            Object.entries(responsaveis).map(([f, v]) => [f, v === SEM_VALOR ? null : v]),
          ),
          link_entrega: pasta.trim(),
          prazos: Object.fromEntries(
            Object.entries(prazos)
              .map(([etapa, v]) => {
                const inicio = v.inicio.trim();
                const fim = v.fim.trim();
                return [etapa, { inicio, fim: fim || inicio }] as const;
              })
              .filter(([, v]) => v.inicio.length > 0 || v.fim.length > 0),
          ),
        }),
      );

      if (!r.ok) {
        toast.error(r.error);
        return;
      }

      toast.success(r.mensagem);
      router.push(
        `/painel/social-media?cliente=${cliente}&mes=${mes}${vertente ? `&vertente=${vertente}` : ""}`,
      );
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Abrir o mês de social"
        subtitulo="Os posts nascem sem data e sem tema definitivo. Quem produz escolhe o dia e escreve o resto."
      />

      <SecaoDoFormulario numero={1} titulo="A conta e o mês">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="mes-cliente">Cliente</Label>
            <Select
              value={cliente}
              onValueChange={(v) => {
                setCliente(v);
                setVertente("");
              }}
            >
              {/* `w-full`: o SelectTrigger nasce `w-fit` e num grid vira um
                  botão só com a setinha. */}
              <SelectTrigger aria-label="Cliente" id="mes-cliente" className="w-full">
                <SelectValue placeholder="Escolha a empresa" />
              </SelectTrigger>
              <SelectContent>
                {clientes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome_empresa}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {vertentesDaConta.length > 0 ? (
            <div className="space-y-1.5">
              <Label htmlFor="mes-vertente">Vertente</Label>
              <Select value={vertente} onValueChange={setVertente}>
                <SelectTrigger aria-label="Vertente" id="mes-vertente" className="w-full">
                  <SelectValue placeholder="Escolha a vertente" />
                </SelectTrigger>
                <SelectContent>
                  {vertentesDaConta.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-text-muted text-xs">
                Cada vertente tem o seu social no mês.
              </p>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="mes-mes">Mês</Label>
            <Input
              id="mes-mes"
              type="month"
              value={mes}
              onChange={(e) => trocarMes(e.target.value)}
            />
          </div>
        </div>
      </SecaoDoFormulario>

      <SecaoDoFormulario numero={2} titulo="A pasta de entrega do mês">
        <div className="space-y-1.5">
          <Label htmlFor="mes-pasta">Endereço da pasta</Label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id="mes-pasta"
              type="url"
              inputMode="url"
              className="min-w-48 flex-1"
              placeholder="https://drive.google.com/..."
              value={pasta}
              onChange={(e) => setPasta(e.target.value)}
            />
            {driveLigado && pasta.trim().length === 0 ? (
              <Button
                type="button"
                variant="outline"
                onClick={criarNoDrive}
                disabled={!cliente || criandoPasta}
              >
                {criandoPasta ? (
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                ) : (
                  <FolderPlus aria-hidden className="size-4" />
                )}
                Criar no Drive
              </Button>
            ) : null}
          </div>
          <p className="text-text-secondary text-xs">
            O mês inteiro é uma demanda só — “{nomeDaPastaDoMes(mes)}” —, com um
            post em cada etapa. Toda demanda precisa da pasta onde o material
            final vai ficar.
          </p>
        </div>
      </SecaoDoFormulario>

      <SecaoDoFormulario
        numero={3}
        titulo="Quantos posts, e em que redes"
        acao={
          <span className={cnTotal(excede)} aria-live="polite">
            {total === 0 ? "nenhum ainda" : total === 1 ? "1 post" : `${total} posts`}
          </span>
        }
      >
        <ul className="space-y-3">
          {linhas.map((linha, i) => (
            <li
              key={linha.id}
              className="bg-card border-border space-y-2 rounded-lg border p-3"
            >
              <div className="flex items-center gap-2">
                <Label htmlFor={`qtd-${linha.id}`} className="text-xs">
                  Quantos
                </Label>
                <Input
                  id={`qtd-${linha.id}`}
                  type="number"
                  min={0}
                  max={TETO}
                  inputMode="numeric"
                  placeholder="0"
                  className="w-20"
                  value={linha.quantidade}
                  onChange={(e) =>
                    setLinhas((atual) =>
                      atual.map((l) =>
                        l.id === linha.id ? { ...l, quantidade: e.target.value } : l,
                      ),
                    )
                  }
                />
                <span className="text-text-muted text-xs">em</span>

                {/* A LINHA SÓ SE APAGA QUANDO HÁ MAIS DE UMA: com uma só,
                    o botão esvaziaria a seção e deixaria a pessoa olhando
                    para um "adicionar" acima de nada. */}
                {linhas.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remover a linha ${i + 1}`}
                    className="ml-auto"
                    onClick={() =>
                      setLinhas((atual) => atual.filter((l) => l.id !== linha.id))
                    }
                  >
                    <X aria-hidden className="size-4" />
                  </Button>
                ) : null}
              </div>

              <SeletorDeRedes
                valor={linha.redes}
                rotulo={`Redes da linha ${i + 1}`}
                aoMudar={(redes) =>
                  setLinhas((atual) =>
                    atual.map((l) => (l.id === linha.id ? { ...l, redes } : l)),
                  )
                }
              />

              {/* A FRASE DIZ A CONTA, porque ela é o ponto inteiro: quem
                  marca duas redes precisa ler, antes de salvar, que são
                  quatro peças e não oito. */}
              <p className="text-text-muted text-xs">
                {linha.redes.length === 0
                  ? "Escolha ao menos uma rede."
                  : linha.redes.length === 1
                    ? `${ROTULO_DA_PLATAFORMA[linha.redes[0]]}.`
                    : `A mesma peça sai em ${linha.redes
                        .map((r) => ROTULO_DA_PLATAFORMA[r])
                        .join(" e ")} — uma arte, uma aprovação do cliente.`}
              </p>
            </li>
          ))}
        </ul>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setLinhas((atual) => [
              ...atual,
              { id: proximoId.current++, redes: [], quantidade: "" },
            ])
          }
        >
          <Plus aria-hidden className="size-4" />
          Outra combinação
        </Button>

        {/* O TETO AVISA ANTES DE O BANCO RECUSAR, e diz o que fazer no
            lugar — é a mesma frase do `hint` do Postgres. Descobrir o
            limite pela recusa depois de preencher sete campos é descobrir
            tarde. */}
        {linhaSemRede ? (
          <p className="text-danger text-xs">
            Há uma linha com quantidade e sem rede nenhuma. Escolha a rede ou
            zere o número.
          </p>
        ) : null}

        {excede ? (
          <p className="text-danger text-xs">
            São {total} posts de uma vez, e o limite é {TETO}. Se o número está
            certo, abra em duas vezes — assim um zero a mais não vira sessenta
            posts para apagar.
          </p>
        ) : null}
      </SecaoDoFormulario>

      <SecaoDoFormulario numero={4} titulo="O fluxo deste mês">
        <Select
          value={fluxoId || SEM_VALOR}
          onValueChange={(v) => trocarFluxo(v === SEM_VALOR ? "" : v)}
        >
          <SelectTrigger aria-label="Fluxo de social deste mês" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SEM_VALOR}>O padrão desta conta</SelectItem>
            {fluxos.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-text-secondary text-xs">
          {etapasDoFluxo.length > 0 ? (
            <>
              {etapasDoFluxo.map((e, i) => (
                <span key={e.nome}>
                  {i > 0 ? " → " : ""}
                  <span
                    className={e.aprovacao_cliente ? "text-warning font-medium" : undefined}
                  >
                    {e.nome}
                  </span>
                </span>
              ))}
              {etapasDoFluxo.some((e) => e.aprovacao_cliente)
                ? " — em âmbar, o que espera o aval do cliente antes de seguir."
                : null}
            </>
          ) : (
            "Nenhum fluxo montado ainda. Monte um na aba Fluxos antes de abrir o mês."
          )}
        </p>
        {!fluxoId ? (
          <p className="text-text-muted text-xs">
            Sem escolher, vale o fluxo combinado na ficha desta conta — e, se
            ela não tem nenhum, o padrão da casa.
          </p>
        ) : null}
      </SecaoDoFormulario>

      <SecaoDoFormulario numero={5} titulo="Quem faz cada etapa, e quando">
        {etapasDoFluxo.length === 0 ? (
          <p className="text-text-secondary text-sm">
            Escolha um fluxo acima para a corrente aparecer aqui.
          </p>
        ) : null}

        <ul className="space-y-3">
          {etapasDoFluxo.map((etapa) => {
            const periodo = prazos[etapa.nome] ?? { inicio: "", fim: "" };
            const invertido =
              periodo.inicio !== "" && periodo.fim !== "" && periodo.inicio > periodo.fim;
            // QUEM VAI FAZER ESTA ETAPA. A escolha é por FUNÇÃO (é o que
            // `p_responsaveis` recebe desde a 0046), então duas etapas da
            // mesma função mostram a mesma pessoa — e a linha embaixo do
            // seletor diz isso quando é o caso.
            const quem = responsaveis[etapa.funcao] ?? SEM_VALOR;
            const pessoa =
              quem !== SEM_VALOR ? equipe.find((p) => p.id === quem) : undefined;
            const funcao = porFuncao[etapa.funcao];
            const faixaVisivel = !faixasEscondidas.has(etapa.nome);
            return (
              <li
                key={etapa.nome}
                className="border-border bg-surface-card space-y-3 rounded-lg border p-3"
              >
                <h4 className="text-text-primary text-sm font-semibold">{etapa.nome}</h4>

                <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
                  <div className="space-y-1.5">
                    <Label htmlFor={`resp-${etapa.nome}`}>
                      Quem faz ({ROTULOS_DE_FUNCAO[etapa.funcao]})
                    </Label>
                    <Select
                      value={quem}
                      onValueChange={(v) =>
                        setResponsaveis((atual) => ({ ...atual, [etapa.funcao]: v }))
                      }
                    >
                      <SelectTrigger
                        aria-label={`Quem faz ${etapa.nome}`}
                        id={`resp-${etapa.nome}`}
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SEM_VALOR}>Decidir depois</SelectItem>
                        {equipe.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            <OpcaoDePessoa pessoa={p} />
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {/* A FRASE DA FUNÇÃO COMPARTILHADA. Sem ela, quem escolhe a
                        pessoa na Pauta vê o Programar trocar sozinho e conclui
                        que a tela tem um defeito. */}
                    {funcao && funcao.quantas > 1 ? (
                      <p className="text-text-muted text-xs">
                        A mesma pessoa faz {funcao.etapas} — é a pessoa de{" "}
                        {ROTULOS_DE_FUNCAO[etapa.funcao]} do mês.
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor={`inicio-${etapa.nome}`}>Dia</Label>
                    <Input
                      id={`inicio-${etapa.nome}`}
                      type="date"
                      className="w-full"
                      value={periodo.inicio}
                      onChange={(e) =>
                        setPrazos((atual) => ({
                          ...atual,
                          [etapa.nome]: { ...periodo, inicio: e.target.value },
                        }))
                      }
                    />
                    <p className="text-text-secondary text-xs">
                      {rotuloDoDiaDaEtapa(periodo.inicio)}
                    </p>
                    <AvisoDeFeriado
                      data={periodo.inicio}
                      feriados={feriados}
                      feriadosDoCliente={feriadosDoCliente}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor={`fim-${etapa.nome}`}>Entrega (opcional)</Label>
                    <Input
                      id={`fim-${etapa.nome}`}
                      type="date"
                      aria-invalid={invertido}
                      className="w-full"
                      value={periodo.fim}
                      onChange={(e) =>
                        setPrazos((atual) => ({
                          ...atual,
                          [etapa.nome]: { ...periodo, fim: e.target.value },
                        }))
                      }
                    />
                    <p className="text-text-secondary text-xs">
                      {invertido ? (
                        <span className="text-danger">
                          A entrega é antes do dia da etapa.
                        </span>
                      ) : periodo.fim === "" ? (
                        "Em branco: a etapa dura um dia."
                      ) : (
                        rotuloDoDiaDaEtapa(periodo.fim)
                      )}
                    </p>
                    <AvisoDeFeriado
                      data={periodo.fim}
                      feriados={feriados}
                      feriadosDoCliente={feriadosDoCliente}
                    />
                  </div>
                </div>

                {pessoa ? (
                  <div className="space-y-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-expanded={faixaVisivel}
                      onClick={() =>
                        setFaixasEscondidas((atuais) => {
                          const proximas = new Set(atuais);
                          if (faixaVisivel) proximas.add(etapa.nome);
                          else proximas.delete(etapa.nome);
                          return proximas;
                        })
                      }
                    >
                      <CalendarDays aria-hidden className="size-4" />
                      {faixaVisivel
                        ? `Esconder os dias de ${primeiroNome(pessoa.nome)}`
                        : `Ver os dias de ${primeiroNome(pessoa.nome)}`}
                    </Button>

                    {faixaVisivel ? (
                      <FaixaDeDisponibilidade
                        userId={pessoa.id}
                        nome={pessoa.nome}
                        inicio={periodo.inicio || null}
                        fim={periodo.fim || null}
                        aoEscolher={(de, ate) =>
                          setPrazos((atual) => ({
                            ...atual,
                            [etapa.nome]: {
                              ...periodo,
                              inicio: de,
                              fim: ate ?? periodo.fim,
                            },
                          }))
                        }
                        buscar={buscarDisponibilidade}
                        rotuloDoClique="Clique num dia para o dia da etapa, e noutro se ela durar mais de um."
                      />
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </SecaoDoFormulario>

      {/* AS AÇÕES NO FIM DA PÁGINA, que é onde se procura o que encerra
          alguma coisa — a decisão do detalhe da demanda. E "Cancelar" é LINK
          e não botão: ele navega, e um botão que navega esconde o destino de
          quem passa o mouse. */}
      <div className="border-border flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        <Button variant="ghost" asChild>
          <Link href="/painel/social-media">Cancelar</Link>
        </Button>
        <Button onClick={enviarFormulario} disabled={!podeAbrir || enviando}>
          {enviando ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
          {total > 0 && !excede ? `Abrir ${total} posts` : "Abrir o mês"}
        </Button>
      </div>
    </div>
  );
}

// Ex.: "Ver os dias de Marina" — só o primeiro nome cabe no botão.
function primeiroNome(nome: string) {
  return nome.trim().split(/\s+/)[0] ?? nome;
}

function cnTotal(excede: boolean) {
  return excede
    ? "text-danger text-xs font-medium tabular-nums"
    : "text-text-secondary text-xs tabular-nums";
}
