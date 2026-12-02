"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Inbox } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { QuadroDePedidos } from "@/components/shared/quadro-de-pedidos";
import {
  COLUNAS_DA_FILA_DE_PEDIDOS,
  DIAS_ATE_DESTACAR,
  TETO_DA_COLUNA_ENCERRADA,
  diasEsperando,
  ehAberta,
  estaEsquecida,
  rotuloDaFrente,
} from "@/lib/dominio/solicitacoes";
import type { PedidoNaLista } from "@/lib/dados/solicitacoes";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** O valor que o `Select` do Radix usa para "sem recorte": ele não aceita "". */
const TODOS = "__todos__";

function CardDoPedido({
  pedido,
  hojeISO,
}: {
  pedido: PedidoNaLista;
  hojeISO: string;
}) {
  const p = pedido;
  const dias = diasEsperando(p.created_at, hojeISO);
  const esquecido = estaEsquecida(p, hojeISO);
  const aberto = ehAberta(p.status);

  // OS CONTADORES ENTRAM NA LINHA DE METADADOS, e não como ícones no rodapé:
  // ali eles disputariam com a frente e com a idade numa coluna de 200px, e o
  // que eles dizem — que há conversa e anexo — cabe em palavras. É a forma que
  // a lista do cliente já usava.
  const extras = [
    p.tipo,
    p.quantosAnexos > 0
      ? `${p.quantosAnexos} anexo${p.quantosAnexos > 1 ? "s" : ""}`
      : null,
    p.quantasMensagens > 0
      ? `${p.quantasMensagens} mensage${p.quantasMensagens > 1 ? "ns" : "m"}`
      : null,
  ].filter(Boolean);

  return (
    <Link
      href={`/painel/solicitacoes/${p.id}`}
      className={cn(
        "bg-card rounded-card shadow-cartao hover:border-accent-strong block min-w-0 border p-3 transition-colors",
        esquecido && "border-warning border-s-2 bg-warning-soft",
      )}
    >
      {/* DUAS LINHAS DE TÍTULO E NÃO UMA TRUNCADA: numa coluna estreita o
          título é a única coisa que identifica o pedido, e "Arte para a semana
          do…" cortado no meio não identifica nenhum. É o piso de 14rem do nome
          na tabela da Gestão de Tasks, aplicado onde não há largura para dar. */}
      <p className="line-clamp-2 text-sm font-semibold">{p.titulo}</p>

      <p className="text-text-secondary mt-1 truncate text-xs">
        {p.empresa ?? "—"}
        {/* A VERTENTE ENCOSTA NA EMPRESA, e não numa linha nova: ela É parte da
            conta — "Mundo Verde · Lojas Próprias" se lê como um endereço. */}
        {p.vertente ? ` · ${p.vertente}` : ""}
      </p>

      {extras.length > 0 ? (
        <p className="text-text-muted truncate text-xs">
          {extras.join(" · ")}
        </p>
      ) : null}

      {/* A DEMANDA EM LINHA PRÓPRIA, porque ela é o que o pedido VIROU: na
          linha dos metadados ela se leria como mais um atributo dele. Ela só
          existe nas duas colunas da direita, então não gasta altura nas três
          primeiras. */}
      {p.demanda ? (
        <p className="text-text-muted mt-1 truncate text-xs">
          Demanda: {p.demanda.titulo}
        </p>
      ) : null}

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
            p.frente
              ? "bg-neutral-soft text-neutral"
              : "bg-warning-soft text-warning",
          )}
        >
          {rotuloDaFrente(p.frente)}
        </span>

        <span
          className={cn(
            "shrink-0 text-xs tabular-nums",
            esquecido ? "text-warning font-medium" : "text-text-muted",
          )}
          title={format(parseISO(p.created_at), "dd/MM/yyyy 'às' HH:mm", {
            locale: ptBR,
          })}
        >
          {aberto
            ? dias === 0
              ? "hoje"
              : dias === 1
                ? "ontem"
                : `há ${dias} dias`
            : format(parseISO(p.created_at), "dd/MM/yy", { locale: ptBR })}
        </span>
      </div>
    </Link>
  );
}

export function CaixaDeEntrada({
  pedidos,
  hojeISO,
  clienteAtivo,
}: {
  pedidos: PedidoNaLista[];
  hojeISO: string;
  clienteAtivo: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const parametros = useSearchParams();

  function filtrar(valor: string | null) {
    const proximos = new URLSearchParams(parametros.toString());
    if (valor) proximos.set("cliente", valor);
    else proximos.delete("cliente");
    const consulta = proximos.toString();
    router.replace(consulta ? `${pathname}?${consulta}` : pathname, {
      scroll: false,
    });
  }

  const clientes = [
    ...new Map(
      pedidos
        .filter((p) => p.empresa)
        .map((p) => [p.client_id, p.empresa as string] as const),
    ),
  ].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));

  const visiveis = clienteAtivo
    ? pedidos.filter((p) => p.client_id === clienteAtivo)
    : pedidos;

  return (
    <div className="space-y-4">
      {clientes.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-text-muted w-full text-[11px] font-medium tracking-wide uppercase sm:w-auto">
            Cliente
          </span>
          <Select
            value={clienteAtivo ?? TODOS}
            onValueChange={(v) => filtrar(v === TODOS ? null : v)}
          >
            <SelectTrigger className="w-56" aria-label="Filtrar por cliente">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos os clientes</SelectItem>
              {clientes.map(([id, nome]) => (
                <SelectItem key={id} value={id}>
                  {nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      {visiveis.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={
            clienteAtivo ? "Nenhum pedido desta conta" : "Nenhum pedido aqui"
          }
          description={
            clienteAtivo
              ? "Esta conta não tem pedido nenhum na fila — escolha “Todos os clientes” para ver o quadro inteiro."
              : "Quando um cliente abrir um pedido pelo Portal dele, ele aparece na primeira coluna — e as colunas seguintes são o caminho dele até a entrega."
          }
        />
      ) : (
        <QuadroDePedidos
          colunas={COLUNAS_DA_FILA_DE_PEDIDOS}
          itens={visiveis}
          colunaDe={(p) => p.status}
          idDe={(p) => p.id}
          teto={TETO_DA_COLUNA_ENCERRADA}
          card={(p) => <CardDoPedido pedido={p} hojeISO={hojeISO} />}
        />
      )}

      <p className="text-text-muted text-xs">
        Um pedido em aberto há {DIAS_ATE_DESTACAR} dias ou mais aparece em
        destaque. Quem move um pedido de coluna é o botão do detalhe dele — e as
        duas últimas colunas são escritas pela demanda que ele virou.
      </p>
    </div>
  );
}
