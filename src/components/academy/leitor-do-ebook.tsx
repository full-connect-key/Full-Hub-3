"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { chamarAcao } from "@/lib/acoes/cliente";
import {
  lerMensagemDaPagina,
  veioDoQuadro,
  type EstadoParaAPagina,
} from "@/lib/dominio/ebook-interativo";
import type { EbookInterativo } from "@/lib/dados/academy";

import {
  confirmarLeituraDoEbook,
  marcarCapitulo,
  salvarChecklist,
} from "@/app/(interno)/painel/academy/acoes";

export function LeitorDoEbook({
  itemId,
  endereco,
  titulo,
  dados,
  onProgresso,
}: {
  itemId: string;
  endereco: string;
  titulo: string;
  dados: EbookInterativo;
  onProgresso?: (lidos: string[]) => void;
}) {
  const quadro = useRef<HTMLIFrameElement>(null);
  const jaMandei = useRef(false);
  const pendentes = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const [lidos, setLidos] = useState<string[]>(dados.lidos);

  useEffect(() => {
    onProgresso?.(lidos);
  }, [lidos, onProgresso]);

  const comPausa = useCallback((chave: string, fazer: () => void) => {
    const antes = pendentes.current.get(chave);
    if (antes) clearTimeout(antes);
    pendentes.current.set(
      chave,
      setTimeout(() => {
        pendentes.current.delete(chave);
        fazer();
      }, 500),
    );
  }, []);

  useEffect(() => {
    const atual = pendentes.current;
    return () => {
      // SAIR DA TELA NÃO PODE ENGOLIR A ÚLTIMA MARCAÇÃO. Quem fecha a aba logo
      // depois de marcar perderia os 500 ms de espera, e a caixa voltaria
      // desmarcada na sessão seguinte — que é pior que não ter salvado, porque
      // a pessoa viu a marcação acontecer.
      for (const [, t] of atual) clearTimeout(t);
      atual.clear();
    };
  }, []);

  useEffect(() => {
    function aoReceber(evento: MessageEvent) {
      if (!veioDoQuadro(evento.source, quadro.current?.contentWindow ?? null)) return;

      const mensagem = lerMensagemDaPagina(evento.data);
      if (!mensagem) return;

      switch (mensagem.tipo) {
        case "fullhub:pronto": {
          if (jaMandei.current) return;
          const temEstado = dados.lidos.length > 0 || Object.keys(dados.checks).length > 0;
          if (!temEstado) {
            jaMandei.current = true;
            return;
          }
          const recado: EstadoParaAPagina = {
            tipo: "fullhub:estado",
            lidos: dados.lidos,
            checks: dados.checks,
          };
          jaMandei.current = true;
          // `"*"` É OBRIGATÓRIO AQUI, e não é descuido: a origem do quadro é
          // opaca, então nenhuma origem concreta casaria e a mensagem não
          // sairia. O que a torna segura é o conteúdo — ela carrega o que a
          // própria pessoa já leu, e mais nada.
          quadro.current?.contentWindow?.postMessage(recado, "*");
          return;
        }

        case "fullhub:capitulo": {
          const chave = mensagem.chave;
          setLidos((antes) =>
            mensagem.lido
              ? antes.includes(chave)
                ? antes
                : [...antes, chave]
              : antes.filter((c) => c !== chave),
          );
          comPausa(`cap:${chave}`, () => {
            void chamarAcao(() =>
              marcarCapitulo({ item_id: itemId, chave, lido: mensagem.lido }),
            ).then((r) => {
              if (!r.ok) console.error("[ebook] capítulo:", r.error);
            });
          });
          return;
        }

        case "fullhub:checklist": {
          const { chave, marcados } = mensagem;
          comPausa(`ck:${chave}`, () => {
            void chamarAcao(() =>
              salvarChecklist({
                item_id: itemId,
                versao: dados.versao,
                chave,
                marcados,
              }),
            ).then((r) => {
              if (!r.ok) console.error("[ebook] checklist:", r.error);
            });
          });
          return;
        }

        case "fullhub:concluido": {
          comPausa("fim", () => {
            void chamarAcao(() => confirmarLeituraDoEbook(itemId)).then((r) => {
              if (!r.ok) console.error("[ebook] conclusão:", r.error);
            });
          });
          return;
        }
      }
    }

    window.addEventListener("message", aoReceber);
    return () => window.removeEventListener("message", aoReceber);
  }, [itemId, dados, comPausa]);

  return (
    <iframe
      ref={quadro}
      src={endereco}
      title={titulo}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      className="rounded-card h-[calc(100vh-16rem)] w-full border bg-white lg:h-[calc(100vh-13rem)]"
    />
  );
}
