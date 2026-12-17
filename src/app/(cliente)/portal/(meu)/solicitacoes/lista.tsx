"use client";

import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MessageSquarePlus } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { QuadroDePedidos } from "@/components/shared/quadro-de-pedidos";
import { Button } from "@/components/ui/button";
import type { PedidoNaLista } from "@/lib/dados/solicitacoes";
import {
  COLUNAS_DO_QUADRO_DO_CLIENTE,
  TETO_DA_COLUNA_ENCERRADA,
  explicacaoDoPedido,
  faseDoPedido,
  type FaseDoPedido,
} from "@/lib/dominio/solicitacoes";

function CardDoPedido({
  pedido,
  fase,
  base,
}: {
  pedido: PedidoNaLista;
  fase: FaseDoPedido;
  base: string;
}) {
  const p = pedido;

  // A LINHA DE METADADOS É UMA, separada por ponto, e não as quatro colunas da
  // tabela que saiu: numa coluna de quadro não há largura para colunas, e o
  // que elas diziam — tipo, campanha, anexos, conversa — cabe numa frase.
  const extras = [
    p.tipo,
    p.campanha,
    p.quantosAnexos > 0
      ? `${p.quantosAnexos} anexo${p.quantosAnexos > 1 ? "s" : ""}`
      : null,
    p.quantasMensagens > 0
      ? `${p.quantasMensagens} mensage${p.quantasMensagens > 1 ? "ns" : "m"}`
      : null,
  ].filter(Boolean);

  return (
    <Link
      href={`${base}/solicitacoes/${p.id}`}
      className="bg-surface-card rounded-card shadow-cartao hover:border-accent-strong block min-w-0 border p-3 transition-colors"
    >
      {/* DUAS LINHAS DE TÍTULO E NÃO UMA TRUNCADA: numa coluna estreita o
          título é a única coisa que identifica o pedido, e cortado no meio ele
          não identifica nenhum. */}
      <p className="line-clamp-2 text-sm font-semibold">{p.titulo}</p>

      <p className="text-text-muted mt-1 truncate text-xs">
        {format(parseISO(p.created_at), "dd/MM/yyyy", { locale: ptBR })}
        {p.autor?.nome ? ` · ${p.autor.nome}` : ""}
      </p>

      {extras.length > 0 ? (
        <p className="text-text-muted truncate text-xs">
          {extras.join(" · ")}
        </p>
      ) : null}

      {p.data_desejada ? (
        <p className="text-text-muted mt-1 text-xs tabular-nums">
          Prazo desejado:{" "}
          {format(parseISO(p.data_desejada), "dd/MM/yyyy", { locale: ptBR })}
        </p>
      ) : null}

      <p className="text-text-secondary mt-2 text-xs">
        {explicacaoDoPedido(p.status, fase)}
      </p>
    </Link>
  );
}

export function ListaDePedidos({
  pedidos,
  base,
  podeAbrir,
  somenteLeitura = false,
}: {
  pedidos: PedidoNaLista[];
  /** `/portal` para o cliente, `/portal/{slug}` para a visualização da equipe. */
  base: string;
  podeAbrir: boolean;
  somenteLeitura?: boolean;
}) {
  // O PAR `{p, f}` E NÃO SÓ O PEDIDO: a frase do card depende da fase, e
  // recalculá-la lá dentro seria a segunda conta do mesmo fato.
  const comFase = pedidos.map((p) => ({
    p,
    f: faseDoPedido(p.status, p.demandaEmAjustes),
  }));

  const colunas = COLUNAS_DO_QUADRO_DO_CLIENTE.filter(
    (c) => c.chave !== "recusado" || comFase.some((x) => x.f === "recusado"),
  );

  return (
    <div className="space-y-4">
      {/* O BOTÃO FICA SOZINHO NA LINHA, agora que as abas saíram, e à
          ESQUERDA: ele era empurrado para a direita por uma fileira de abas que
          dividia a linha com ele, e sem ela um botão solto na borda direita de
          uma tela de 1400px fica longe de tudo o que ele cria. */}
      {podeAbrir && !somenteLeitura ? (
        <Button asChild>
          {/* `?novo=1` E NÃO UMA ROTA: o formulário é painel lateral, e o
              estado dele mora na URL como todo filtro de listagem — é o que faz
              "abre o pedido já nesta campanha" poder ser um link. */}
          <Link href={`${base}/solicitacoes?novo=1`} scroll={false}>
            <MessageSquarePlus aria-hidden />
            Nova solicitação
          </Link>
        </Button>
      ) : null}

      {/* A CONTA DESLIGADA DIZ A QUEM FALAR, em vez de só esconder o botão.
          Um botão que some ensina que a coisa não existe; uma frase ensina
          onde ela está. É a decisão do "Enviar ao cliente" desligado com a
          razão escrita, no Social Media. */}
      {!podeAbrir && !somenteLeitura ? (
        <p className="bg-neutral-soft text-text-secondary rounded-lg p-3 text-sm">
          Os pedidos por aqui estão desligados nesta conta. Fale com o seu
          atendimento da agência — o que você já pediu continua abaixo.
        </p>
      ) : null}

      {pedidos.length === 0 ? (
        /* O QUADRO NÃO É DESENHADO NO VAZIO, ao contrário do que ele faz com
           uma coluna sozinha: quatro colunas tracejadas dizendo "nada" cada
           uma são quatro vezes a mesma frase onde uma basta. */
        <EmptyState
          icon={MessageSquarePlus}
          title="Nada pedido ainda"
          description={
            podeAbrir && !somenteLeitura
              ? "Quando você precisar de alguma coisa, peça por aqui: fica registrado, com data, e a gente responde no mesmo lugar."
              : "Nenhum pedido foi aberto nesta conta."
          }
        />
      ) : (
        <QuadroDePedidos
          colunas={colunas}
          itens={comFase}
          colunaDe={(x) => x.f}
          idDe={(x) => x.p.id}
          teto={TETO_DA_COLUNA_ENCERRADA}
          card={(x) => (
            <CardDoPedido pedido={x.p} fase={x.f} base={base} />
          )}
        />
      )}
    </div>
  );
}
