"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Link2,
  ChevronDown,
  ChevronRight,
  FileText,
  ImageIcon,
  Loader2,
  Send,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EnviarArquivos } from "@/components/shared/enviar-arquivos";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { chamarAcao } from "@/lib/acoes/cliente";
import { EnvioAoCliente } from "@/components/shared/envio-ao-cliente";
import { HistoricoDeAprovacoes } from "@/components/shared/historico-de-aprovacoes";
import { ImagemAssinada } from "@/components/shared/imagem-assinada";
import { ThreadDeComentarios } from "@/components/portal/thread-de-comentarios";
import type { ComentarioDoConteudo } from "@/lib/dados/conteudo";
import {
  doEntregavel,
  type EnvioEscolhido,
  type RodadaDoHistorico,
} from "@/lib/aprovacoes/conteudo";
import type { VersaoDoConteudo } from "@/lib/dados/conteudo";
import {
  podeEnviarPecaAoCliente,
  podePedirAnalise,
  type AnaliseDaPeca,
  type EntregavelDoPortal,
  type NoDaArvore,
  ehKV,
} from "@/lib/dominio/campanhas";
import { cn } from "@/lib/utils";

import {
  enviarEntregavelAoCliente,
  pedirAnaliseDoEntregavel,
  gravarVersaoDoEntregavel,
  apagarEntregavel,
  mudarVisibilidadeDaPeca,
  salvarDefesaDaPeca,
} from "../../acoes-de-campanha";

const BUCKET = "campanhas-arquivos";

/** O que o navegador desenha. A mesma pergunta que `imagem_do_arquivo()` faz. */
const EH_IMAGEM = /\.(png|jpe?g|gif|webp|avif)$/i;
const EH_VIDEO = /\.(mp4|mov|webm|m4v)$/i;

