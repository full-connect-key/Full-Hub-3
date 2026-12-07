import { ExternalLink, Film } from "lucide-react";

export function QuadroDeVideo({
  src,
  poster,
  link,
  titulo,
}: {
  /** O vídeo no bucket, já assinado. */
  src: string | null;
  /** A capa, quando a peça tem uma. */
  poster?: string | null;
  /** O endereço de fora (Drive, YouTube), quando não há arquivo. */
  link?: string | null;
  titulo: string;
}) {
  if (src) {
    return (
      <div className="bg-surface-sidebar flex min-h-72 items-center justify-center overflow-hidden rounded-card border">
        <video
          src={src}
          poster={poster ?? undefined}
          controls
          preload="metadata"
          playsInline
          className="mx-auto max-h-[70vh] w-auto max-w-full bg-black"
          aria-label={`Vídeo de ${titulo}`}
        />
      </div>
    );
  }

  if (link) {
    return (
      <div className="bg-surface-card space-y-3 rounded-card border p-6 text-center">
        <Film aria-hidden className="text-text-muted mx-auto size-8" />
        <p className="text-sm font-medium">Este material é um vídeo</p>
        {/* A FRASE VEM ANTES DO CLIQUE. Quem sai do portal para assistir
            decide longe do botão de aprovar — é o custo que a 0042 aceitou, e
            dizê-lo é o mínimo para a pessoa saber que vai voltar. */}
        <p className="text-text-muted mx-auto max-w-sm text-xs">
          Ele está guardado fora do Full Hub. O link abre em outra aba — depois
          de assistir, volte aqui para decidir.
        </p>
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="text-action-text inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
        >
          Assistir ao vídeo
          <ExternalLink aria-hidden className="size-3.5" />
        </a>
      </div>
    );
  }

  return (
    <div className="bg-surface-card rounded-card border border-dashed p-8 text-center">
      <Film aria-hidden className="text-text-muted mx-auto mb-2 size-8" />
      <p className="text-text-muted text-sm">
        Este material é um vídeo e o arquivo ainda não foi anexado.
      </p>
    </div>
  );
}
