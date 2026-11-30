"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatDistanceToNowStrict, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ExternalLink, Paperclip, Send, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { BotaoDeDecisao } from "@/components/shared/botao-de-decisao";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { chamarAcao } from "@/lib/acoes/cliente";
import { EnvioAoCliente } from "@/components/shared/envio-ao-cliente";
import type { EnvioEscolhido } from "@/lib/aprovacoes/conteudo";
import { ROTULO_DA_APROVACAO } from "@/lib/tasks/state-machine";
import type { FilaDeAprovacoes, ItemDaFila } from "@/lib/dados/aprovacoes";

import {
  aprovarInterna,
  enviarParaCliente,
  solicitarAjustesInterna,
} from "../acoes-de-aprovacao";
import { enviarAoCliente } from "../../social-media/acoes";
import { enviarEntregavelAoCliente } from "../../aprovacoes/acoes-de-campanha";

/**
 * O que cada linha da fila É.
 *
 * Mapa e não um ternário aninhado: são três tipos desde que a peça de campanha
 * entrou, e o quarto — se existir — se acrescenta aqui em vez de em três
 * lugares. É a decisão de `ICONE_DA_AREA`, que tinha três cópias e duas já
 * divergidas.
 */
const ROTULO_DO_TIPO: Record<ItemDaFila["tipo"], string> = {
  subtask: "Etapa",
  post: "Post",
  deliverable: "Peça de campanha",
};

/**
 * A fila do Desenvolvedor.
 *
 * Ordenada por tempo de espera, porque é a fila justa: o que está parado há
 * mais tempo aparece primeiro, e nada some no fim da lista.
 *
 * **Todo item aparece com os botões**, inclusive o que está no nome de quem
 * olha: a 0029 tirou a trava de autoaprovação e a 0060 tirou a de envio, as
 * duas aqui e no banco. Quem chega nesta fila é gestão, e gestão decide.
 *
 * ---------------------------------------------------------------------------
 * **A FILA TEM DOIS TIPOS: etapa de demanda e POST.** O post entrou porque
 * não saía de lugar nenhum — `pedirAvalInterno()` abria a rodada e nada no
 * produto conseguia decidi-la, então ele ficava parado antes do cliente para
 * sempre. O banco já aceitava desde a 0033; faltava a tela ler.
 *
 * **O selo diz qual é qual**, e não é enfeite: os dois têm botões iguais e
 * consequências diferentes — a etapa que só pede aval interno CONCLUI ao ser
 * aprovada, o post nunca conclui, ele passa para "prontas para enviar". Sem o
 * selo, a mesma linha significaria duas coisas.
 * ---------------------------------------------------------------------------
 */
