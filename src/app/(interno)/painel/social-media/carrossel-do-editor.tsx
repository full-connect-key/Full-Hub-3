"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useCardSelecionado } from "@/components/portal/card-selecionado";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EnviarArquivos } from "@/components/shared/enviar-arquivos";
import { FaixaDaComposicao } from "@/components/shared/faixa-da-composicao";
import { Button } from "@/components/ui/button";
import { chamarAcao } from "@/lib/acoes/cliente";
import { enderecoEDeVideo } from "@/lib/dominio/arquivos";

import { removerArquivoDaVersao, substituirArquivoDaVersao } from "./acoes";

export type SlideDoEditor = { url: string; assinada: string | null };

export function CarrosselDoEditor({
  postId,
  clienteId,
  slides,
  alt,
  podeEditar,
  marcadores,
}: {
  postId: string;
  /** A pasta da conta no Storage, para o arquivo que substitui um slide. */
  clienteId: string;
  slides: SlideDoEditor[];
  alt: string;
  podeEditar: boolean;
  /** Quantos comentários do cliente tem cada quadro (0126). */
  marcadores?: (number | undefined)[];
}) {
  const router = useRouter();

  const foco = useCardSelecionado();
  const [indiceLocal, setIndiceLocal] = useState(0);
  const indice = foco ? foco.card : indiceLocal;
  const setIndice = foco ? foco.escolher : setIndiceLocal;
  const [removendo, remover] = useTransition();

  // O ÍNDICE É GRAMPEADO NA LEITURA, e não num efeito que observa `slides`:
  // remover o último slide deixaria o índice fora da lista por um render, e
  // `slides[3]` de uma lista de 3 é `undefined` — tela branca. Grampear aqui
  // custa uma linha e não dispara renderização em cascata.
  const atual = Math.min(indice, Math.max(0, slides.length - 1));

  function apagar(i: number) {
    remover(async () => {
      const r = await chamarAcao(() =>
        removerArquivoDaVersao(postId, slides.length > 1 || i > 0 ? i : null),
      );
      if (r.ok) {
        toast.success(r.mensagem);
        router.refresh();
      } else {
        toast.error(r.error);
      }
    });
  }

  if (slides.length === 0) {
    return (
      <div className="bg-muted grid aspect-[4/5] max-h-72 place-items-center rounded-lg">
        <span className="text-text-muted text-sm">sem arte ainda</span>
      </div>
    );
  }

  const emFoco = slides[atual]?.assinada ?? null;

  return (
    <div className="space-y-2">
      {/* O VÍDEO EM FOCO TOCA AQUI (pedido do usuário): a faixa mostra só o
          primeiro quadro, e quem monta o carrossel precisa assistir antes de
          enviar. */}
      {emFoco && enderecoEDeVideo(emFoco) ? (
        <video
          key={emFoco}
          src={emFoco}
          controls
          playsInline
          preload="metadata"
          aria-label={`${alt} — vídeo ${atual + 1}`}
          className="bg-brand-navy mx-auto max-h-[60vh] w-auto max-w-full rounded-lg"
        />
      ) : null}
      <FaixaDaComposicao
        imagens={slides.map((s) => s.assinada)}
        marcadores={marcadores}
        rotulo={alt}
        atual={atual}
        aoEscolher={setIndice}
        acao={
          podeEditar ? (
            <div className="flex flex-wrap items-center gap-2">
            {/* SUBSTITUIR SÓ ESTE SLIDE, no mesmo lugar — pedido do usuário.
                A `key` é o slide em foco: escolher outro zera o envio. */}
            <EnviarArquivos
              key={atual}
              bucket="posts-artes"
              familias={slides.length > 1 ? ["imagem", "video"] : ["imagem"]}
              rotulo={slides.length > 1 ? `Substituir a arte ${atual + 1}` : "Substituir"}
              rotuloDoCampo={
                slides.length > 1
                  ? `Escolher a imagem que substitui a arte ${atual + 1}`
                  : "Escolher a imagem que substitui a arte"
              }
              caminho={(arquivo) =>
                `${clienteId}/${postId}-${Date.now()}-troca.${
                  arquivo.name.split(".").pop() ?? "png"
                }`
              }
              onPronto={async (enviados) => {
                const novo = enviados[0];
                if (!novo) return;
                const r = await chamarAcao(() =>
                  substituirArquivoDaVersao(postId, atual, {
                    url: novo.url,
                    nome: novo.nome,
                  }),
                );
                if (r.ok) {
                  toast.success(r.mensagem);
                  router.refresh();
                } else {
                  toast.error(r.error);
                }
              }}
            />
            <ConfirmDialog
              title={
                slides.length > 1 ? `Remover a arte ${atual + 1}?` : "Remover a arte?"
              }
              description="Fica gravado como uma versão nova. A anterior continua no histórico, com o arquivo que saiu."
              confirmLabel="Remover"
              onConfirm={() => apagar(atual)}
              trigger={
                <Button
                  variant="outline"
                  size="sm"
                  disabled={removendo}
                  aria-label={
                    slides.length > 1
                      ? `Remover a arte ${atual + 1}`
                      : "Remover a arte"
                  }
                >
                  <Trash2 aria-hidden className="size-3.5" />
                  Remover
                </Button>
              }
            />
            </div>
          ) : null
        }
      />

      {slides.length > 1 ? (
        <p className="text-text-muted text-xs tabular-nums">
          {slides.length} artes · toque numa para escolher
        </p>
      ) : null}
    </div>
  );
}

