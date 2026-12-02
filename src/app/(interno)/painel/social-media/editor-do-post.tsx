"use client";

import { IconeDaRede } from "@/components/shared/icone-da-rede";
import { SeletorDeRedes } from "@/components/shared/seletor-de-redes";
import { useEffect, useState, useTransition } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CircleAlert,
  ExternalLink,
  Film,
  Send,
  Trash2,
  UserPlus,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EnviarArquivos } from "@/components/shared/enviar-arquivos";
import { QuadroDeVideo } from "@/components/shared/quadro-de-video";
import { chamarAcao } from "@/lib/acoes/cliente";
import {
  EXPLICACAO_DA_MIDIA,
  FORMATOS_SUGERIDOS,
  MIDIAS,
  ROTULO_DA_MAO,
  ROTULO_DA_MIDIA,
  ROTULO_DA_PLATAFORMA,
  maoDoPost,
  podeEnviarAoCliente,
  portaoDoPost,
  rotuloDoEnvio,
  podeProduzir,
  type MaoDoPost,
  rotuloDaData,
  type CaixinhaDoPost,
  type EtapaDoMes,
} from "@/lib/dominio/posts";

import { CardSelecionado } from "@/components/portal/card-selecionado";
import { VideoComMarcas } from "@/components/portal/video-com-marcas";
import { ThreadDeComentarios } from "@/components/portal/thread-de-comentarios";
import { HistoricoDeAprovacoes } from "@/components/shared/historico-de-aprovacoes";
import type { RodadaDoHistorico } from "@/lib/aprovacoes/conteudo";
import type { ComentarioDoConteudo } from "@/lib/dados/conteudo";
import { CarrosselDoEditor } from "./carrossel-do-editor";
import { CorrenteDoPost } from "./corrente-do-post";
import { EnvioAoCliente } from "@/components/shared/envio-ao-cliente";
import { doPost } from "@/lib/aprovacoes/conteudo";
import { EnvioDoMes } from "./envio-do-mes";
import { EtapasDoPostExtra } from "./etapas-do-post-extra";
import type { EtapaDoPostExtra } from "@/lib/dados/social-media";
import { etapaDaVezDoPost } from "@/lib/dominio/posts";
import {
  aprovarInterna,
  solicitarAjustesInterna,
} from "../gestao-tasks/acoes-de-aprovacao";
import type { PortaoDoMes } from "@/lib/dados/social-media";
import { ReferenciasDoPost } from "./referencias-do-post";
import type {
  PostDaAgencia,
  ReferenciaDoPost,
  VersaoDoPost,
} from "@/lib/dados/social-media";
import type { PostMidia } from "@/lib/supabase/database.types";

import {
  editarPost,
  enviarAoCliente,
  excluirPost,
  gravarVersao,
  pedirAvalInterno,
} from "./acoes";

const SEM_VALOR = "__sem__";
const BUCKET = "posts-artes";

/** A corrente, desenhada. As quatro mãos, com a atual marcada. */
const CORRENTE: MaoDoPost[] = [
  "briefing",
  "producao",
  "revisao",
  "com_cliente",
];

