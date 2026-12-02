import { ImagemAssinada } from "@/components/shared/imagem-assinada";
import { iniciaisDe } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";

const TAMANHOS = {
  /** A célula estreita: o item de um `Select`, a linha de uma tabela densa. */
  xs: "size-5 rounded text-[9px]",
  sm: "size-6 rounded-md text-[10px]",
  md: "size-8 rounded-lg text-[11px]",
  lg: "size-10 rounded-lg text-xs",
} as const;

export function LogoDaConta({
  nome,
  src,
  tamanho = "md",
  className,
}: {
  /** O nome da empresa — é dele que saem as iniciais do fallback. */
  nome: string;
  /** O endereço JÁ ASSINADO. Nulo é a conta que não subiu logo nenhum. */
  src: string | null;
  tamanho?: keyof typeof TAMANHOS;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "bg-muted relative block shrink-0 overflow-hidden",
        TAMANHOS[tamanho],
        className,
      )}
    >
      <ImagemAssinada
        src={src}
        // `alt` VAZIO de propósito: em toda chamada o nome da empresa está
        // escrito ao lado, e um `alt` com o nome o leria duas vezes. Onde ele
        // não estiver, quem nomeia é o chamador — é a decisão do chip do
        // calendário.
        alt=""
        className="object-contain p-0.5"
        // AS INICIAIS, e não o aviso de arquivo ausente: aqui "não há logo" é
        // o estado NORMAL de quase toda conta, e `ImagemAssinada` desenharia
        // "Arquivo indisponível" num ladrilho de 32px. O par é o neutro que o
        // `check:cores` já mede.
        aoFalhar={
          <span
            aria-hidden
            // Sem `bg-muted` próprio: o chão já é o do invólucro, e repetir
            // seria a mesma cor escrita em dois lugares para divergir num.
            className="text-text-secondary absolute inset-0 grid place-items-center font-bold"
          >
            {iniciaisDe(nome)}
          </span>
        }
      />
    </span>
  );
}
