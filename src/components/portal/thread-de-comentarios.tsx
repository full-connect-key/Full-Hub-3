"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CornerDownRight, Send } from "lucide-react";

import { toast } from "sonner";

import {
  apagarComentario,
  comentarNoConteudo,
  editarComentario,
  reagirAoComentario,
} from "@/app/(cliente)/portal/_actions/conteudo";
import { useCardSelecionado } from "@/components/portal/card-selecionado";
import { ImagemAssinada } from "@/components/shared/imagem-assinada";
import { UserAvatar } from "@/components/shared/user-avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { chamarAcao, chamarEMostrar } from "@/lib/acoes/cliente";
import type { Conteudo } from "@/lib/aprovacoes/conteudo";
import type { ComentarioDoConteudo } from "@/lib/dados/conteudo";
import { tempoRelativo } from "@/lib/dominio/recomendacoes";
import { cn } from "@/lib/utils";
import { ANCORAS, ancora } from "@/lib/tour/ancoras";

/**
 * A conversa sobre o material — a mesma, para post e para entregável.
 *
 * **Cada material tem a thread dele**, e no caso da campanha isso quer dizer
 * cada SUB-ITEM: comentar na lâmina não escreve no precificador. É o que faz a
 * conversa sobre uma peça ficar com ela.
 *
 * **Um nível de resposta, e o banco garante isso** — `comments_um_nivel`
 * reescreve resposta de resposta como resposta da raiz. Aqui a tela só não
 * oferece o botão na resposta; é a mesma divisão de sempre: a tela evita o
 * caso, o banco é quem o impede.
 *
 * **Comentário interno não chega aqui**, e não é esta tela que filtra:
 * `comments_select_cliente` exige `interno = false`. Para a equipe, que lê os
 * dois, o marcador aparece — é a única diferença entre as duas visões.
 *
 * **O "agora" desce do servidor.** `tempoRelativo` recebe o instante em vez de
 * ler o relógio, senão o servidor renderiza "há 2 horas" e o navegador, noutro
 * fuso, recalcula outra coisa na hidratação.
 *
 * ---------------------------------------------------------------------------
 * **E NUMA COMPOSIÇÃO A CONVERSA TEM DOIS ESCOPOS: a peça e o CARD** (0126).
 *
 * Decisão do usuário: *"Comentários individuais por card do carrossel (…)
 * histórico individual, autor/data, respostas, indicadores, versões; não
 * misturar cards."* Um carrossel de cinco slides tinha UMA conversa, e o
 * pedido mais comum da casa — *"trocar o texto do terceiro"* — obrigava quem
 * produz a descobrir qual era o terceiro.
 *
 * **O ESCOPO É UM SELETOR COM AS DUAS CONTAGENS À VISTA**, e não uma lista só
 * com um selo por linha. *"Não misturar cards"* descarta a lista única; e
 * esconder a conversa da peça enquanto um card está em foco esconderia a
 * outra metade — então o que recolhe continua dizendo quantos tem dentro, que
 * é a regra da faixa de áreas de Minhas Tasks.
 *
 * **O CARD EM FOCO É O DO VISUALIZADOR, e não um segundo seletor.** Ele vem de
 * `useCardSelecionado()`: o cliente está olhando o terceiro quadro, e a
 * conversa que ele precisa ler é a do terceiro. Dois seletores diriam duas
 * coisas sobre qual card está em foco, e a que divergiria é esta — a que
 * decide onde o texto vai ser gravado.
 *
 * **E A VERSÃO SÓ APARECE QUANDO NÃO É A DE AGORA.** Ela é o que impede o
 * índice de mentir — remover um slide do meio faz os quadros andarem (0048) —,
 * e escrevê-la em toda linha de uma conversa que é toda da versão corrente é a
 * mesma informação repetida: pinta-se a exceção.
 *
 * **Sem composição não há seletor**, e a ausência é a mesma regra: com uma
 * arte só não há card a distinguir, e o controle seria dois botões em que um
 * dos escopos está sempre vazio.
 */
const REACOES = ["👍", "❤️", "👏", "✅", "👀"];

