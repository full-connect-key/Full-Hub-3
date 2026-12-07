import { CalendarPlus } from "lucide-react";

import { CartaoDePost } from "@/components/portal/cartao-de-post";
import { enderecoDaArte } from "@/lib/dados/conteudo";
import type { PostDoPortal } from "@/lib/dominio/posts";

export function BandejaSemData({
  posts,
  artes,
  base,
}: {
  posts: PostDoPortal[];
  artes: Record<string, string>;
  base: string;
}) {
  if (posts.length === 0) return null;

  return (
    <section
      aria-labelledby="sem-data-definida"
      className="border-border bg-surface-card space-y-3 rounded-xl border p-4"
    >
      <div className="flex items-center gap-2">
        <CalendarPlus className="text-text-muted size-4 shrink-0" aria-hidden />
        <h2
          id="sem-data-definida"
          className="text-text-secondary text-xs font-semibold tracking-wide uppercase"
        >
          Sem data definida ({posts.length})
        </h2>
      </div>

      {/* A FRASE EXPLICA O ESTADO, e não pede nada: a peça está aqui porque o
          dia ainda vai ser combinado, e isso é normal — não é pendência da
          pessoa que está lendo. O que ela precisa fazer, quando precisa, está
          no cartão. */}
      <p className="text-text-muted text-sm">
        O dia destas peças ainda vai ser combinado. Você já pode abrir e decidir
        cada uma.
      </p>

      <div className="space-y-3">
        {posts.map((post) => (
          <CartaoDePost
            key={post.id}
            post={post}
            arte={enderecoDaArte(post.thumbnailUrl, artes)}
            base={base}
          />
        ))}
      </div>
    </section>
  );
}
