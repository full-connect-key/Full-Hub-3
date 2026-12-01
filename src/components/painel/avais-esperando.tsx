"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { FileCheck2, Megaphone, Share2 } from "lucide-react";

import { lerAvaisEsperando } from "@/app/(interno)/painel/_actions/avais";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AvalEsperando } from "@/lib/dados/aprovacoes";
import { tempoRelativo } from "@/lib/dominio/recomendacoes";

const ICONE = { subtask: FileCheck2, post: Share2, deliverable: Megaphone };
const A_CADA_MS = 40_000;
const JA_AVISEI = "fullhub:aval-avisado";
/** Quantos cartões a lateral mostra; o resto vira a linha "+ N". */
const NA_LATERAL = 2;
/**
 * Onde se aprova: a aba de Aprovações internas — pedido do usuário.
 *
 * **É `?aba=` E NÃO UM SEGMENTO.** `/painel/gestao-tasks/aprovacoes-internas`
 * cai em `gestao-tasks/[id]`, que procura uma demanda com esse id e derruba a
 * página com erro de servidor.
 */
const PAGINA_DE_APROVAR = "/painel/gestao-tasks";
const ABA_DE_APROVAR = "aprovacoes-internas";
const ONDE_APROVAR = `${PAGINA_DE_APROVAR}?aba=${ABA_DE_APROVAR}`;

/**
 * O AVISO FIXO DE APROVAÇÃO (0178) — pedido do usuário:
 *
 *   "toda vez que uma pessoa enviar algo para aprovação, entre um pop-up na
 *   tela da pessoa responsável pelo atendimento da conta; o pop-up deve ser
 *   fixo, e ficar na lateral direita da tela, até a pessoa entrar para
 *   aprovar"  —  e  —  "quero que a pessoa seja notificada, toda vez que
 *   entrar, com um pop-up também, no centro da tela"
 *
 * **O "OK" MINIMIZA, NÃO DISPENSA** — pedido dele depois de usar: o cartão
 * aberto atrapalhava a leitura da tela. Minimizado, ele vira uma pastilha que
 * continua na lateral e reabre no clique; e reabre sozinho quando chega um
 * material NOVO. Sair da fila, só sendo aprovado (ou devolvido). A tela relê a fila a cada 40 segundos e quando a aba volta ao
 * foco — é o que faz o cartão aparecer sem recarregar e sumir sozinho.
 */
