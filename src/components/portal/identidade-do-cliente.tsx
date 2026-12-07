import { FotoNoCirculo } from "@/components/portal/foto-no-circulo";
import { Building2 } from "lucide-react";

export function IdentidadeDoCliente({
  nome,
  capaAssinada,
  fotoAssinada,
  saudacao,
}: {
  nome: string;
  capaAssinada: string | null;
  fotoAssinada: string | null;
  /** "Olá, Ana" — vazio na visualização da equipe. */
  saudacao?: string;
}) {
  return (
    <section aria-label={`Identidade de ${nome}`}>
      <div className="bg-brand-navy h-30 w-full overflow-hidden rounded-t-xl sm:h-52">
        {capaAssinada ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={capaAssinada} alt="" className="size-full object-cover" />
        ) : null}
      </div>

      <div className="flex items-end gap-3 px-4">
        <div className="ring-surface-page bg-surface-card relative z-10 -mt-10 size-20 shrink-0 overflow-hidden rounded-full ring-4 sm:-mt-12 sm:size-24">
          {fotoAssinada ? (
            <FotoNoCirculo src={fotoAssinada} alt={`Logo de ${nome}`} />
          ) : (
            <div className="text-text-secondary flex size-full items-center justify-center">
              <Building2 aria-hidden className="size-8" />
              <span className="sr-only">{nome}</span>
            </div>
          )}
        </div>

        <div className="min-w-0 pb-1">
          <p className="truncate text-lg font-semibold">{nome}</p>
          <p className="text-text-muted text-sm">
            {saudacao ?? "Portal do cliente"}
          </p>
        </div>
      </div>
    </section>
  );
}