export function ThreadDeComentarios({
  conteudo,
  comentarios,
  agora,
  nomeDaEmpresa,
  somenteLeitura = false,
  composicao,
  artes,
}: {
  /** O material a que a conversa pertence — post ou entregável. */
  conteudo: Conteudo;
  comentarios: ComentarioDoConteudo[];
  agora: string;
  nomeDaEmpresa: string;
  somenteLeitura?: boolean;
  /**
   * A composição desta peça, quando ela é um carrossel: quantos quadros e qual
   * é a versão de agora. Ausente = uma arte só, e aí não há card (0126).
   */
  composicao?: { quadros: number; versaoAtual: number };
  /**
   * As imagens da versão atual, já assinadas, na ordem dos quadros. Com elas,
   * o selo "ponto marcado na arte" abre a imagem com os pontos — é como a
   * EQUIPE vê onde o cliente apontou, nas telas que não têm o visualizador.
   */
  artes?: (string | null)[];
}) {
  const [vendoPontos, setVendoPontos] = useState<number | null>(null);
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [respondendo, setRespondendo] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();

  const foco = useCardSelecionado();
  const [escopo, setEscopo] = useState<"peca" | "card">("peca");

  // O SELETOR SÓ EXISTE COM COMPOSIÇÃO E COM FOCO. Sem um dos dois não há card
  // a distinguir, e o controle ofereceria um escopo sempre vazio.
  const porCard = Boolean(composicao && composicao.quadros > 1 && foco);
  const cardEmFoco = porCard ? (foco?.card ?? 0) : null;
  const escopoAtual = porCard ? escopo : "peca";

  const daPeca = comentarios.filter((c) => c.cardIndice === null);
  const doCard =
    cardEmFoco === null
      ? []
      : comentarios.filter((c) => c.cardIndice === cardEmFoco);

  const visiveis = escopoAtual === "card" ? doCard : daPeca;

  // OS PONTOS NA ARTE (0164), numerados na ordem em que foram feitos. A
  // conversa é quem sabe quais existem; ela entrega a lista à arte.
  const comPonto = comentarios.filter((c) => c.marca);
  const numeroDoPonto = new Map(comPonto.map((c, i) => [c.id, i + 1]));
  const assinaturaDosPontos = comPonto
    .map((c) => `${c.id}:${c.marca!.x}:${c.marca!.y}:${c.marca!.card}`)
    .join("|");
  const definirPinos = foco?.definirPinos;
  useEffect(() => {
    definirPinos?.(comPonto.map((c, i) => ({ ...c.marca!, numero: i + 1 })));
    // A assinatura resume a lista: o array novo a cada render não serve de
    // dependência.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assinaturaDosPontos, definirPinos]);

  function verPonto(card: number, tempo?: number | null) {
    // A MARCA DE UM VÍDEO LEVA AO QUADRO (0176); a de uma arte, à imagem.
    if (tempo !== null && tempo !== undefined) {
      foco?.pedirTempo(tempo);
      return;
    }
    foco?.escolher(card);
    if (artes?.[card]) setVendoPontos(card);
  }

  const raizes = visiveis.filter((c) => c.respostaA === null);
  const respostas = (id: string) =>
    visiveis.filter((c) => c.respostaA === id);

  // `chamarEMostrar` e não `chamarAcao`: a recusa precisa virar toast. Ver a
  // explicação em `decisoes-do-conteudo.tsx` — os dois componentes tinham o
  // mesmo silêncio, e um comentário que some sem dizer nada faz a pessoa
  // escrever de novo, e de novo.
  function enviar() {
    iniciar(async () => {
      const resultado = await chamarEMostrar(() =>
        comentarNoConteudo(
          conteudo,
          texto,
          respondendo,
          // O PAR INTEIRO OU NENHUM (0126). E mesmo que o escopo estivesse
          // errado, a resposta herda o card da raiz no trigger — a tela evita
          // o caso, o banco é quem o impede.
          escopoAtual === "card" && cardEmFoco !== null && composicao
            ? { indice: cardEmFoco, versao: composicao.versaoAtual }
            : null,
          { marca: foco?.ponto ?? null, trecho: foco?.trecho ?? null },
        ),
      );
      if (resultado.ok) {
        setTexto("");
        setRespondendo(null);
        foco?.definirPonto(null);
        foco?.definirTrecho(null);
        router.refresh();
      }
    });
  }

  return (
    <section className="space-y-4" {...ancora(ANCORAS.portalComentarios)}>
      <h2 className="text-xl font-bold tracking-[-0.02em]">Comentários</h2>

      <Dialog
        open={vendoPontos !== null}
        onOpenChange={(aberto) => !aberto && setVendoPontos(null)}
      >
        <DialogContent className="max-h-[92vh] w-auto max-w-[95vw] overflow-auto sm:max-w-[95vw]">
          <DialogHeader>
            <DialogTitle>Pontos marcados na arte</DialogTitle>
            <DialogDescription>
              Cada número é um comentário da conversa.
            </DialogDescription>
          </DialogHeader>
          {vendoPontos !== null ? (
            <div className="flex justify-center">
              <div className="relative inline-block max-w-full">
                <ImagemAssinada
                  emFluxo
                  src={artes?.[vendoPontos] ?? null}
                  alt="A arte com os pontos marcados"
                  className="block max-h-[70vh] max-w-full rounded-md"
                />
                {comPonto
                  .filter((c) => c.marca!.card === vendoPontos)
                  .map((c) => (
                    <span
                      key={c.id}
                      title={c.texto}
                      style={{
                        left: `${c.marca!.x * 100}%`,
                        top: `${c.marca!.y * 100}%`,
                      }}
                      className="bg-action text-action-foreground border-card pointer-events-none absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[11px] font-bold shadow-md"
                    >
                      {numeroDoPonto.get(c.id)}
                    </span>
                  ))}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {porCard && cardEmFoco !== null ? (
        // AS DUAS CONTAGENS À VISTA, sempre — inclusive no zero. Aqui a linha
        // RESPONDE o que existe em cada escopo, e "nenhum" é resposta: é o
        // contrário do selo da fila de aprovações, que COBRA uma ação e por
        // isso some no zero.
        <div
          role="group"
          aria-label="Sobre o que é a conversa"
          className="bg-muted inline-flex rounded-lg p-0.5 text-xs"
        >
          {(
            [
              ["peca", "A peça inteira", daPeca.length],
              ["card", `Card ${cardEmFoco + 1}`, doCard.length],
            ] as const
          ).map(([chave, rotulo, quantos]) => (
            <button
              key={chave}
              type="button"
              onClick={() => setEscopo(chave)}
              aria-pressed={escopoAtual === chave}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium",
                escopoAtual === chave
                  ? "bg-action-soft text-action-text"
                  : "text-text-secondary hover:text-text-primary",
              )}
            >
              {rotulo}{" "}
              <span className="tabular-nums">({quantos})</span>
            </button>
          ))}
        </div>
      ) : null}

      {raizes.length === 0 ? (
        <p className="text-text-muted text-sm">
          {escopoAtual === "card" && cardEmFoco !== null
            ? `Nenhum comentário no card ${cardEmFoco + 1}. Escreva aqui o que precisa mudar neste quadro.`
            : "Nenhum comentário ainda. Use este espaço para falar sobre este material."}
        </p>
      ) : (
        <ul className="space-y-4">
          {raizes.map((comentario) => (
            <li
              key={comentario.id}
              // CADA CONVERSA NUMA CAIXA BRANCA — pedido do usuário, com a
              // referência de um editor de documentos: o comentário e as
              // respostas dele formam um bloco só, destacado do fundo.
              className="bg-card shadow-cartao space-y-3 rounded-xl border p-4"
            >
              <Comentario
                comentario={comentario}
                numeroDoPonto={numeroDoPonto.get(comentario.id)}
                aoVerPonto={verPonto}
                agora={agora}
                nomeDaEmpresa={nomeDaEmpresa}
                versaoAtual={composicao?.versaoAtual}
                aoResponder={
                  somenteLeitura
                    ? undefined
                    : () => setRespondendo(comentario.id)
                }
              />

              {respostas(comentario.id).length > 0 ? (
                <ul className="space-y-3 border-l pl-4 sm:pl-6">
                  {respostas(comentario.id).map((resposta) => (
                    <li key={resposta.id}>
                      <Comentario
                        comentario={resposta}
                        numeroDoPonto={numeroDoPonto.get(resposta.id)}
                        aoVerPonto={verPonto}
                        agora={agora}
                        nomeDaEmpresa={nomeDaEmpresa}
                        versaoAtual={composicao?.versaoAtual}
                      />
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {somenteLeitura ? null : (
        // NO CELULAR O CAMPO FICA PRESO AO RODAPÉ. Numa thread longa, um campo
        // no fim da lista obriga a rolar até o fim para responder — e a pessoa
        // perde de vista o comentário que estava lendo.
        <div className="bg-surface-card sticky bottom-0 -mx-4 space-y-2 border-t p-4 sm:static sm:mx-0 sm:rounded-xl sm:border sm:p-4">
          {respondendo ? (
            <p className="text-text-muted flex items-center gap-1.5 text-xs">
              <CornerDownRight aria-hidden className="size-3.5" />
              Respondendo
              <button
                type="button"
                onClick={() => setRespondendo(null)}
                className="text-accent-strong hover:underline"
              >
                cancelar
              </button>
            </p>
          ) : null}

          {/* O QUE ESTE COMENTÁRIO VAI CARREGAR: o ponto recém-marcado na
              arte e o trecho recém-grifado, cada um com o seu "tirar". */}
          {foco?.ponto ? (
            <p className="bg-action-soft text-action flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium">
              {foco.ponto.tempo !== null && foco.ponto.tempo !== undefined
                ? "Comentando o ponto marcado no vídeo"
                : "Comentando o ponto marcado na arte"}
              <button
                type="button"
                onClick={() => foco.definirPonto(null)}
                className="ml-auto hover:underline"
              >
                tirar
              </button>
            </p>
          ) : null}
          {foco?.trecho ? (
            <p className="bg-warning-soft flex items-start gap-2 rounded-md px-2.5 py-1.5 text-xs">
              <span className="min-w-0 flex-1 italic">“{foco.trecho}”</span>
              <button
                type="button"
                onClick={() => foco.definirTrecho(null)}
                className="text-accent-strong shrink-0 hover:underline"
              >
                tirar
              </button>
            </p>
          ) : null}

          <Textarea
            id="comentar-no-material"
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
            rows={3}
            placeholder={
              escopoAtual === "card" && cardEmFoco !== null
                ? `Escreva sobre o card ${cardEmFoco + 1}`
                : "Escreva um comentário"
            }
            aria-label={
              escopoAtual === "card" && cardEmFoco !== null
                ? `Novo comentário no card ${cardEmFoco + 1}`
                : "Novo comentário"
            }
          />

          <div className="flex justify-end">
            <Button
              onClick={enviar}
              disabled={enviando || texto.trim().length === 0}
            >
              <Send aria-hidden className="size-4" />
              Comentar
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function Comentario({
  comentario,
  agora,
  nomeDaEmpresa,
  aoResponder,
  versaoAtual,
  numeroDoPonto,
  aoVerPonto,
}: {
  comentario: ComentarioDoConteudo;
  agora: string;
  nomeDaEmpresa: string;
  aoResponder?: () => void;
  /** A versão de agora, para a do comentário só aparecer quando divergir. */
  versaoAtual?: number;
  numeroDoPonto?: number;
  aoVerPonto?: (card: number, tempo?: number | null) => void;
}) {
  const quando = tempoRelativo(comentario.quando, agora);
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();
  const [editando, setEditando] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);
  const [rascunho, setRascunho] = useState(comentario.texto);

  function agir(acao: () => Promise<boolean>) {
    iniciar(async () => {
      if (await acao()) router.refresh();
    });
  }

  function reagir(emoji: string, ligar: boolean) {
    agir(async () => {
      const r = await chamarAcao(() =>
        reagirAoComentario(comentario.id, emoji, ligar),
      );
      if (!r.ok) toast.error(r.error);
      return r.ok;
    });
  }

  // A VERSÃO SÓ APARECE QUANDO NÃO É A DE AGORA, e é ela que impede o índice
  // de mentir: remover um slide do meio faz os quadros andarem (0048), então
  // um pedido do terceiro de cinco cairia no terceiro de quatro. Dizendo de
  // que composição ele falava, a linha volta a ser uma afirmação verdadeira.
  const versaoAntiga =
    comentario.cardVersao !== null &&
    versaoAtual !== undefined &&
    comentario.cardVersao !== versaoAtual
      ? comentario.cardVersao
      : null;

  return (
    <div className="flex gap-3">
      <UserAvatar name={comentario.autor} src={comentario.avatar} size="sm" className="shrink-0" />

      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-medium">{comentario.autor}</span>
          {/* A identificação é a ORGANIZAÇÃO, e não o cargo: o cliente não
              precisa saber quem é desenvolvedor e quem é social media. */}
          <span className="text-text-muted text-xs">
            {comentario.daAgencia ? "Full Connect Key" : nomeDaEmpresa}
          </span>
          {quando ? (
            <span className="text-text-muted text-xs">{quando}</span>
          ) : null}
          {versaoAntiga !== null ? (
            <span
              className="bg-neutral-soft text-neutral rounded px-1.5 py-0.5 text-[0.65rem] font-medium"
              title={`Este pedido era sobre a versão ${versaoAntiga}, que não é a que está na tela`}
            >
              pedido na v{versaoAntiga}
            </span>
          ) : null}
          {comentario.interno ? (
            <span className="bg-warning-soft text-warning rounded px-1.5 py-0.5 text-[0.65rem] font-medium">
              Interno
            </span>
          ) : null}
        </p>

        {/* SOBRE O QUE É O COMENTÁRIO (0164): o ponto na arte, o trecho
            grifado, ou os dois. */}
        {comentario.marca && numeroDoPonto ? (
          <button
            type="button"
            onClick={() =>
              aoVerPonto?.(comentario.marca!.card, comentario.marca!.tempo)
            }
            className="bg-action-soft text-action inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium"
          >
            <span className="bg-action text-action-foreground flex size-4 items-center justify-center rounded-full text-[10px] font-bold">
              {numeroDoPonto}
            </span>
            {comentario.marca.tempo !== null &&
            comentario.marca.tempo !== undefined
              ? `ponto marcado em ${Math.floor(comentario.marca.tempo / 60)}:${String(
                  Math.floor(comentario.marca.tempo % 60),
                ).padStart(2, "0")} do vídeo`
              : "ponto marcado na arte"}
          </button>
        ) : null}
        {comentario.trecho ? (
          <blockquote className="bg-warning-soft border-warning rounded-md border-l-4 px-3 py-1.5 text-sm italic">
            “{comentario.trecho}”
          </blockquote>
        ) : null}

        {editando ? (
          <div className="space-y-2">
            <Textarea
              rows={3}
              value={rascunho}
              onChange={(e) => setRascunho(e.target.value)}
              aria-label="Editar o comentário"
            />
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={ocupado || rascunho.trim().length === 0}
                onClick={() =>
                  agir(async () => {
                    const r = await chamarEMostrar(() =>
                      editarComentario(comentario.id, rascunho),
                    );
                    if (r.ok) setEditando(false);
                    return r.ok;
                  })
                }
              >
                Salvar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setRascunho(comentario.texto);
                  setEditando(false);
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <p
            className={cn(
              "text-sm whitespace-pre-wrap",
              comentario.interno && "italic",
            )}
          >
            {comentario.texto}
            {comentario.editado ? (
              <span className="text-text-muted text-xs"> · editado</span>
            ) : null}
          </p>
        )}

        {/* REAGIR, RESPONDER, EDITAR, APAGAR (0163). As reações já dadas
            aparecem primeiro; as que faltam ficam atrás do "Reagir". */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {(comentario.reacoes ?? []).map((r) => (
            <button
              key={r.emoji}
              type="button"
              disabled={ocupado}
              aria-pressed={r.minha}
              onClick={() => reagir(r.emoji, !r.minha)}
              className={cn(
                "bg-card border-input rounded-full border px-2 py-0.5 text-xs tabular-nums",
                r.minha &&
                  "bg-action-soft border-action text-action font-medium",
              )}
            >
              {r.emoji} {r.total}
            </button>
          ))}

          {escolhendo ? (
            <span className="bg-card inline-flex gap-1 rounded-full border px-1.5 py-0.5">
              {REACOES.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  disabled={ocupado}
                  aria-label={`Reagir com ${emoji}`}
                  onClick={() => {
                    setEscolhendo(false);
                    const ja = (comentario.reacoes ?? []).find(
                      (r) => r.emoji === emoji,
                    );
                    reagir(emoji, !(ja?.minha ?? false));
                  }}
                  className="hover:bg-muted rounded-full px-1 text-sm"
                >
                  {emoji}
                </button>
              ))}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setEscolhendo(true)}
              className="text-accent-strong text-xs hover:underline"
            >
              Reagir
            </button>
          )}

          {aoResponder ? (
            <button
              type="button"
              onClick={aoResponder}
              className="text-accent-strong text-xs hover:underline"
            >
              Responder
            </button>
          ) : null}
          {comentario.meu && !editando ? (
            <button
              type="button"
              onClick={() => setEditando(true)}
              className="text-accent-strong text-xs hover:underline"
            >
              Editar
            </button>
          ) : null}
          {comentario.possoApagar ? (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => {
                if (!window.confirm("Apagar este comentário?")) return;
                agir(async () => {
                  const r = await chamarEMostrar(() =>
                    apagarComentario(comentario.id),
                  );
                  return r.ok;
                });
              }}
              className="text-destructive text-xs hover:underline"
            >
              Apagar
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