export function Fila({ fila }: { fila: FilaDeAprovacoes }) {
  if (fila.esperando.length === 0 && fila.prontasParaOCliente.length === 0) {
    return (
      <EmptyState
        icon={Send}
        title="Fila vazia"
        description="Nenhuma entrega esperando validação. Quando alguém pedir o aval interno de uma etapa ou de um post, ele aparece aqui."
      />
    );
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-semibold">Esperando decisão</h2>
          <span className="text-muted-foreground text-xs tabular-nums">
            {fila.esperando.length}
          </span>
        </div>

        {fila.esperando.length === 0 ? (
          <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
            Nada esperando você agora.
          </p>
        ) : (
          <ul className="space-y-2">
            {fila.esperando.map((item) => (
              <ItemEsperando key={item.rodadaId} item={item} />
            ))}
          </ul>
        )}
      </section>

      {fila.prontasParaOCliente.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-semibold">
              Prontas para enviar ao cliente
            </h2>
            <span className="text-muted-foreground text-xs tabular-nums">
              {fila.prontasParaOCliente.length}
            </span>
          </div>
          <ul className="space-y-2">
            {fila.prontasParaOCliente.map((item) => (
              <ItemProntaParaOCliente
                key={`${item.tipo}:${item.contentId}`}
                item={item}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/**
 * A CAIXA INTEIRA ABRE O MATERIAL — pedido do usuário: clicar na caixa branca
 * não fazia nada, só o título era link. O clique num botão, link, campo ou
 * dentro de um diálogo continua sendo só dele.
 */
function abrirPelaCaixa(
  evento: React.MouseEvent<HTMLElement>,
  rota: string,
  router: { push: (rota: string) => void },
) {
  const alvo = evento.target as HTMLElement;
  if (
    alvo.closest(
      'a, button, input, textarea, select, label, [role="dialog"], [role="menu"], [role="listbox"]',
    )
  )
    return;
  if (!evento.currentTarget.contains(alvo)) return;
  if (window.getSelection()?.toString()) return;
  router.push(rota);
}

function Cabecalho({ item }: { item: ItemDaFila }) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        {item.cliente ? <Badge variant="outline">{item.cliente}</Badge> : null}
        <Link
          href={item.rota}
          className="hover:text-accent-strong text-sm font-medium"
        >
          {item.titulo}
        </Link>
        {/* DE QUE TIPO É ESTA LINHA. Os botões são os mesmos e o que acontece
            depois não: a etapa de aval interno conclui, o post segue para o
            envio, e a peça de campanha libera o "Enviar ao cliente" da tela da
            campanha. Sem o selo, a mesma linha significaria três coisas. */}
        <Badge variant={item.tipo === "subtask" ? "secondary" : "default"}>
          {ROTULO_DO_TIPO[item.tipo]}
        </Badge>
        <Badge variant="secondary">Rodada {item.numeroRodada}</Badge>
        <Badge variant="secondary">
          {ROTULO_DA_APROVACAO[item.tipoAprovacao]}
        </Badge>
      </div>

      <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
        <span>{item.contexto}</span>
        {item.responsavel ? (
          <span className="inline-flex items-center gap-1.5">
            <UserAvatar
              name={item.responsavel.nome}
              src={item.responsavel.avatar_url}
              size="sm"
            />
            {item.responsavel.nome}
          </span>
        ) : null}
        <span>
          espera há{" "}
          {formatDistanceToNowStrict(parseISO(item.desde), {
            locale: ptBR,
            addSuffix: false,
          })}
        </span>
        {/* O ATRASO É CONTRA O PRAZO DESTA CONTA (migration 0064), e é por isso
            que ele é um selo e não uma cor no texto do tempo: duas linhas com
            "espera há 4 dias" podem estar uma em dia e outra atrasada, porque as
            duas contas combinaram prazos diferentes. Sem o selo, a pessoa
            compararia os dois números e concluiria que a tela está errada.

            Par nomeado, nunca opacidade — e a palavra vai escrita, porque cor
            não pode ser o único sinal. */}
        {item.atrasada ? (
          <span className="bg-warning-soft text-warning inline-flex items-center gap-1 rounded-md px-1.5 py-0.5">
            <TriangleAlert aria-hidden className="size-3" />
            passou do prazo desta conta
          </span>
        ) : null}
      </p>

      {/* O MATERIAL PARA OLHAR ANTES DE DECIDIR. Aprovar sem ver é o que o
          Sprint 12 evitou ao pôr a arte antes dos botões no portal, e um
          "Aprovar" numa linha sem nada para abrir convida ao mesmo erro do
          lado de cá. */}
      {item.anexos.length > 0 ? (
        /* `items-start` porque o item COM observação fica mais alto que os
           outros: sem ele, um anexo com nota esticaria os três vizinhos. */
        <ul className="flex flex-wrap items-start gap-2 pt-1">
          {item.anexos.map((anexo) => (
            /* A NOTA MORA DENTRO DO `<li>`, que já é a unidade de quebra da
               fileira — então o anexo que tem uma fica mais alto e os outros
               continuam exatamente como antes. Repetir o nome do arquivo numa
               lista separada embaixo diria duas vezes a mesma coisa; e um
               `title` não existe para quem usa toque, que é a razão pela qual
               o motivo da recusa da nota fiscal saiu do `title` também. */
            <li key={anexo.id} className="max-w-xs space-y-0.5">
              <a
                href={anexo.url}
                target="_blank"
                rel="noreferrer"
                className="text-muted-foreground hover:text-accent-strong border-input bg-card inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs"
              >
                <Paperclip className="size-3" aria-hidden />
                {anexo.nome}
                <ExternalLink className="size-3" aria-hidden />
              </a>
              {anexo.observacao ? (
                <p className="text-text-secondary text-xs break-words">
                  {anexo.observacao}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground pt-1 text-xs italic">
          {item.tipo === "post"
            ? "Sem arte ainda — abra o post antes de decidir."
            : item.tipo === "deliverable"
              ? "Sem arquivo ainda — abra a campanha antes de decidir."
              : "Sem arquivo anexado."}
        </p>
      )}
    </div>
  );
}

function ItemEsperando({ item }: { item: ItemDaFila }) {
  const router = useRouter();
  const [executando, iniciar] = useTransition();
  const [pedindoMotivo, setPedindoMotivo] = useState(false);
  const [motivo, setMotivo] = useState("");

  return (
    <li
      onClick={(e) => abrirPelaCaixa(e, item.rota, router)}
      className="bg-card hover:border-input flex cursor-pointer flex-wrap items-start justify-between gap-3 rounded-lg border p-3"
    >
      <Cabecalho item={item} />

      {/* Quem chega nesta fila é gestão, e desde a migration 0029 a gestão
          decide qualquer rodada — inclusive a da etapa que está no próprio
          nome. Não há mais motivo para desligar botão nenhum aqui. */}
      {/* AS DUAS DECISÕES GANHARAM COR E ÍCONE, e até aqui nenhuma das duas
          tinha nem uma nem outro: eram a pílula preta e um `outline`, sem
          glifo nenhum, na tela em que a gestão decide o material da agência
          inteira. O argumento está em `lib/aprovacoes/decisoes.ts`. */}
      <div className="flex shrink-0 gap-2">
        <BotaoDeDecisao
          decisao="ajustar"
          size="sm"
          disabled={executando}
          onClick={() => {
            setMotivo("");
            setPedindoMotivo(true);
          }}
        />
        <BotaoDeDecisao
          decisao="aprovar"
          size="sm"
          carregando={executando}
          onClick={() =>
            iniciar(async () => {
              if (!item.rodadaId) return;
              const resultado = await chamarAcao(() =>
                aprovarInterna(item.rodadaId!),
              );
              if (!resultado.ok) toast.error(resultado.error);
              else {
                toast.success(resultado.mensagem);
                router.refresh();
              }
            })
          }
        />
      </div>

      <Dialog
        open={pedindoMotivo}
        onOpenChange={(aberto) => !aberto && setPedindoMotivo(false)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>O que precisa ser ajustado?</DialogTitle>
            <DialogDescription>
              Vai junto com a rodada, para quem produziu. É o que ele vai ler
              para saber o que refazer.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            autoFocus
            rows={4}
            value={motivo}
            onChange={(evento) => setMotivo(evento.target.value)}
            placeholder="Trocar a cor do fundo para o azul da marca."
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPedindoMotivo(false)}>
              Cancelar
            </Button>
            <BotaoDeDecisao
              decisao="ajustar"
              rotulo="Enviar pedido"
              carregando={executando}
              disabled={motivo.trim().length === 0}
              onClick={() =>
                iniciar(async () => {
                  if (!item.rodadaId) return;
                  const resultado = await chamarAcao(() =>
                    solicitarAjustesInterna(item.rodadaId!, motivo),
                  );
                  if (!resultado.ok) toast.error(resultado.error);
                  else {
                    toast.success(resultado.mensagem);
                    setPedindoMotivo(false);
                    router.refresh();
                  }
                })
              }
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}

function ItemProntaParaOCliente({ item }: { item: ItemDaFila }) {
  const router = useRouter();
  // O ENVIO PASSOU A PEDIR QUEM RECEBE (0128), então o clique abre o modal
  // compartilhado em vez de gravar. É o MESMO diálogo das outras três telas —
  // e era aqui que uma quarta cópia divergiria, porque esta é a menos relida.
  const [enviando, setEnviando] = useState(false);

  async function mandar(escolhido: EnvioEscolhido) {
    // CADA TIPO TEM A SUA AÇÃO DE ENVIO, e não dá para unificar:
    // no post, enviar É abrir a rodada de cliente e o carimbo
    // `enviado_em` sai do trigger da 0032; na etapa, a ação ainda
    // registra a linha no histórico da demanda. São dois caminhos
    // porque são dois fluxos, não por falta de refatoração.
    const resultado = await chamarAcao(() =>
      item.tipo === "post"
        ? enviarAoCliente(item.contentId, escolhido)
        : item.tipo === "deliverable"
          ? enviarEntregavelAoCliente(item.contentId, escolhido)
          : enviarParaCliente(item.contentId, escolhido),
    );
    if (!resultado.ok) {
      toast.error(resultado.error);
      return false;
    }
    toast.success(resultado.mensagem);
    router.refresh();
    return true;
  }

  return (
    <li
      onClick={(e) => abrirPelaCaixa(e, item.rota, router)}
      className="bg-card hover:border-input flex cursor-pointer flex-wrap items-start justify-between gap-3 rounded-lg border p-3"
    >
      <Cabecalho item={item} />
      <Button size="sm" onClick={() => setEnviando(true)}>
        <Send aria-hidden />
        Enviar ao cliente
      </Button>

      <EnvioAoCliente
        conteudo={{ tipo: item.tipo, id: item.contentId }}
        aberto={enviando}
        aoFechar={() => setEnviando(false)}
        oQueE="O material"
        aoEnviar={mandar}
      />
    </li>
  );
}
