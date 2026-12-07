import Link from "next/link";

import { Cronometro } from "@/components/shared/cronometro";
import { Badge } from "@/components/ui/badge";
import type { EtapaEmAndamento } from "@/lib/dados/minhas-tasks";

export function EmAndamentoAgora({
  etapa,
  agoraDoServidor,
}: {
  etapa: EtapaEmAndamento | null;
  agoraDoServidor: number;
}) {
  if (!etapa) return null;

  return (
    <section
      aria-labelledby="em-andamento-agora"
      className="bg-card rounded-card flex flex-wrap items-center gap-x-5 gap-y-3 border p-4"
    >
      <div className="min-w-48 flex-1">
        <h2
          id="em-andamento-agora"
          className="text-text-muted flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase"
        >
          <span
            aria-hidden
            className="bg-accent-strong size-2 animate-pulse rounded-full motion-reduce:animate-none"
          />
          Em andamento agora
        </h2>

        <p className="text-text-primary mt-1.5 truncate text-base font-semibold">
          <Link href={`/painel/minhas-tasks?task=${etapa.taskId}`} className="hover:underline">
            {etapa.titulo}
          </Link>
        </p>

        <p className="text-text-secondary mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="truncate">{etapa.tituloDaMae}</span>
          {etapa.cliente ? (
            <Badge variant="outline" className="max-w-40 truncate">
              {etapa.cliente}
            </Badge>
          ) : null}
        </p>
      </div>

      <div className="flex flex-col items-start gap-1 sm:items-end">
        <Cronometro
          destaque
          dados={{
            tempo_medido_segundos: etapa.tempoMedidoSegundos,
            andando_desde: etapa.andandoDesde,
          }}
          agoraDoServidor={agoraDoServidor}
        />

        {etapa.outras > 0 ? (
          <p className="text-text-secondary text-xs">
            {etapa.outras === 1
              ? "Mais uma etapa sua está correndo"
              : `Mais ${etapa.outras} etapas suas estão correndo`}
          </p>
        ) : null}

        <Link
          href={`/painel/minhas-tasks?task=${etapa.taskId}`}
          className="text-accent-strong text-xs hover:underline"
        >
          Abrir a demanda
        </Link>
      </div>
    </section>
  );
}
