import Link from "next/link";
import { Gauge } from "lucide-react";

import type {
  AlertaDeCarga,
} from "@/lib/dominio/feedback";
import {
  EXPLICACAO_DO_ALERTA,
  ROTULOS_DE_ALERTA_DE_CARGA,
} from "@/lib/dominio/feedback";
import { CartaoDeNumero } from "@/components/shared/cartao-de-numero";
import type { ResumoDaHome } from "@/lib/dados/home";

export function PulsoDaAgencia({
  dados,
  minhasDeHoje,
  alertasDeCarga = [],
}: {
  dados: ResumoDaHome["pulso"];
  minhasDeHoje: number;
  alertasDeCarga?: AlertaDeCarga[];
}) {
  if (!dados) return null;

  const atrasadas = dados.atrasadas ?? 0;

  return (
    <section className="space-y-3">
      <h2 className="text-text-primary flex items-center gap-2 text-sm font-semibold tracking-wide uppercase">
        <Gauge aria-hidden className="size-4" />
        Full Pulse
        <Link
          href="/painel/gestao-tasks"
          className="text-accent-strong ml-auto text-xs font-normal normal-case tracking-normal hover:underline"
        >
          ver as demandas
        </Link>
      </h2>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <CartaoDeNumero
          rotulo="Minhas etapas de hoje"
          valor={minhasDeHoje}
          apoio="previstas para hoje"
          href="/painel/minhas-tasks?foco=hoje"
        />
        <CartaoDeNumero
          rotulo="Atrasadas"
          valor={atrasadas}
          apoio={atrasadas === 0 ? "nenhuma passou do prazo" : "passaram do prazo da etapa"}
          tom={atrasadas > 0 ? "alerta" : "bom"}
          href={atrasadas > 0 ? "/painel/gestao-tasks?atrasadas=1" : "/painel/gestao-tasks"}
        />
        <CartaoDeNumero
          rotulo="Concluídas na semana"
          valor={dados.concluidas_semana ?? 0}
          apoio="nos últimos 7 dias"
        />
        <CartaoDeNumero
          rotulo="Posts com o cliente"
          valor={dados.posts_com_cliente ?? 0}
          apoio="enviados, esperando decisão"
          href="/painel/social-media"
        />
        <CartaoDeNumero
          rotulo="Campanhas ativas"
          valor={dados.campanhas_ativas ?? 0}
          apoio="em produção agora"
          href="/painel/aprovacoes"
        />
      </div>

      {alertasDeCarga.length > 0 ? (
        <ul className="space-y-2">
          {alertasDeCarga.slice(0, 4).map((a) => (
            <li
              key={a.id}
              className="bg-warning-soft border-warning rounded-lg border p-3"
            >
              <p className="text-warning text-sm font-semibold">
                {ROTULOS_DE_ALERTA_DE_CARGA[a.tipo] ?? a.tipo} ·{" "}
                {a.pessoa?.nome ?? "—"}
              </p>
              <p className="text-text-secondary mt-0.5 text-xs">
                {EXPLICACAO_DO_ALERTA[a.tipo] ?? ""}
              </p>
              <Link
                href="/painel/feedback"
                className="text-accent-strong mt-1 inline-block text-xs hover:underline"
              >
                Ver em Feedback
              </Link>
            </li>
          ))}
          {alertasDeCarga.length > 4 ? (
            <li className="text-text-muted text-xs">
              <Link
                href="/painel/feedback"
                className="text-accent-strong hover:underline"
              >
                e mais {alertasDeCarga.length - 4} sinal(is) em Feedback
              </Link>
            </li>
          ) : null}
        </ul>
      ) : null}
    </section>
  );
}
