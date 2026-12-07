import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowRight, CalendarCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { MesDoPortal } from "@/lib/dados/posts";

export function SocialQueChegou({
  base,
  comoEquipe,
  meses,
}: {
  base: string;
  /** Troca a frase: do lado de cá quem espera é o cliente, não quem lê. */
  comoEquipe: boolean;
  meses: MesDoPortal[];
}) {
  // SÓ OS QUE TÊM PEÇA ESPERANDO. A consulta devolve todos os meses com
  // material enviado — doze, num ano de contrato —, e o mês já decidido não
  // está esperando ninguém: ele mora na aba de Social, onde a pessoa vai
  // quando quer rever o que já aprovou.
  const esperando = meses.filter((m) => m.esperando > 0);
  if (esperando.length === 0) return null;

  return (
    <section aria-labelledby="social-que-chegou" className="space-y-[9px]">
      <h2 id="social-que-chegou" className="sr-only">
        {comoEquipe
          ? "Meses de social esperando o cliente"
          : "Meses de social esperando você"}
      </h2>

      {esperando.map((mes) => (
        <div
          key={mes.mes}
          className="border-warning-soft bg-warning-soft rounded-card shadow-cartao flex flex-wrap items-center gap-x-4 gap-y-3 border p-4"
        >
          <CalendarCheck
            aria-hidden
            className="text-warning size-5 shrink-0 self-start"
          />

          <div className="min-w-[12rem] flex-1">
            <p className="text-text-primary font-semibold">
              {comInicialMaiuscula(
                format(parseISO(`${mes.mes}-01`), "MMMM 'de' yyyy", {
                  locale: ptBR,
                }),
              )}{" "}
              chegou
            </p>
            {/* OS DOIS NÚMEROS NA MESMA LINHA, e o primeiro é o que cobra: "4
                de 18" diz se a sessão de aprovação é longa ou se falta pouco.
                O total vem do mês inteiro e não do que sobrou — é o contador
                das abas de Pedidos pela quarta vez. */}
            <p className="text-text-secondary text-sm tabular-nums">
              <span className="text-text-primary font-semibold">
                {mes.esperando}
              </span>{" "}
              {mes.esperando === 1 ? "peça" : "peças"}{" "}
              {comoEquipe ? "esperando o cliente" : "esperando você"} ·{" "}
              {mes.pecas} {mes.pecas === 1 ? "peça" : "peças"} no mês
            </p>
          </div>

          <Button asChild className="shrink-0">
            <Link href={`${base}/social-media?mes=${mes.mes}`}>
              {comoEquipe ? "Ver o social do mês" : "Aprovar o social do mês"}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </Button>
        </div>
      ))}
    </section>
  );
}

/** `MMMM` devolve o mês em minúscula; aqui ele abre a frase. */
function comInicialMaiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
