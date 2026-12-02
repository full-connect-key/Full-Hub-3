import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MessageSquareHeart } from "lucide-react";

import type {
  RelatorioDeFeedback,
  RespostaDoFeedback,
} from "@/lib/dominio/feedback";
import { PainelDeMetricas } from "../feedback/painel-de-metricas";
import { ResponderAoFeedback } from "../feedback/responder";

export function MeuFeedback({
  relatorio,
  respostas,
  quantosAnteriores,
}: {
  relatorio: RelatorioDeFeedback | null;
  respostas: RespostaDoFeedback[];
  quantosAnteriores: number;
}) {
  if (!relatorio) return null;

  const texto = relatorio.texto_final ?? relatorio.texto_gerado;
  if (!texto) return null;

  const quando = relatorio.enviado_em ?? relatorio.created_at;

  return (
    <section className="space-y-3" aria-labelledby="meu-feedback-titulo">
      <h2
        id="meu-feedback-titulo"
        className="text-text-primary flex items-center gap-2 text-sm font-semibold tracking-wide uppercase"
      >
        <MessageSquareHeart className="size-4" aria-hidden />
        Seu feedback de desenvolvimento
      </h2>

      <div className="border-border bg-card space-y-5 rounded-lg border p-4 lg:p-6">
        {/* ESPAÇO PARA RESPIRAR: o texto é curto de propósito (150 a 250
            palavras) e é a única coisa desta tela que se lê inteira. */}
        <div className="text-text-primary space-y-3 text-[0.95rem] leading-relaxed">
          {texto.split(/\n{2,}/).map((paragrafo, i) => (
            <p key={i}>{paragrafo}</p>
          ))}
        </div>

        {/* A LINHA HONESTA. Ela não é aviso legal nem letra miúda: sem ela, a
            pessoa leria um texto sobre si mesma sem saber que uma máquina o
            escreveu — e descobriria depois, que é o pior jeito de descobrir. */}
        <div className="border-border border-t pt-3">
          <p className="text-text-muted text-xs">
            Gerado automaticamente a partir dos seus dados no sistema
            {relatorio.revisor?.nome ? (
              <> e revisado por {relatorio.revisor.nome}</>
            ) : null}
            , em {format(parseISO(quando), "dd/MM/yyyy", { locale: ptBR })}.
          </p>
          <Link
            href="/painel/feedback/sobre"
            className="text-accent-strong mt-1 inline-block text-xs hover:underline"
          >
            Como isto funciona
          </Link>
        </div>

        <div className="border-border border-t pt-4">
          <h3 className="text-text-secondary mb-3 text-xs font-semibold tracking-wide uppercase">
            Os números que geraram este texto
          </h3>
          <PainelDeMetricas
            metricasBrutas={relatorio.metricas_json}
            contextoBrutos={relatorio.contexto_json}
          />
        </div>

        <div className="border-border border-t pt-4">
          <ResponderAoFeedback
            reportId={relatorio.id}
            respostas={respostas}
            comoPessoa
          />
        </div>

        {quantosAnteriores > 0 ? (
          <div>
            <p className="text-text-muted text-xs">
              Você tem {quantosAnteriores} feedback(s) de períodos anteriores.
            </p>
            <Link
              href="/painel/feedback/sobre#historico"
              className="text-accent-strong mt-1 inline-block text-xs hover:underline"
            >
              Ver o histórico
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}
