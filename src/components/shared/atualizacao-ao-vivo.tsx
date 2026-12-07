"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, WifiOff } from "lucide-react";

import { CANAL_DA_EQUIPE } from "@/lib/dominio/ao-vivo";
import { supabaseConfigurado } from "@/lib/env";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const PAUSA_MS = 3000;

type Situacao = "desligado" | "ligando" | "ligado" | "caiu";

export function AtualizacaoAoVivo({
  className,
  silencioso = false,
}: {
  className?: string;
  silencioso?: boolean;
}) {
  const router = useRouter();
  const [situacao, setSituacao] = useState<Situacao>(() =>
    supabaseConfigurado() ? "ligando" : "desligado",
  );
  const [recarregando, setRecarregando] = useState(false);
  const [novidades, setNovidades] = useState(false);

  function atualizarAgora() {
    setNovidades(false);
    setRecarregando(true);
    router.refresh();
    setTimeout(() => setRecarregando(false), 600);
  }

  // Em ref e não em estado: mudar isto não precisa repintar nada, e pôr no
  // estado faria o efeito rodar de novo e reinscrever o canal.
  const pendente = useRef(false);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);

  const ligado = situacao !== "desligado";
  useEffect(() => {
    // Sem credenciais não há canal nenhum. Acontece no gerador de protótipo,
    // que troca a camada de dados por exemplos — e sem esta linha
    // `criarClienteNavegador()` estoura e derruba o layout inteiro, em todas
    // as telas de uma vez.
    if (!ligado) return;

    const supabase = criarClienteNavegador();
    let tentativas = 0;
    let religar: ReturnType<typeof setTimeout> | null = null;
    let encerrado = false;

    function recarregar() {
      // ABA ESCONDIDA NÃO RECARREGA. Quem está noutra janela não vê nada, e
      // dez abas paradas num board recarregando a cada mexida da agência são
      // dez idas ao banco para desenhar o que ninguém está olhando. Fica
      // marcado, e sai quando a pessoa voltar.
      if (document.visibilityState !== "visible") {
        pendente.current = true;
        return;
      }
      pendente.current = false;
      setNovidades(true);
    }

    // A PAUSA JUNTA OS AVISOS. Concluir uma etapa mexe em subtarefa, em task e
    // em rodada, e cada ação anuncia a sua: sem juntar, um clique de uma
    // pessoa viraria três recarregamentos na tela das outras oito.
    function agendar() {
      if (relogio.current) clearTimeout(relogio.current);
      relogio.current = setTimeout(recarregar, PAUSA_MS);
    }

    function inscrever() {
      return supabase
        .channel(CANAL_DA_EQUIPE, { config: { private: true } })
        .on("broadcast", { event: "mudou" }, agendar)
        .subscribe((estado) => {
          if (estado === "SUBSCRIBED") {
            tentativas = 0;
            setSituacao("ligado");
            return;
          }
          // CHANNEL_ERROR aparece quando a policy da 0057 não está aplicada.
          if (
            encerrado ||
            (estado !== "CHANNEL_ERROR" && estado !== "TIMED_OUT")
          )
            return;
          setSituacao("caiu");
          if (religar) return;
          tentativas += 1;
          const espera = Math.min(60_000, 5_000 * 2 ** (tentativas - 1));
          religar = setTimeout(() => {
            religar = null;
            void supabase.removeChannel(canal);
            canal = inscrever();
          }, espera);
        });
    }
    let canal = inscrever();

    function aoVoltar() {
      if (document.visibilityState === "visible" && pendente.current)
        recarregar();
    }
    document.addEventListener("visibilitychange", aoVoltar);

    return () => {
      document.removeEventListener("visibilitychange", aoVoltar);
      encerrado = true;
      if (relogio.current) clearTimeout(relogio.current);
      if (religar) clearTimeout(religar);
      supabase.removeChannel(canal);
    };
  }, [router, ligado]);

  // O MUDO SAI DEPOIS DOS GANCHOS, nunca antes: o efeito acima é quem assina
  // o canal, e um `return` antes dele desligaria a atualização ao vivo em vez
  // de só escondê-la.
  if (silencioso) {
    return novidades ? (
      <button
        type="button"
        onClick={atualizarAgora}
        className="bg-action text-action-foreground shadow-cartao fixed right-5 bottom-5 z-50 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium"
      >
        <RefreshCw
          aria-hidden
          className={cn("size-4", recarregando && "animate-spin")}
        />
        Há novidades · Atualizar
      </button>
    ) : null;
  }

  if (situacao === "desligado" || situacao === "ligando") return null;

  if (situacao === "caiu") {
    return (
      <span
        className={cn(
          "text-warning bg-warning-soft inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium",
          className,
        )}
        title="A tela não está recebendo as mudanças de outras pessoas. Recarregue a página para ver o estado de agora."
      >
        <WifiOff aria-hidden className="size-3.5" />
        <span className="hidden sm:inline">Sem atualização ao vivo</span>
        <span className="sr-only sm:hidden">Sem atualização ao vivo</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "text-muted-foreground inline-flex items-center",
        className,
      )}
      title={
        recarregando
          ? "Alguém mexeu em alguma coisa: buscando o estado de agora."
          : "Esta tela se atualiza sozinha quando outra pessoa mexe."
      }
    >
      {recarregando ? (
        <RefreshCw aria-hidden className="size-3.5 animate-spin" />
      ) : (
        <span aria-hidden className="bg-success size-2 rounded-full" />
      )}
      <span className="sr-only">
        {recarregando ? "Atualizando" : "Atualização ao vivo ligada"}
      </span>
    </span>
  );
}