function Corrente({ atual }: { atual: MaoDoPost }) {
  const indice =
    atual === "encerrado" ? CORRENTE.length : CORRENTE.indexOf(atual);
  return (
    <ol
      className="flex flex-wrap items-center gap-1.5"
      aria-label="Onde o post está"
    >
      {CORRENTE.map((mao, i) => {
        const passou = i < indice;
        const aqui = i === indice;
        return (
          <li key={mao} className="flex items-center gap-1.5">
            <span
              aria-current={aqui ? "step" : undefined}
              className={
                aqui
                  ? "bg-blue-soft text-accent-strong rounded-full px-2.5 py-1 text-xs font-medium"
                  : passou
                    ? "bg-success-soft text-success rounded-full px-2.5 py-1 text-xs"
                    : "bg-muted text-text-muted rounded-full px-2.5 py-1 text-xs"
              }
            >
              {ROTULO_DA_MAO[mao]}
            </span>
            {i < CORRENTE.length - 1 ? (
              <span aria-hidden className="text-text-muted text-xs">
                ›
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

export type QuemLe = {
  id: string;
  ehGestor: boolean;
  /** `is_atendimento()` (inclui a gestão): registrar o mês já publicado (0191). */
  ehAtendimento?: boolean;
};

/**
 * O EDITOR DO POST, e ele é UM SÓ.
 *
 * A mesma peça serve à coluna direita da Lista e ao painel lateral do
 * Calendário — é `compacto` que muda, e mais nada. Duas telas parecidas
 * divergiriam na primeira mudança, e a divergência apareceria no lugar mais
 * caro: o botão que manda material para fora da agência.
 *
 * **Salva sozinho o que é texto**, com 600 ms de pausa, como a tela da Task.
 * O que NÃO salva sozinho é a versão: subir arte é um ato, e uma versão por
 * tecla encheria o histórico de linhas que ninguém pediu.
 */
export function EditorDoPost({
  campanhasSugeridas = [],
  post,
  versoes,
  etapas,
  caixinhas,
  portaoDoMes: portaoDoMesDaVez,
  etapasExtra = [],
  aprovacoesDoCliente,
  referencias,
  comentarios,
  historico,
  agora,
  equipe,
  quemLe,
  compacto = false,
  aoFechar,
}: {
  post: PostDaAgencia;
  versoes: VersaoDoPost[];
  /** As etapas do MÊS deste post. Vazio no post avulso. */
  etapas: EtapaDoMes[];
  /** As caixinhas DESTE post, uma por etapa do mês. */
  caixinhas: CaixinhaDoPost[];
  /** O portão da vez do MÊS. Nulo no post avulso, que não tem mês. */
  portaoDoMes: PortaoDoMes | null;
  /** As etapas do post extra (0212). */
  etapasExtra?: EtapaDoPostExtra[];
  /** Quantas rodadas de cliente deste post já foram aprovadas — o `k` do portão. */
  aprovacoesDoCliente: number;
  referencias: ReferenciaDoPost[];
  /** A conversa do cliente sobre esta peça — da peça e de cada card (0126). */
  comentarios: ComentarioDoConteudo[];
  historico: RodadaDoHistorico[];
  /** O instante do servidor — ver a regra do "agora" na thread. */
  agora: string;
  equipe: { id: string; nome: string; avatar_url?: string | null }[];
  quemLe: QuemLe;
  /** No painel lateral do calendário a grade de campos vira uma coluna. */
  compacto?: boolean;
  /** As campanhas já usadas nos posts à vista (0203), como sugestão. */
  campanhasSugeridas?: string[];
  aoFechar?: () => void;
}) {
  const [tema, setTema] = useState(post.tema);
  const [legenda, setLegenda] = useState(post.legenda ?? "");
  const [pauta, setPauta] = useState(post.pauta ?? "");
  const [copy, setCopy] = useState(post.copy ?? "");
  const [campanha, setCampanha] = useState(post.campanha ?? "");
  const [digitandoCampanha, setDigitandoCampanha] = useState(false);
  const [videoUrl, setVideoUrl] = useState(post.videoUrl ?? "");
  const [emAcao, iniciar] = useTransition();
  // O ENVIO AO CLIENTE PASSOU A PEDIR QUEM RECEBE (0128), então ele deixou de
  // ser um clique direto e virou o modal compartilhado — o mesmo da etapa de
  // demanda, da peça de campanha e da fila de aprovações internas.
  const [enviandoAoCliente, setEnviandoAoCliente] = useState(false);

  const versaoAtual = versoes[0] ?? null;
  const slides = versaoAtual?.arquivos ?? [];
  const mao = maoDoPost(post);
  const posso = podeProduzir(post, quemLe);
  // O AVAL INTERNO SÓ NA FASE DE LAYOUT (pedido do usuário): antes dela não
  // há arte para avaliar. Post sem corrente nenhuma continua livre.
  const vezDoMes =
    etapas.length > 0 ? etapaDaVezDoPost(etapas, caixinhas, post.id) : null;
  const vezExtra = etapasExtra.find((e) => e.status !== "concluida") ?? null;
  const tituloDaVez = (
    vezDoMes?.titulo ??
    vezExtra?.titulo ??
    ""
  ).toLowerCase();
  const naFaseDeLayout =
    (etapas.length === 0 && etapasExtra.length === 0) ||
    tituloDaVez.includes("layout") ||
    vezDoMes?.campo === "arte";
  // QUAL ETAPA ESTÁ SAINDO (0076). Numa conta que aprova a pauta, este botão é
  // clicado duas vezes na vida do post, e as duas mandam coisas diferentes: sem
  // o portão ele diria "Enviar ao cliente" nas duas e cobraria a arte na
  // primeira, que é a Pauta — a etapa em que a arte ainda não existe.
  //
  // É `porta_do_cliente_no_post()` do outro lado, e as duas fazem a mesma
  // pergunta: o (k+1)-ésimo portão do MÊS, onde k são as rodadas de cliente já
  // aprovadas DESTE post. A conta é por post e não por mês desde a 0088 — a
  // etapa é do mês e a decisão continua sendo por peça, que é a frase do
  // usuário: *"A produção vira mensal, a aprovação continua por post."*
  const portao = portaoDoPost(etapas, aprovacoesDoCliente);
  const envio = podeEnviarAoCliente(post, quemLe, portao);

  // SEM EFEITO PARA RESSINCRONIZAR O ESTADO, e a ausência é o conserto: quem
  // troca de post é o `key={post.id}` lá em `social-media.tsx`, que remonta a
  // peça inteira. Reescrever estado dentro de um `useEffect` dispara uma
  // renderização em cascata — e, pior, sobrescreveria o que a pessoa acabou
  // de digitar no instante em que o servidor revalidasse a página.
  function salvarDepois(campos: Record<string, unknown>) {
    if (!posso) return;
    const t = setTimeout(async () => {
      const r = await chamarAcao(() => editarPost(post.id, campos));
      if (!r.ok) toast.error(r.error);
    }, 600);
    return () => clearTimeout(t);
  }
  useEffect(() => {
    if (tema === post.tema) return;
    return salvarDepois({ tema });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tema]);
  useEffect(() => {
    if ((post.legenda ?? "") === legenda) return;
    return salvarDepois({ legenda });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legenda]);
  useEffect(() => {
    if ((post.campanha ?? "") === campanha) return;
    return salvarDepois({ campanha_rotulo: campanha });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campanha]);
  useEffect(() => {
    if ((post.pauta ?? "") === pauta) return;
    return salvarDepois({ pauta });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pauta]);
  useEffect(() => {
    if ((post.copy ?? "") === copy) return;
    return salvarDepois({ copy });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [copy]);
  useEffect(() => {
    if ((post.videoUrl ?? "") === videoUrl) return;
    if (videoUrl && !/^https?:\/\//i.test(videoUrl)) return;
    return salvarDepois({ video_url: videoUrl || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoUrl]);

  /** Devolve `true` quando deu certo — o modal de envio fecha por essa resposta. */
  async function agir(
    tarefa: () => Promise<{ ok: boolean; mensagem?: string; error?: string }>,
  ) {
    const r = await tarefa();
    if (r.ok) toast.success(r.mensagem ?? "Pronto.");
    else toast.error(r.error ?? "Não deu.");
    return r.ok;
  }

  /**
   * Subir arte.
   *
   * **O CAMINHO COMEÇA PELO id DA EMPRESA**, e não é capricho: a policy
   * "posts-artes: cliente le" compara `(storage.foldername(name))[1]` com as
   * empresas de quem está pedindo. Um arquivo solto na raiz a equipe vê e o
   * cliente não — e a arte aparece quebrada na tela dele.
   */
  /**
   * O QUE A VERSÃO GUARDA, por mídia.
   *
   * **O laço de upload saiu daqui**, e com ele o `accept="image/*"` que fazia
   * desta a única das três telas com uma lista — e a lista errada: ela
   * escondia do seletor o PSD e o AI, que é o que quem produz entrega junto
   * da arte. O erro no meio também: cinco slides, o quarto falha, e os três
   * anteriores ficavam no bucket sem versão nenhuma apontando para eles.
   *
   * **E O VÍDEO VAI PARA COLUNA PRÓPRIA (0120), não para `arquivos`.**
   * `sincronizar_post_com_a_versao` escreve `arte_url := arquivos->0->>'url'`
   * — o primeiro ARQUIVO e não a primeira imagem —, então um MP4 ali viraria
   * a CAPA do post e o card, o calendário e a miniatura do portal sairiam com
   * moldura quebrada.
   */
  async function gravarArte(subidos: { url: string; nome: string }[]) {
    const r = await chamarAcao(() =>
      gravarVersao(
        post.id,
        post.midia === "carrossel"
          ? { arquivos: subidos, legenda }
          : { arte_url: subidos[0].url, arquivos: [], legenda },
      ),
    );
    if (r.ok) toast.success(r.mensagem);
    else toast.error(r.error);
  }

  async function gravarVideo(subidos: { url: string; nome: string }[]) {
    const r = await chamarAcao(() =>
      gravarVersao(post.id, {
        video_caminho: subidos[0].url,
        arquivos: [],
        legenda,
      }),
    );
    if (r.ok) toast.success(r.mensagem);
    else toast.error(r.error);
  }

  const grade = compacto ? "grid gap-3" : "grid gap-3 sm:grid-cols-2";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-text-muted text-xs tracking-wide uppercase">
            {post.cliente} ·{" "}
            {rotuloDaData(
              post.dataPublicacao
                ? format(parseISO(post.dataPublicacao), "d 'de' MMMM", {
                    locale: ptBR,
                  })
                : null,
            )}
          </p>
          <h2 className="text-text-primary mt-0.5 truncate text-lg font-semibold">
            {post.tema}
          </h2>
        </div>
        {aoFechar ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={aoFechar}
            aria-label="Fechar"
          >
            ✕
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="gap-1">
          <span aria-hidden className="inline-flex gap-1">
            {post.plataformas.map((p) => (
              <IconeDaRede key={p} plataforma={p} />
            ))}
          </span>
          <span className="sr-only">
            {post.plataformas.map((p) => ROTULO_DA_PLATAFORMA[p]).join(" e ")}
          </span>
          {post.formato ?? ROTULO_DA_MIDIA[post.midia]}
        </Badge>
        {post.responsavel ? (
          <span className="text-text-secondary text-xs">
            com {post.responsavel}
          </span>
        ) : (
          <span className="text-warning text-xs">sem responsável</span>
        )}
      </div>

      <Corrente atual={mao} />

      {/* A ARTE ANTES DOS BOTÕES, como no portal: botão antes da arte convida
          a decidir sem olhar. Aqui a razão é a mesma, um passo antes. */}
      <CardSelecionado>
        {post.midia === "video" ? (
          <div className="space-y-3">
            {/* O ARQUIVO VEM PRIMEIRO (0120), e o link depois — é a ordem da
              decisão: o vídeo dentro do Full Hub é a forma que o cliente
              assiste sem sair do portal, e o link é a saída de quem já o tem
              no Drive. Antes desta migration o campo de link era a única
              forma, e o cabeçalho da 0042 escreveu o custo dela: *"o cliente
              sai do portal para assistir, e decide longe do botão de
              aprovar"*. */}
            {post.videoAssinado ? (
              // A equipe vê os pontos que o cliente marcou no vídeo, e a marca
              // da conversa leva ao quadro (0176).
              <VideoComMarcas
                src={post.videoAssinado}
                poster={post.thumbnailUrl}
                titulo={post.tema}
              />
            ) : (
              <QuadroDeVideo
                src={post.videoAssinado}
                poster={post.thumbnailUrl}
                link={post.videoUrl}
                titulo={post.tema}
              />
            )}

            {posso ? (
              <EnviarArquivos
                bucket={BUCKET}
                familias={["video"]}
                rotulo={post.videoCaminho ? "Trocar o vídeo" : "Subir o vídeo"}
                rotuloDoCampo="Escolher o arquivo de vídeo"
                dica="MP4, MOV ou WEBM, até 500 MB. O envio continua de onde parou se a conexão cair."
                caminho={(arquivo) =>
                  // O CAMINHO COMEÇA PELO id DA EMPRESA, e não é capricho: a
                  // policy "posts-artes: cliente le" compara
                  // `(storage.foldername(name))[1]` com as empresas de quem
                  // está pedindo. Um arquivo solto na raiz a equipe vê e o
                  // cliente não — e o vídeo aparece quebrado na tela dele.
                  `${post.clienteId}/${post.id}-video-${Date.now()}.${
                    arquivo.name.split(".").pop() ?? "mp4"
                  }`
                }
                onPronto={gravarVideo}
              />
            ) : null}

            <div className="space-y-2">
              <Label htmlFor={`video-${post.id}`}>
                Ou o link, se o vídeo está fora do Full Hub
              </Label>
              <Input
                id={`video-${post.id}`}
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                disabled={!posso}
              />
              {videoUrl ? (
                <Button variant="outline" size="sm" asChild>
                  <a href={videoUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink aria-hidden className="size-4" />
                    Abrir o vídeo
                  </a>
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {/* O CARROSSEL, e não uma tira de miniaturas (0048). A tira de 48px
              não deixava ir de uma imagem para outra — era só isso que ela
              fazia, e quem produz precisa conferir slide a slide antes de
              mandar. A arte única passa pelo mesmo componente com uma imagem
              só: dois desenhos para a mesma coisa divergiriam no dia em que o
              botão de remover mudasse. */}
            <CarrosselDoEditor
              postId={post.id}
              slides={
                slides.length > 0
                  ? slides
                  : post.thumbnailUrl
                    ? [
                        {
                          url: post.arteUrl ?? "capa",
                          assinada: post.thumbnailUrl,
                        },
                      ]
                    : []
              }
              alt={`Arte de ${post.tema}`}
              podeEditar={posso}
              marcadores={
                slides.length > 1
                  ? slides.map(
                      (_, i) =>
                        comentarios.filter((c) => c.cardIndice === i).length,
                    )
                  : undefined
              }
            />

            {posso ? (
              /* SÓ IMAGEM AQUI, e é a única das três telas com a lista
               fechada: `arte_url` é a CAPA, e ela é desenhada num `<img>` no
               card, no calendário e na miniatura do portal. Um PDF ou um PSD
               nesta posição sai como moldura quebrada nos três.
               O arquivo aberto de criação entra pela referência da demanda,
               que aceita as cinco famílias. */
              <EnviarArquivos
                bucket={BUCKET}
                familias={["imagem"]}
                varios={post.midia === "carrossel"}
                rotulo={
                  post.midia === "carrossel"
                    ? "Subir os slides"
                    : post.arteUrl
                      ? "Trocar a arte"
                      : "Subir a arte"
                }
                rotuloDoCampo="Escolher a arte do post"
                dica="JPG ou PNG, até 15 MB."
                caminho={(arquivo, i) =>
                  `${post.clienteId}/${post.id}-${Date.now()}-${i}.${
                    arquivo.name.split(".").pop() ?? "png"
                  }`
                }
                onPronto={gravarArte}
              />
            ) : null}
          </div>
        )}

        {/* ------------------------------------------------ a conversa da peça --
          **E ESTA ERA A PONTE CONSTRUÍDA E NUNCA ATRAVESSADA.** `comments`
          existe desde a 0032, `comments_select` é `is_staff()` desde então, e
          NENHUMA tela do painel lia a tabela: o comentário que o cliente
          escrevia no portal só existia do lado de lá. O que chegava aqui era o
          sino, que se apaga no primeiro clique — e o pedido de ajuste ficava
          na rodada, que esta tela não mostra.

          Ela fica logo DEPOIS da arte e antes dos campos, que é a ordem da
          leitura de quem produz: o que mudar, e então onde mudar. Depois da
          legenda ela seria lida por quem já acabou.

          **E ELA É A MESMA `ThreadDeComentarios` DO PORTAL**, com a mesma ação
          e a mesma leitura. Duas threads divergiriam, e a divergência
          apareceria no lugar mais caro: o que o cliente escreveu contra o que
          a agência lê. `somenteLeitura` fica falso — `comments_insert` aceita
          `is_staff()` desde a 0032, e quem responde *"subi a v2"* na thread do
          card está tendo a conversa que o pedido existe para ter. */}
        <ThreadDeComentarios
          conteudo={{ tipo: "post", id: post.id }}
          comentarios={comentarios}
          agora={agora}
          nomeDaEmpresa={post.cliente}
          artes={
            slides.length > 0
              ? slides.map((slide) => slide.assinada)
              : [post.thumbnailUrl ?? null]
          }
          composicao={
            slides.length > 1
              ? { quadros: slides.length, versaoAtual: post.versaoAtual }
              : undefined
          }
        />
      </CardSelecionado>

      <div className="space-y-1.5">
        <Label htmlFor={`tema-${post.id}`}>Tema</Label>
        <Input
          id={`tema-${post.id}`}
          value={tema}
          onChange={(e) => setTema(e.target.value)}
          disabled={!posso}
        />
      </div>

      {/* A PAUTA VEM ANTES DA LEGENDA, e a ordem é a da corrente: a Pauta é a
          primeira etapa e a Legenda é a segunda. Depois da legenda ela viraria
          o campo que se preenche por último — e o que ela diz é justamente o
          que a legenda precisa dizer. */}
      {/* A CAMPANHA DO POST (0203): um mês de social pega mais de uma, e a
          etiqueta separa no calendário. As já usadas aparecem como sugestão. */}
      <div className="space-y-1.5">
        <Label htmlFor={`campanha-${post.id}`}>Campanha deste post</Label>
        {/* UMA LISTA COM TODAS AS CAMPANHAS EM ANDAMENTO DA CONTA (pedido do
            usuário), e "Outra" para um nome que ainda não virou campanha. */}
        <select
          id={`campanha-${post.id}`}
          className="bg-card border-input h-9 w-full rounded-md border px-3 text-sm"
          disabled={!posso}
          value={
            campanha === ""
              ? ""
              : campanhasSugeridas.includes(campanha) && !digitandoCampanha
                ? campanha
                : "__outra"
          }
          onChange={(e) => {
            if (e.target.value === "__outra") {
              setDigitandoCampanha(true);
              return;
            }
            setDigitandoCampanha(false);
            setCampanha(e.target.value);
          }}
        >
          <option value="">Sem campanha</option>
          {campanhasSugeridas.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          <option value="__outra">Outra (digitar)…</option>
        </select>
        {digitandoCampanha ||
        (campanha !== "" && !campanhasSugeridas.includes(campanha)) ? (
          <Input
            value={campanha}
            onChange={(e) => setCampanha(e.target.value)}
            disabled={!posso}
            maxLength={80}
            placeholder="Nome da campanha"
            aria-label="Nome da campanha"
          />
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`pauta-${post.id}`}>Pauta</Label>
        <Textarea
          id={`pauta-${post.id}`}
          rows={compacto ? 3 : 4}
          value={pauta}
          onChange={(e) => setPauta(e.target.value)}
          disabled={!posso}
          placeholder="O que este post vai dizer, e por quê."
        />
      </div>

      {/* A COPY (0215, pedido do usuário): o texto que vai na arte, card a
          card — separado da pauta (o porquê) e da legenda (o texto do post). */}
      <div className="space-y-1.5">
        <Label htmlFor={`copy-${post.id}`}>Copy</Label>
        <Textarea
          id={`copy-${post.id}`}
          rows={compacto ? 3 : 4}
          value={copy}
          onChange={(e) => setCopy(e.target.value)}
          disabled={!posso}
          placeholder="O texto que vai na arte. Ex.: Card 1 | Capa…"
        />
      </div>

      {/* AS REFERÊNCIAS FICAM COLADAS NA PAUTA, e não no fim da tela junto do
          histórico: elas são o apoio de quem está escrevendo a pauta e a
          legenda. No fim, viram um arquivo que ninguém abre na hora em que
          precisaria. */}
      <ReferenciasDoPost
        postId={post.id}
        referencias={referencias}
        podeEscrever={posso || quemLe.ehGestor}
        ehGestao={quemLe.ehGestor}
      />

      <div className="space-y-1.5">
        <Label htmlFor={`legenda-${post.id}`}>Legenda</Label>
        <Textarea
          id={`legenda-${post.id}`}
          rows={compacto ? 4 : 6}
          value={legenda}
          onChange={(e) => setLegenda(e.target.value)}
          disabled={!posso}
        />
        <p className="text-text-muted text-xs tabular-nums">
          {legenda.length} caracteres
          {post.midia === "carrossel" && slides.length > 0
            ? ` · ${slides.length} slides`
            : ""}
        </p>
      </div>

      {/* MÍDIA, REDE E FORMATO. A mídia decide o editor, então trocá-la com
          slides no ar é recusado pela própria tela — ver a frase abaixo. */}
      <div className={grade}>
        <div className="space-y-1.5">
          <Label htmlFor={`midia-${post.id}`}>Mídia</Label>
          <Select
            value={post.midia}
            disabled={!posso || slides.length > 1}
            onValueChange={(v) =>
              iniciar(
                () =>
                  void agir(() =>
                    chamarAcao(() =>
                      editarPost(post.id, { midia: v as PostMidia }),
                    ),
                  ),
              )
            }
          >
            <SelectTrigger
              aria-label="Mídia"
              id={`midia-${post.id}`}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MIDIAS.map((m) => (
                <SelectItem key={m} value={m}>
                  {ROTULO_DA_MIDIA[m]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-text-muted text-xs">
            {slides.length > 1
              ? "Para trocar, remova os slides antes — senão eles ficariam no bucket sem tela que os mostre."
              : EXPLICACAO_DA_MIDIA[post.midia]}
          </p>
        </div>

        <div className="space-y-1.5">
          {/* Um `<span>` e não um `<Label htmlFor>`: o seletor é um grupo de
              botões, e `<label for>` não nomeia nada que não seja campo de
              formulário. Quem nomeia o grupo é o `aria-label` dele. */}
          <span className="text-sm leading-none font-medium">Redes</span>
          {/* SALVA NO CLIQUE, como os outros campos desta tela — e a lista
              vazia não chega ao banco: o seletor devolve o que foi marcado, e
              desmarcar a última só mandaria `[]`, que o `check` recusa com uma
              mensagem sobre `cardinality`. A guarda aqui escreve a frase. */}
          <SeletorDeRedes
            valor={post.plataformas}
            desabilitado={!posso}
            rotulo="Redes deste post"
            aoMudar={(redes) => {
              if (redes.length === 0) {
                toast.error("O post precisa de ao menos uma rede.");
                return;
              }
              iniciar(
                () =>
                  void agir(() =>
                    chamarAcao(() =>
                      editarPost(post.id, { plataformas: redes }),
                    ),
                  ),
              );
            }}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`formato-${post.id}`}>Formato</Label>
          {/* TEXTO COM SUGESTÃO, e não `<select>`: `formato` é texto desde a
              0032 justamente porque nome comercial de plataforma muda a cada
              temporada. Uma lista fechada pediria deploy no dia do nome novo. */}
          <Input
            id={`formato-${post.id}`}
            list={`formatos-${post.id}`}
            defaultValue={post.formato ?? ""}
            disabled={!posso}
            placeholder="Feed, Stories, Reels…"
            onBlur={(e) =>
              e.target.value !== (post.formato ?? "") &&
              iniciar(
                () =>
                  void agir(() =>
                    chamarAcao(() =>
                      editarPost(post.id, { formato: e.target.value }),
                    ),
                  ),
              )
            }
          />
          <datalist id={`formatos-${post.id}`}>
            {[
              ...new Set(
                post.plataformas.flatMap((p) => FORMATOS_SUGERIDOS[p] ?? []),
              ),
            ].map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </div>

        {/* A DATA E O HORÁRIO (0044/0047).
            O campo NÃO EXISTIA, e foi o usuário quem encontrou: a 0044 abriu o
            mês em branco e liberou a data para quem produz, mas a tela nunca
            ganhou onde escrevê-la — ela só aparecia no cabeçalho, como texto.
            Abrir doze posts sem data e não ter onde pôr nenhuma é o mês
            inteiro parado.

            E fica aqui, no meio dos campos, e não no cabeçalho: o cabeçalho é
            o que descreve o post, e o que se edita mora na grade. */}
        <div className="space-y-1.5">
          <Label htmlFor={`data-${post.id}`}>Data de publicação</Label>
          <Input
            id={`data-${post.id}`}
            type="date"
            defaultValue={post.dataPublicacao ?? ""}
            disabled={!posso}
            onChange={(e) =>
              e.target.value !== (post.dataPublicacao ?? "") &&
              iniciar(
                () =>
                  void agir(() =>
                    chamarAcao(() =>
                      editarPost(post.id, {
                        data_publicacao: e.target.value || null,
                      }),
                    ),
                  ),
              )
            }
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`horario-${post.id}`}>Horário</Label>
          <Input
            id={`horario-${post.id}`}
            type="time"
            defaultValue={post.horario ?? ""}
            disabled={!posso}
            // SALVA AO SAIR DO CAMPO, e não a cada tecla: o campo de hora
            // dispara mudança no meio da digitação, e o recarregar da tela
            // apagava o que a social media estava digitando.
            onBlur={(e) =>
              e.target.value !== (post.horario ?? "") &&
              iniciar(
                () =>
                  void agir(() =>
                    chamarAcao(() =>
                      editarPost(post.id, { horario: e.target.value || null }),
                    ),
                  ),
              )
            }
          />
        </div>

        {/* O RESPONSÁVEL DO POST SAIU (pedido do usuário): quem faz cada
            etapa está nas etapas do mês, e o Envio é sempre do atendimento. */}
      </div>

      {/* AS AÇÕES DA CORRENTE. O botão de enviar aparece DESLIGADO com a razão
          escrita, em vez de sumir: um botão que some ensina que não existe; um
          desligado que diz por quê ensina a regra — e a regra é do banco. */}
      <div className="border-border space-y-3 border-t pt-4">
        {post.enviadoEm ? (
          <p className="bg-blue-soft text-accent-strong rounded-lg px-3 py-2 text-sm">
            Enviado ao cliente em{" "}
            {format(parseISO(post.enviadoEm.slice(0, 10)), "dd/MM", {
              locale: ptBR,
            })}
            .{post.esperandoCliente ? " Ele ainda não decidiu." : ""}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {!post.avalInterno && posso && !post.enviadoEm && naFaseDeLayout ? (
            <Button
              variant="outline"
              size="sm"
              disabled={emAcao}
              onClick={() =>
                iniciar(
                  () =>
                    void agir(() =>
                      chamarAcao(() => pedirAvalInterno(post.id)),
                    ),
                )
              }
            >
              <UserPlus aria-hidden className="size-4" />
              Pedir aval interno
            </Button>
          ) : null}

          {/* APROVAR O AVAL AQUI MESMO (pedido do usuário): sem sair do post
              para a tela de aprovações e voltar. */}
          {post.avalPendenteId && (quemLe.ehGestor || quemLe.ehAtendimento) ? (
            <>
              <Button
                size="sm"
                disabled={emAcao}
                onClick={() =>
                  iniciar(
                    () =>
                      void agir(() =>
                        chamarAcao(() => aprovarInterna(post.avalPendenteId!)),
                      ),
                  )
                }
              >
                <ShieldCheck aria-hidden className="size-4" />
                Aprovar aval interno
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={emAcao}
                onClick={() => {
                  const motivo = window
                    .prompt("O que precisa ajustar?")
                    ?.trim();
                  if (!motivo) return;
                  iniciar(
                    () =>
                      void agir(() =>
                        chamarAcao(() =>
                          solicitarAjustesInterna(post.avalPendenteId!, motivo),
                        ),
                      ),
                  );
                }}
              >
                Pedir ajustes
              </Button>
            </>
          ) : null}

          {/* O ENVIO INDIVIDUAL FICOU SÓ PARA O POST AVULSO, e a divisão é
              mecânica antes de ser de desenho: `enviar_mes_ao_cliente` precisa
              de um mês, e um post sem `social_task_id` não tem nenhum — não há
              lote a que ele pertença. Num post do mês este botão mandaria UMA
              peça enquanto o lote manda dezoito, e as duas coisas lado a lado
              na mesma tela são exatamente a confusão que a 0090 desfez: o
              cliente recebendo material de um em um, sem nada dizendo que são
              um conjunto.

              Quem envia o mês é `EnvioDoMes`, logo abaixo, junto da corrente —
              porque é lá que a fase da vez está escrita. */}
          {!portaoDoMesDaVez ? (
            <Button
              size="sm"
              disabled={!envio.pode || emAcao}
              title={envio.porque ?? undefined}
              onClick={() => setEnviandoAoCliente(true)}
            >
              <Send aria-hidden className="size-4" />
              {rotuloDoEnvio(portao)}
            </Button>
          ) : null}

          {quemLe.ehGestor ? (
            <ConfirmDialog
              title="Excluir este post?"
              description="A arte, as versões e os comentários somem junto. Se ele já foi ao cliente, a decisão dele some também."
              confirmLabel="Excluir"
              destructive
              onConfirm={async () => {
                await agir(() => chamarAcao(() => excluirPost(post.id)));
                aoFechar?.();
              }}
              trigger={
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Excluir este post"
                  className="text-destructive ml-auto"
                >
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              }
            />
          ) : null}
        </div>

        {/* A RAZÃO É UMA PÍLULA ÂMBAR, e não uma linha de texto cinza.
            Ela é a única coisa na tela que explica por que o botão mais
            importante do módulo está desligado — e em cinza, ao lado de um
            botão cinza desabilitado, ela lia como legenda do botão em vez de
            resposta. `--warning` e nunca `--danger`: falta um passo, não há
            erro nenhum. O par é nomeado (`bg-warning-soft text-warning`), como
            todo selo de estado deste produto. */}
        {!portaoDoMesDaVez && !envio.pode && envio.porque ? (
          <p className="bg-warning-soft text-warning flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-semibold">
            <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
            {envio.porque}
          </p>
        ) : null}
      </div>

      {/* A CORRENTE FICA ENTRE AS AÇÕES E O HISTÓRICO, e a posição é a mesma
          decisão do detalhe da Task: primeiro o que se faz com o post agora,
          depois de quem é cada pedaço do caminho, e só então o que já
          aconteceu. Acima das ações ela empurraria "Enviar ao cliente" para
          fora da tela num post com oito etapas. */}
      {portaoDoMesDaVez ? (
        <div className="border-border border-t pt-4">
          <EnvioDoMes taskId={post.socialTaskId!} portao={portaoDoMesDaVez} />
        </div>
      ) : null}

      <EnvioAoCliente
        conteudo={doPost(post.id)}
        aberto={enviandoAoCliente}
        aoFechar={() => setEnviandoAoCliente(false)}
        titulo={rotuloDoEnvio(portao)}
        oQueE="A peça"
        aoEnviar={(escolhido) =>
          agir(() => chamarAcao(() => enviarAoCliente(post.id, escolhido)))
        }
      />

      {etapas.length === 0 && etapasExtra.length > 0 ? (
        <div className="border-border border-t pt-4">
          <EtapasDoPostExtra etapas={etapasExtra} />
        </div>
      ) : null}

      {etapas.length > 0 ? (
        <div className="border-border border-t pt-4">
          <CorrenteDoPost
            etapas={etapas}
            caixinhas={caixinhas}
            postId={post.id}
            aprovacoesDoCliente={aprovacoesDoCliente}
            quemSou={quemLe.id}
            ehGestao={quemLe.ehGestor}
          />
        </div>
      ) : null}

      {/* O HISTÓRICO DE APROVAÇÕES (item 17), e ele é o MESMO componente do
          painel da etapa de demanda — as duas telas mostram o registro do mesmo
          motor de aprovação, e dois desenhos divergiriam no que mais importa
          ali: quem decidiu, quando, e com que comentário.

          ELE VEM ANTES DAS VERSÕES e depois da corrente, porque é essa a ordem
          do que se pergunta ao abrir uma peça que voltou: em que pé está a
          produção, o que o cliente decidiu, e só então que arquivo era cada
          versão. E é aqui, no fim, e não ao lado da arte: a thread é conversa
          em curso, o histórico é registro — a decisão do detalhe da Task, onde
          o que encerra alguma coisa fica no fim da página. */}
      {historico.length > 0 ? (
        <div className="border-border border-t pt-4">
          <p className="text-text-muted mb-2 text-xs tracking-wide uppercase">
            Aprovações
          </p>
          <HistoricoDeAprovacoes
            conteudo={{ tipo: "post", id: post.id }}
            rodadas={historico}
          />
        </div>
      ) : null}

      {versoes.length > 0 ? (
        <div className="border-border border-t pt-4">
          <p className="text-text-muted mb-2 text-xs tracking-wide uppercase">
            Versões
          </p>
          <ul className="space-y-1.5">
            {versoes.map((v) => (
              <li key={v.id} className="text-text-secondary text-xs">
                v{v.numero} · {format(parseISO(v.quando.slice(0, 10)), "dd/MM")}{" "}
                · {v.autor ?? "—"}
                {v.arquivos.length > 0 ? (
                  <span className="text-text-muted">
                    {" "}
                    — {v.arquivos.length} slides
                  </span>
                ) : null}
                {v.videoUrl ? (
                  <span className="text-text-muted">
                    {" "}
                    — <Film aria-hidden className="inline size-3" /> vídeo
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          {/* SEM BOTÃO DE REVERTER, nem aqui. Reverter muda o que vai ao ar; o
              caminho é subir a versão nova, que é o que o histórico registra. */}
        </div>
      ) : null}
    </div>
  );
}