export function AvaisEsperando({ iniciais }: { iniciais: AvalEsperando[] }) {
  // A FILA É A DO SERVIDOR até a tela reler; e a relida só vale enquanto o
  // servidor não mandar outra (uma navegação traz a fila nova, e ela ganha).
  const [relida, setRelida] = useState<{
    de: AvalEsperando[];
    lista: AvalEsperando[];
  } | null>(null);
  const fila = relida && relida.de === iniciais ? relida.lista : iniciais;
  const [noCentro, setNoCentro] = useState(false);
  const [vendoTodos, setVendoTodos] = useState(false);
  // MINIMIZADO PARA ESTA FILA: guarda quais rodadas a pessoa já viu. Uma
  // rodada nova muda a chave, e o cartão volta a abrir sem efeito nenhum.
  const [okPara, setOkPara] = useState<string | null>(null);
  const chaveDaFila = fila.map((a) => a.rodadaId).join(",");
  const minimizado =
    okPara !== null &&
    fila.every((a) => okPara.split(",").includes(a.rodadaId));
  const [agora, setAgora] = useState(() => new Date().toISOString());
  const caminho = usePathname();
  const aba = useSearchParams().get("aba");
  const lendo = useRef(false);

  useEffect(() => {
    async function reler() {
      if (lendo.current || document.hidden) return;
      lendo.current = true;
      try {
        const r = await lerAvaisEsperando();
        if (r.ok && r.dados) setRelida({ de: iniciais, lista: r.dados });
        setAgora(new Date().toISOString());
      } catch {
        // Sem rede por um instante: a próxima volta tenta de novo.
      } finally {
        lendo.current = false;
      }
    }
    const relogio = window.setInterval(reler, A_CADA_MS);
    window.addEventListener("focus", reler);
    return () => {
      window.clearInterval(relogio);
      window.removeEventListener("focus", reler);
    };
  }, [iniciais]);

  // O AVISO DO CENTRO, uma vez por ENTRADA: a marca mora na sessão da aba,
  // então fechar e abrir o sistema avisa de novo, e navegar entre telas não.
  useEffect(() => {
    if (fila.length === 0) return;
    try {
      if (window.sessionStorage.getItem(JA_AVISEI)) return;
    } catch {
      // Sem armazenamento (aba privada): avisa mesmo assim.
    }
    // Num instante à parte, e não dentro do efeito: abrir o aviso é uma
    // resposta à chegada da página, não um passo da montagem. A marca é
    // gravada JUNTO com a abertura — gravada antes, um render no meio
    // cancelaria o aviso e deixaria a marca dizendo que ele foi dado.
    const instante = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(JA_AVISEI, "1");
      } catch {
        // idem
      }
      setNoCentro(true);
    }, 0);
    return () => window.clearTimeout(instante);
  }, [fila.length]);

  if (fila.length === 0) return null;

  const naLateral = fila.slice(0, NA_LATERAL);
  const restantes = fila.length - naLateral.length;

  return (
    <>
      <aside
        aria-label="Materiais esperando o seu aval"
        data-tour="avais-esperando"
        className="pointer-events-none fixed top-20 right-4 z-40 hidden w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-3 sm:flex"
      >
        {minimizado ? (
          <button
            type="button"
            onClick={() => setOkPara(null)}
            className="bg-action text-action-foreground pointer-events-auto flex items-center gap-2 self-end rounded-full px-4 py-2 text-sm font-bold shadow-lg"
          >
            <span className="bg-action-foreground size-2 rounded-full" aria-hidden />
            {fila.length === 1
              ? "1 esperando o seu aval"
              : `${fila.length} esperando o seu aval`}
          </button>
        ) : (
          naLateral.map((aval) => (
            <Cartao
              key={aval.rodadaId}
              aval={aval}
              agora={agora}
              naTela={caminho === PAGINA_DE_APROVAR && aba === ABA_DE_APROVAR}
              aoMinimizar={() => setOkPara(chaveDaFila)}
            />
          ))
        )}
        {!minimizado && restantes > 0 ? (
          <button
            type="button"
            onClick={() => setVendoTodos(true)}
            className="bg-card shadow-cartao pointer-events-auto flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm"
          >
            <span className="text-text-secondary">
              + {restantes} esperando o seu aval
            </span>
            <span className="text-action font-bold">Ver todos</span>
          </button>
        ) : null}
      </aside>

      {/* NO CELULAR a lateral cobriria a tela inteira: vira uma faixa no pé. */}
      <button
        type="button"
        onClick={() => setVendoTodos(true)}
        className="bg-action text-action-foreground fixed right-3 bottom-3 left-3 z-40 rounded-xl px-4 py-3 text-sm font-bold shadow-lg sm:hidden"
      >
        {fila.length === 1
          ? "1 material esperando o seu aval"
          : `${fila.length} materiais esperando o seu aval`}
      </button>

      <Dialog
        open={noCentro || vendoTodos}
        onOpenChange={(aberto) => {
          if (!aberto) {
            setNoCentro(false);
            setVendoTodos(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {fila.length === 1
                ? "Tem 1 material esperando o seu aval"
                : `Tem ${fila.length} materiais esperando o seu aval`}
            </DialogTitle>
            <DialogDescription>
              Eles foram enviados para aprovação e só seguem para o cliente
              depois de você olhar.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-[50vh] space-y-2 overflow-auto">
            {fila.map((aval) => {
              const Icone = ICONE[aval.tipo] ?? FileCheck2;
              return (
                <li key={aval.rodadaId}>
                  <Link
                    href={ONDE_APROVAR}
                    onClick={() => {
                      setNoCentro(false);
                      setVendoTodos(false);
                    }}
                    className="bg-muted hover:bg-accent flex items-center gap-3 rounded-xl p-3"
                  >
                    <span className="bg-action-soft text-action flex size-10 shrink-0 items-center justify-center rounded-lg">
                      <Icone aria-hidden className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">
                        {aval.titulo}
                      </span>
                      <span className="text-text-secondary block truncate text-sm">
                        {[aval.cliente, aval.contexto].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="text-text-muted shrink-0 text-xs">
                      {tempoRelativo(aval.quando, agora)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <DialogFooter>
            <Button asChild>
              <Link
                href={ONDE_APROVAR}
                onClick={() => {
                  setNoCentro(false);
                  setVendoTodos(false);
                }}
              >
                Ir para as aprovações
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Cartao({
  aval,
  agora,
  naTela,
  aoMinimizar,
}: {
  aval: AvalEsperando;
  agora: string;
  /** A pessoa já está na aba de aprovações: o botão não leva a lugar novo. */
  naTela: boolean;
  aoMinimizar: () => void;
}) {
  const Icone = ICONE[aval.tipo] ?? FileCheck2;
  return (
    <div className="bg-card pointer-events-auto overflow-hidden rounded-2xl border shadow-lg">
      <p className="bg-action-soft text-action flex items-center gap-2 px-4 py-2.5 text-xs font-bold uppercase">
        <span className="bg-action size-2 rounded-full" aria-hidden />
        Esperando o seu aval · {tempoRelativo(aval.quando, agora)}
      </p>
      <div className="space-y-3 p-4">
        <div className="flex gap-3">
          <span className="bg-muted text-action flex size-14 shrink-0 items-center justify-center rounded-xl">
            <Icone aria-hidden className="size-6" />
          </span>
          <div className="min-w-0">
            <p className="line-clamp-2 leading-snug font-bold">{aval.titulo}</p>
            <p className="text-text-secondary mt-0.5 truncate text-sm">
              {[aval.cliente, aval.contexto].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <p className="text-text-secondary flex items-center gap-2 text-sm">
          <UserAvatar
            name={aval.quem}
            src={aval.quemAvatar}
            size="xs"
            tooltip={false}
          />
          {aval.quem} enviou para aprovação
        </p>
        <div className="flex gap-2">
          {naTela ? null : (
            <Button asChild className="flex-1">
              <Link href={ONDE_APROVAR}>Abrir para aprovar</Link>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            className={naTela ? "flex-1" : undefined}
            onClick={aoMinimizar}
          >
            OK
          </Button>
        </div>
      </div>
    </div>
  );
}