export function ArvoreDeProducao({
  clienteId,
  arvore,
  miniaturas,
  versoes,
  assinadas,
  analise,
  historico,
  comentarios,
  nomeDaEmpresa,
  agora,
  pecaAberta,
  ehGestao,
}: {
  clienteId: string;
  arvore: NoDaArvore[];
  miniaturas: Record<string, string>;
  versoes: Record<string, VersaoDoConteudo[]>;
  assinadas: Record<string, string>;
  /** O estado do aval interno de cada peça. A chave é o id dela. */
  analise: Record<string, AnaliseDaPeca>;
  historico: Record<string, RodadaDoHistorico[]>;
  /** A conversa com o cliente, por peça. Peça sem conversa não tem chave. */
  comentarios: Record<string, ComentarioDoConteudo[]>;
  nomeDaEmpresa: string;
  /** O "agora" do servidor, para a thread não divergir na hidratação. */
  agora: string;
  /** A peça que o link pediu aberta (`?peca=`), vinda do sino ou do Início. */
  pecaAberta: string | null;
  /** Quem envia ao cliente é `is_gestor()`, e o botão segue a mesma pergunta. */
  ehGestao: boolean;
}) {
  const [aberto, setAberto] = useState<string | null>(pecaAberta);

  /** O cartão de uma peça, com o estado de aberto que a lista guarda. */
  const cartao = (item: EntregavelDoPortal) => (
    <Peca
      item={item}
      clienteId={clienteId}
      miniatura={miniaturas[item.id] || null}
      versoes={versoes[item.id] ?? []}
      assinadas={assinadas}
      aberto={aberto === item.id}
      aoAbrir={() => setAberto((atual) => (atual === item.id ? null : item.id))}
      analise={analise[item.id] ?? { pendente: false, aprovado: false }}
      historico={historico[item.id] ?? []}
      comentarios={comentarios[item.id] ?? []}
      nomeDaEmpresa={nomeDaEmpresa}
      agora={agora}
      ehGestao={ehGestao}
    />
  );

  return (
    <div className="space-y-6">
      <AcoesEmLote
        arvore={arvore}
        versoes={versoes}
        analise={analise}
        ehGestao={ehGestao}
      />
      {arvore.map((no) => (
        <section key={no.item.id} className="space-y-2">
          {no.filhos.length > 0 ? (
            <>
              {/* O GRUPO NÃO RECEBE ARQUIVO, e é a regra da casa: quem tem
                  filho para de ser unidade de trabalho. A peça é o sub-item,
                  e um upload no grupo criaria uma entrega que não é de
                  ninguém e que nenhuma conta enxerga. */}
              <h3 className="text-text-secondary flex items-baseline justify-between gap-2 pl-3 text-[11px] font-bold tracking-wider uppercase">
                {no.item.nome}
                <span className="text-text-muted tabular-nums">
                  {no.filhos.length} {no.filhos.length === 1 ? "peça" : "peças"}
                </span>
              </h3>

              <ul className="border-border space-y-2 border-l-2 pl-3">
                {(versoes[no.item.id] ?? []).length > 0 ? (
                  <li className="bg-surface-card rounded-card shadow-cartao border p-4">
                    {cartao(no.item)}
                  </li>
                ) : null}
                {no.filhos.map((filho: EntregavelDoPortal) => (
                  <li
                    key={filho.id}
                    className="bg-surface-card rounded-card shadow-cartao border p-4"
                  >
                    {cartao(filho)}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="bg-surface-card rounded-card shadow-cartao border p-4">
              {cartao(no.item)}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

/**
 * TUDO DE UMA VEZ (pedido do usuário): o aval interno e o envio ao cliente de
 * todas as peças que já podem, com as mesmas actions de cada peça — a regra de
 * quem pode continua sendo a da peça, e o banco recusa o resto.
 */
function AcoesEmLote({
  arvore,
  versoes,
  analise,
  ehGestao,
}: {
  arvore: NoDaArvore[];
  versoes: Record<string, VersaoDoConteudo[]>;
  analise: Record<string, AnaliseDaPeca>;
  ehGestao: boolean;
}) {
  const router = useRouter();
  const [rodando, iniciar] = useTransition();
  const [enviando, setEnviando] = useState(false);

  // AS PEÇAS: os filhos, e o grupo só quando ele mesmo tem versão.
  const pecas: EntregavelDoPortal[] = arvore.flatMap((no) =>
    no.filhos.length > 0
      ? [
          ...((versoes[no.item.id] ?? []).length > 0 ? [no.item] : []),
          ...no.filhos,
        ]
      : [no.item],
  );
  const estado = (p: EntregavelDoPortal) =>
    analise[p.id] ?? { pendente: false, aprovado: false };
  const aberta = (p: EntregavelDoPortal) =>
    p.status !== "aprovado" && p.status !== "em_aprovacao";

  const paraAval = pecas.filter(
    (p) => aberta(p) && podePedirAnalise(p, estado(p)).pode,
  );
  const paraEnvio = pecas.filter(
    (p) => aberta(p) && podeEnviarPecaAoCliente(p, estado(p)).pode,
  );

  if (paraAval.length === 0 && (paraEnvio.length === 0 || !ehGestao)) {
    return null;
  }

  function avisar(certas: number, erros: string[], oQue: string) {
    if (certas > 0)
      toast.success(`${certas} ${certas === 1 ? "peça" : "peças"}: ${oQue}.`);
    if (erros.length > 0) {
      toast.error(
        `${erros.length} ${erros.length === 1 ? "peça não foi" : "peças não foram"}: ${erros[0]}`,
      );
    }
    router.refresh();
  }

  function pedirTudo() {
    iniciar(async () => {
      let certas = 0;
      const erros: string[] = [];
      for (const p of paraAval) {
        const r = await chamarAcao(() => pedirAnaliseDoEntregavel(p.id));
        if (r.ok) certas++;
        else erros.push(`${p.nome} — ${r.error}`);
      }
      avisar(certas, erros, "aval interno pedido");
    });
  }

  async function enviarTudo(escolhido: EnvioEscolhido) {
    let certas = 0;
    const erros: string[] = [];
    for (const p of paraEnvio) {
      const r = await chamarAcao(() =>
        enviarEntregavelAoCliente(p.id, escolhido),
      );
      if (r.ok) certas++;
      else erros.push(`${p.nome} — ${r.error}`);
    }
    avisar(certas, erros, "enviado ao cliente");
    return certas > 0;
  }

  return (
    <div className="bg-surface-card rounded-card shadow-cartao flex flex-wrap items-center gap-2 border p-3">
      <span className="text-text-secondary mr-auto text-sm">
        Tudo de uma vez
      </span>
      {paraAval.length > 0 ? (
        <Button
          variant="outline"
          size="sm"
          onClick={pedirTudo}
          disabled={rodando}
        >
          {rodando ? (
            <Loader2 className="animate-spin" />
          ) : (
            <ShieldCheck aria-hidden />
          )}
          Pedir aval interno de {paraAval.length}{" "}
          {paraAval.length === 1 ? "peça" : "peças"}
        </Button>
      ) : null}
      {ehGestao && paraEnvio.length > 0 ? (
        <Button size="sm" onClick={() => setEnviando(true)} disabled={rodando}>
          <Send aria-hidden />
          Enviar {paraEnvio.length} {paraEnvio.length === 1 ? "peça" : "peças"}{" "}
          ao cliente
        </Button>
      ) : null}
      {paraEnvio.length > 0 ? (
        <EnvioAoCliente
          conteudo={doEntregavel(paraEnvio[0].id)}
          aberto={enviando}
          aoFechar={() => setEnviando(false)}
          titulo={`Enviar ${paraEnvio.length} ${paraEnvio.length === 1 ? "peça" : "peças"} ao cliente`}
          oQueE="As peças"
          aoEnviar={enviarTudo}
        />
      ) : null}
    </div>
  );
}

function Peca({
  item,
  clienteId,
  miniatura,
  versoes,
  assinadas,
  aberto,
  aoAbrir,
  analise,
  historico,
  comentarios,
  nomeDaEmpresa,
  agora,
  ehGestao,
}: {
  item: EntregavelDoPortal;
  clienteId: string;
  miniatura: string | null;
  versoes: VersaoDoConteudo[];
  assinadas: Record<string, string>;
  aberto: boolean;
  aoAbrir: () => void;
  analise: AnaliseDaPeca;
  historico: RodadaDoHistorico[];
  comentarios: ComentarioDoConteudo[];
  nomeDaEmpresa: string;
  agora: string;
  ehGestao: boolean;
}) {
  const router = useRouter();
  // AS IMAGENS DA VERSÃO ATUAL, para a conversa abrir a arte com os pontos que
  // o cliente marcou (0164). A versão mais nova é a de maior número.
  const versaoMaisNova = [...versoes].sort((a, b) => b.numero - a.numero)[0];
  const caminhosDaAtual = versaoMaisNova
    ? versaoMaisNova.arquivos.length > 0
      ? versaoMaisNova.arquivos
      : versaoMaisNova.arteUrl
        ? [versaoMaisNova.arteUrl]
        : []
    : [];
  const artesDaVersaoAtual = caminhosDaAtual.map(
    (url) => assinadas[url] ?? (/^https?:/i.test(url) ? url : null),
  );
  const podeAnalise = podePedirAnalise(item, analise);
  const podeEnviar = podeEnviarPecaAoCliente(item, analise);
  // QUEM CHEGA POR UM AVISO (`?peca=`) CAI NA CONVERSA DESTA PEÇA, e não no
  // topo da campanha: a tela rola até a arte e os comentários dela.
  const conversa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    if (!window.location.search.includes(item.id)) return;
    conversa.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    // Só na chegada: abrir e fechar a peça depois não deve rolar a tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [notas, setNotas] = useState("");
  // ENTREGA POR LINK (pedido do usuário): uma planilha, um documento do
  // Drive. O endereço vira o "arquivo" da versão.
  const [link, setLink] = useState("");
  const [colandoLink, setColandoLink] = useState(false);
  const [defesa, setDefesa] = useState(item.descricao ?? "");
  const [salvandoDefesa, iniciarDefesa] = useTransition();
  const [mudandoVisibilidade, iniciarVisibilidade] = useTransition();
  const [enviandoAoCliente, setEnviandoAoCliente] = useState(false);
  const [enviando, enviar] = useTransition();

  const jaFoi = Boolean(item.enviadoEm);

  async function gravar(subidos: { url: string; nome: string }[]) {
    const r = await chamarAcao(() =>
      gravarVersaoDoEntregavel(item.id, { arquivos: subidos, notas }),
    );
    if (r.ok) {
      toast.success(r.mensagem);
      setNotas("");
      router.refresh();
    } else {
      toast.error(r.error);
    }
  }

  function mandarParaAnalise() {
    enviar(async () => {
      const r = await chamarAcao(() => pedirAnaliseDoEntregavel(item.id));
      if (r.ok) {
        toast.success(r.mensagem);
        router.refresh();
      } else {
        toast.error(r.error);
      }
    });
  }

  // O ENVIO AO CLIENTE PASSOU A PEDIR QUEM RECEBE (0128), então ele deixou de
  // ser um clique direto e virou o modal compartilhado — o mesmo da etapa de
  // demanda, do post e da fila de aprovações internas.
  async function mandar(escolhido: EnvioEscolhido) {
    const r = await chamarAcao(() =>
      enviarEntregavelAoCliente(item.id, escolhido),
    );
    if (r.ok) {
      toast.success(r.mensagem);
      router.refresh();
    } else {
      toast.error(r.error);
    }
    return r.ok;
  }

  return (
    <div>
      <button
        type="button"
        onClick={aoAbrir}
        aria-expanded={aberto}
        className="flex w-full items-center gap-3 text-left"
      >
        {aberto ? (
          <ChevronDown
            aria-hidden
            className="text-text-muted size-4 shrink-0"
          />
        ) : (
          <ChevronRight
            aria-hidden
            className="text-text-muted size-4 shrink-0"
          />
        )}

        {miniatura && EH_VIDEO.test(miniatura.split("?")[0]) ? (
          <video
            src={miniatura}
            muted
            preload="metadata"
            className="size-10 shrink-0 rounded-md border object-cover"
          />
        ) : miniatura ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={miniatura}
            alt=""
            className="size-10 shrink-0 rounded-md border object-cover"
          />
        ) : (
          <span className="border-border bg-muted text-text-muted flex size-10 shrink-0 items-center justify-center rounded-md border border-dashed">
            {item.arquivoNome ? (
              <FileText aria-hidden className="size-4" />
            ) : (
              <ImageIcon aria-hidden className="size-4" />
            )}
          </span>
        )}

        <StatusBadge status={item.status} />

        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">
            {item.nome}
            {item.tipoNome ? (
              <span className="bg-muted text-text-secondary ml-2 rounded-full px-2 py-0.5 text-[11px] font-medium">
                {item.tipoNome}
              </span>
            ) : null}
          </span>
          {/* A LINHA FECHADA DIZ QUE A PEÇA VOLTOU, senão quem produz abre
              as quinze uma a uma para descobrir qual é a dele. É a regra da
              contagem no cabeçalho do grupo dobrável: o que está recolhido
              continua dizendo o que tem dentro. */}
          <span className="text-text-muted block truncate text-sm">
            {item.versaoAtual > 1 ? `v${item.versaoAtual}` : "v1"}
            {item.arquivoNome ? ` · ${item.arquivoNome}` : " · sem arquivo"}
            {jaFoi ? " · já foi ao cliente" : ""}
            {analise.ajuste ? (
              <span className="text-warning font-semibold">
                {analise.ajuste.recusada
                  ? " · recusada no aval interno"
                  : " · ajustes pedidos"}
              </span>
            ) : analise.pendente ? (
              " · no aval interno"
            ) : (
              ""
            )}
          </span>
        </span>
      </button>

      {aberto ? (
        <div className="mt-3 space-y-4 border-t pt-3">
          {/* A DEFESA DO KV só existe quando a peça é um KV — quem decide é o
              nome dela, por `ehKV()`. O cliente lê este texto no portal, junto
              com a peça, e a frase embaixo do campo diz isso antes de alguém
              escrever. */}
          {/* O CLIENTE VÊ ESTA PEÇA? (0162) Ligado por padrão; desligar a tira
              do portal inteiro, mesmo depois de enviada. */}
          <label className="flex items-center gap-2.5 text-sm">
            <Switch
              checked={item.visivelNoPortal !== false}
              disabled={mudandoVisibilidade}
              onCheckedChange={(visivel) =>
                iniciarVisibilidade(async () => {
                  const r = await chamarAcao(() =>
                    mudarVisibilidadeDaPeca(item.id, visivel),
                  );
                  if (!r.ok) toast.error(r.error);
                  else {
                    toast.success(r.mensagem);
                    router.refresh();
                  }
                })
              }
            />
            Visível para o cliente no portal
          </label>

          {/* APAGAR A PEÇA (pedido do usuário): para o item que não faz parte
              da campanha. Some daqui e da task (0254). */}
          <ConfirmDialog
            title={`Apagar "${item.nome}"?`}
            description="A peça sai da campanha e a etapa dela sai da task, com os arquivos e o histórico. Não tem volta."
            confirmLabel="Apagar peça"
            destructive
            onConfirm={async () => {
              const r = await chamarAcao(() => apagarEntregavel(item.id));
              if (!r.ok) toast.error(r.error);
              else {
                toast.success(r.mensagem);
                router.refresh();
              }
            }}
            trigger={
              <Button variant="outline" size="sm" className="text-destructive">
                Apagar peça
              </Button>
            }
          />

          {ehKV(item.nome) ? (
            <div className="space-y-1.5">
              <Label htmlFor={`defesa-${item.id}`}>Defesa do KV</Label>
              <Textarea
                id={`defesa-${item.id}`}
                value={defesa}
                onChange={(e) => setDefesa(e.target.value)}
                placeholder="Por que este caminho: o conceito, as escolhas de cor e de tipografia."
                rows={4}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-text-muted text-xs">
                  O cliente lê a defesa no portal, junto com o KV.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={salvandoDefesa || defesa === (item.descricao ?? "")}
                  onClick={() =>
                    iniciarDefesa(async () => {
                      const r = await chamarAcao(() =>
                        salvarDefesaDaPeca(item.id, defesa),
                      );
                      if (!r.ok) {
                        toast.error(r.error);
                        return;
                      }
                      toast.success(r.mensagem);
                      router.refresh();
                    })
                  }
                >
                  Salvar defesa
                </Button>
              </div>
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor={`notas-${item.id}`}>O que mudou nesta versão</Label>
            <Textarea
              id={`notas-${item.id}`}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ajustei o logo no rodapé e troquei a foto do topo."
              rows={2}
            />
            {/* A JUSTIFICATIVA VIAJA COM A VERSÃO, e por isso o campo fica
                ACIMA do botão de subir: escrita depois, ela seria de uma
                versão que já está gravada — e o histórico diria que a v3
                mudou o que na verdade mudou na v4. */}
            <p className="text-text-muted text-sm">
              Fica no histórico, junto dos arquivos desta versão. O cliente lê.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <EnviarArquivos
              bucket={BUCKET}
              familias={["imagem", "documento", "criacao", "video", "outro"]}
              varios
              rotulo={
                versoes.length === 0 ? "Subir os arquivos" : "Subir nova versão"
              }
              rotuloDoCampo="Escolher os arquivos desta entrega"
              caminho={(arquivo, i) =>
                `${clienteId}/entregaveis/${item.id}-${Date.now()}-${i}.${
                  arquivo.name.split(".").pop() ?? "bin"
                }`
              }
              onPronto={gravar}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setColandoLink((v) => !v)}
            >
              <Link2 aria-hidden className="size-4" />
              Entregar por link
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={enviando || !podeAnalise.pode}
              onClick={mandarParaAnalise}
            >
              {enviando ? (
                <Loader2 aria-hidden className="size-4 animate-spin" />
              ) : (
                <ShieldCheck aria-hidden className="size-4" />
              )}
              {analise.aprovado
                ? "Pedir aval interno de novo"
                : "Pedir aval interno"}
            </Button>

            {ehGestao ? (
              <Button
                size="sm"
                disabled={enviando || !podeEnviar.pode}
                onClick={() => setEnviandoAoCliente(true)}
              >
                {enviando ? (
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                ) : (
                  <Send aria-hidden className="size-4" />
                )}
                {jaFoi ? "Enviar nova versão ao cliente" : "Enviar ao cliente"}
              </Button>
            ) : null}
          </div>

          {colandoLink ? (
            <div className="flex flex-wrap gap-2">
              <Input
                aria-label="Link da entrega"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://docs.google.com/…"
                className="min-w-0 flex-1"
              />
              <Button
                size="sm"
                disabled={!/^https?:\/\/\S+$/.test(link.trim())}
                onClick={async () => {
                  const url = link.trim();
                  await gravar([{ url, nome: url }]);
                  setLink("");
                  setColandoLink(false);
                }}
              >
                Gravar o link
              </Button>
            </div>
          ) : null}

          {analise.pendente ? (
            <p className="bg-blue-soft text-blue-strong rounded-lg px-3 py-2 text-sm">
              Na fila de aval interno da gestão — v{item.versaoAtual}.
            </p>
          ) : analise.ajuste ? (
            <div className="bg-warning-soft text-warning space-y-1 rounded-lg px-3 py-2 text-sm">
              <p className="font-semibold">
                {analise.ajuste.recusada
                  ? `A gestão recusou a v${item.versaoAtual}`
                  : `A gestão pediu ajustes na v${item.versaoAtual}`}
                {analise.ajuste.quando ? (
                  <span className="font-normal tabular-nums">
                    {" · "}
                    {new Date(analise.ajuste.quando).toLocaleDateString(
                      "pt-BR",
                    )}
                  </span>
                ) : null}
              </p>
              {/* `whitespace-pre-line` porque o recado é digitado numa
                  textarea: sem ele, três linhas de pedido viram um parágrafo
                  corrido e a lista de ajustes deixa de ser uma lista. */}
              {analise.ajuste.comentario ? (
                <p className="whitespace-pre-line">
                  {analise.ajuste.comentario}
                </p>
              ) : null}
              <p>{podeAnalise.porque}</p>
            </div>
          ) : (ehGestao ? podeEnviar.porque : podeAnalise.porque) ? (
            <p className="bg-warning-soft text-warning rounded-lg px-3 py-2 text-sm">
              {ehGestao ? podeEnviar.porque : podeAnalise.porque}
            </p>
          ) : null}

          <Historico versoes={versoes} assinadas={assinadas} />

          {historico.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-text-muted text-xs tracking-wide uppercase">
                Aprovações
              </p>
              <HistoricoDeAprovacoes
                conteudo={doEntregavel(item.id)}
                rodadas={historico}
              />
            </div>
          ) : null}

          {jaFoi || comentarios.length > 0 ? (
            <div ref={conversa} className="scroll-mt-24 space-y-4">
              {/* A ARTE AO LADO DA CONVERSA. Pedido do usuário: o aviso de
                  comentário tem de abrir "no comentário do cliente, mostrando
                  a arte referente" — numa campanha de muitas peças, a linha
                  aberta lá embaixo não bastava para saber do que se falava. */}
              {artesDaVersaoAtual[0] ? (
                <div className="bg-muted relative flex justify-center rounded-xl border p-3">
                  <ImagemAssinada
                    emFluxo
                    src={artesDaVersaoAtual[0]}
                    alt={`A arte de ${item.nome}`}
                    className="max-h-80 max-w-full rounded-md"
                  />
                </div>
              ) : null}
              <ThreadDeComentarios
                conteudo={doEntregavel(item.id)}
                comentarios={comentarios}
                agora={agora}
                nomeDaEmpresa={nomeDaEmpresa}
                artes={artesDaVersaoAtual}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      <EnvioAoCliente
        conteudo={doEntregavel(item.id)}
        aberto={enviandoAoCliente}
        aoFechar={() => setEnviandoAoCliente(false)}
        titulo={jaFoi ? "Enviar nova versão ao cliente" : "Enviar ao cliente"}
        oQueE="A peça"
        aoEnviar={mandar}
      />
    </div>
  );
}

function Historico({
  versoes,
  assinadas,
}: {
  versoes: VersaoDoConteudo[];
  assinadas: Record<string, string>;
}) {
  if (versoes.length === 0) {
    return (
      <p className="text-text-muted rounded-lg border border-dashed p-3 text-sm">
        Nenhum arquivo ainda. A primeira subida vira a v1.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <h4 className="text-text-primary text-sm font-semibold">Versões</h4>
      <ul className="space-y-2">
        {versoes.map((versao, i) => (
          <li
            key={versao.id}
            className={cn(
              "rounded-lg border p-3",
              i === 0 ? "border-accent-strong" : "border-border",
            )}
          >
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-medium">v{versao.numero}</span>
              {i === 0 ? (
                <span className="text-accent-strong text-xs">atual</span>
              ) : null}
              {versao.quem ? (
                <span className="text-text-muted">{versao.quem}</span>
              ) : null}
              <span className="text-text-muted text-xs tabular-nums">
                {new Date(versao.quando).toLocaleDateString("pt-BR")}
              </span>
            </p>

            {versao.notas ? (
              <p className="mt-1 text-sm">{versao.notas}</p>
            ) : null}

            <ArquivosDaVersao versao={versao} assinadas={assinadas} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ArquivosDaVersao({
  versao,
  assinadas,
}: {
  versao: VersaoDoConteudo;
  assinadas: Record<string, string>;
}) {
  const imagens = versao.arquivos.filter((url) => EH_IMAGEM.test(url));
  // O VÍDEO TOCA NA PRÓPRIA PEÇA (pedido do usuário), e não vira link.
  const videos = versao.arquivos.filter((url) => EH_VIDEO.test(url));
  const outros = versao.arquivos.filter(
    (url) => !EH_IMAGEM.test(url) && !EH_VIDEO.test(url),
  );

  if (versao.arquivos.length === 0 && !versao.arteUrl) return null;

  return (
    <div className="mt-2 space-y-2">
      {imagens.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {imagens.map((url) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={url}
              src={assinadas[url] ?? url}
              alt=""
              className="size-14 rounded-md border object-cover"
            />
          ))}
        </div>
      ) : null}

      {videos.map((url) => (
        <video
          key={url}
          src={assinadas[url] ?? url}
          controls
          preload="metadata"
          className="max-h-80 max-w-full rounded-md border"
        />
      ))}

      {outros.map((url) => (
        <a
          key={url}
          href={assinadas[url] ?? url}
          target="_blank"
          rel="noreferrer"
          className="text-accent-strong flex items-center gap-1.5 text-sm hover:underline"
        >
          <FileText aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">
            {/^https?:\/\//i.test(url)
              ? `Abrir o link (${new URL(url).hostname})`
              : url.split("/").pop()}
          </span>
        </a>
      ))}
    </div>
  );
}
