"use client";

import { IconeDaRede } from "@/components/shared/icone-da-rede";
import { SeletorDeRedes } from "@/components/shared/seletor-de-redes";
import { useEffect, useRef, useState, useTransition } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CircleAlert,
  ExternalLink,
  Film,
  Send,
  Eye,
  EyeOff,
  Trash2,
  UserPlus,
  ShieldCheck,
  Hourglass,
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
import { PedirAjusteInterno } from "@/components/shared/area-do-ajuste";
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
  ocultarPost,
  gravarVersao,
  pedirAvalInterno,
  marcarAguardandoMaterial,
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
  /** `abre_social()`: Atendimento, gestão e Social Media acrescentam post ao mês. */
  abreSocial?: boolean;
};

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
  const [pedindoAjuste, setPedindoAjuste] = useState(false);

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
  // O POST EXTRA NÃO ESPERA A FASE: o aval e o envio dele são só dele, e
  // ficam à mão o tempo todo (pedido do usuário).
  const ehExtra = etapas.length === 0;
  const naFaseDeLayout =
    ehExtra ||
    tituloDaVez.includes("layout") ||
    vezDoMes?.campo === "arte";
  const portao = portaoDoPost(etapas, aprovacoesDoCliente);
  const envio = podeEnviarAoCliente(post, quemLe, portao);

  // O QUE FALTA GRAVAR fica acumulado aqui, e não num timer por campo: antes,
  // fechar o painel (ou trocar de post) antes de 600 ms CANCELAVA a gravação
  // e o texto se perdia. Agora o pendente é gravado ao fechar, ao sair da
  // página e quando a pessoa para de digitar.
  const pendente = useRef<Record<string, unknown>>({});
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);

  function gravarPendente(id: string) {
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = null;
    const campos = pendente.current;
    if (Object.keys(campos).length === 0) return;
    pendente.current = {};
    void chamarAcao(() => editarPost(id, campos)).then((r) => {
      if (!r.ok) toast.error(`Não salvou: ${r.error}`);
    });
  }

  useEffect(() => {
    const id = post.id;
    const aoSair = () => gravarPendente(id);
    window.addEventListener("pagehide", aoSair);
    return () => {
      window.removeEventListener("pagehide", aoSair);
      gravarPendente(id);
    };
  }, [post.id]);

  function salvarDepois(campos: Record<string, unknown>) {
    if (!posso) return;
    pendente.current = { ...pendente.current, ...campos };
    if (relogio.current) clearTimeout(relogio.current);
    const id = post.id;
    relogio.current = setTimeout(() => gravarPendente(id), 600);
  }
  useEffect(() => {
    if (tema === post.tema) return;
    salvarDepois({ tema });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tema]);
  useEffect(() => {
    if ((post.legenda ?? "") === legenda) return;
    salvarDepois({ legenda });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legenda]);
  useEffect(() => {
    if ((post.campanha ?? "") === campanha) return;
    salvarDepois({ campanha_rotulo: campanha });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campanha]);
  useEffect(() => {
    if ((post.pauta ?? "") === pauta) return;
    salvarDepois({ pauta });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pauta]);
  useEffect(() => {
    if ((post.copy ?? "") === copy) return;
    salvarDepois({ copy });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [copy]);
  useEffect(() => {
    if ((post.videoUrl ?? "") === videoUrl) return;
    if (videoUrl && !/^https?:\/\//i.test(videoUrl)) return;
    salvarDepois({ video_url: videoUrl || null });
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
                  `${post.clienteId}/${post.id}-video-${Date.now()}.${
                    arquivo.name.split(".").pop() ?? "mp4"
                  }`
                }
                onPronto={gravarVideo}
              />
            ) : null}

            {/* A CAPA DO VÍDEO: a versão leva só a imagem, e o vídeo continua
                o mesmo (o gatilho mantém o caminho quando a versão não traz). */}
            {posso ? (
              <EnviarArquivos
                bucket={BUCKET}
                familias={["imagem"]}
                rotulo={post.arteUrl ? "Trocar a capa" : "Subir a capa"}
                rotuloDoCampo="Escolher a capa do vídeo"
                dica="JPG ou PNG, até 50 MB. Aparece antes do play e no calendário."
                caminho={(arquivo) =>
                  `${post.clienteId}/${post.id}-capa-${Date.now()}.${
                    arquivo.name.split(".").pop() ?? "jpg"
                  }`
                }
                onPronto={gravarArte}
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
            <CarrosselDoEditor
              postId={post.id}
              clienteId={post.clienteId}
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
              <EnviarArquivos
                bucket={BUCKET}
                familias={
                  post.midia === "carrossel" ? ["imagem", "video"] : ["imagem"]
                }
                varios={post.midia === "carrossel"}
                rotulo={
                  post.midia === "carrossel"
                    ? "Subir os slides"
                    : post.arteUrl
                      ? "Trocar a arte"
                      : "Subir a arte"
                }
                rotuloDoCampo="Escolher a arte do post"
                dica={
                  post.midia === "carrossel"
                    ? "Imagens (JPG ou PNG, até 50 MB) e vídeos (MP4, MOV ou WEBM). Dá para misturar."
                    : "JPG ou PNG, até 50 MB."
                }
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

        {ehExtra ? (
          // O EXTRA TEM O CAMINHO DELE, e a tela diz: ele provavelmente não
          // vai junto com o resto do mês, então os dois passos ficam nomeados
          // e separados — primeiro o aval interno, depois o cliente.
          <div className="bg-action-soft rounded-lg px-3 py-2 text-sm">
            <p className="text-action font-bold">Post extra: aval e envio só deste post</p>
            <p className="text-text-secondary text-xs">
              {post.enviadoEm
                ? "Já foi enviado ao cliente."
                : post.avalInterno
                  ? "2 de 2 · O aval interno está dado. Agora é só enviar ao cliente."
                  : post.avalPendenteId
                    ? "1 de 2 · Aguardando o aval interno. Depois dele, enviar ao cliente."
                    : "1 de 2 · Peça o aval interno. Depois dele, enviar ao cliente."}
            </p>
          </div>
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

          {/* AGUARDANDO MATERIAL (0244): o post espera, o mês segue. */}
          <Button
            variant={post.aguardandoMaterial ? "default" : "outline"}
            size="sm"
            disabled={emAcao}
            aria-pressed={post.aguardandoMaterial}
            title={
              post.aguardandoMaterial
                ? "O material chegou? Clique para o post voltar à produção do mês."
                : "Falta material para este post: ele espera e o restante do mês segue."
            }
            onClick={() =>
              iniciar(
                () =>
                  void agir(() =>
                    chamarAcao(() =>
                      marcarAguardandoMaterial(
                        post.id,
                        !post.aguardandoMaterial,
                      ),
                    ),
                  ),
              )
            }
          >
            <Hourglass aria-hidden className="size-4" />
            {post.aguardandoMaterial
              ? "Aguardando material · retomar"
              : "Aguardando material"}
          </Button>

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
                onClick={() => setPedindoAjuste(true)}
              >
                Pedir ajustes
              </Button>
              <PedirAjusteInterno
                aberto={pedindoAjuste}
                aoFechar={() => setPedindoAjuste(false)}
                carregando={emAcao}
                aoEnviar={(motivo, area) => {
                  setPedindoAjuste(false);
                  iniciar(
                    () =>
                      void agir(() =>
                        chamarAcao(() =>
                          solicitarAjustesInterna(
                            post.avalPendenteId!,
                            motivo,
                            area,
                          ),
                        ),
                      ),
                  );
                }}
              />
            </>
          ) : null}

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

          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            disabled={emAcao}
            onClick={async () => {
              await agir(() =>
                chamarAcao(() => ocultarPost(post.id, !post.oculto)),
              );
              if (!post.oculto) aoFechar?.();
            }}
          >
            {post.oculto ? (
              <Eye aria-hidden className="size-4" />
            ) : (
              <EyeOff aria-hidden className="size-4" />
            )}
            {post.oculto ? "Mostrar" : "Ocultar"}
          </Button>

            <ConfirmDialog
              title="Tem certeza que quer excluir este post?"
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
                  className="text-destructive"
                >
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              }
            />

        </div>

        {!portaoDoMesDaVez && !envio.pode && envio.porque ? (
          <p className="bg-warning-soft text-warning flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-semibold">
            <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
            {envio.porque}
          </p>
        ) : null}
      </div>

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
            avalPedido={Boolean(post.avalPendenteId || post.avalInterno)}
            quemSou={quemLe.id}
            ehGestao={quemLe.ehGestor}
          />
        </div>
      ) : null}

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
