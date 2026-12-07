"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Compass, PartyPopper } from "lucide-react";
import { toast } from "sonner";

import { dispensarPrimeiroPasso } from "@/app/(interno)/painel/_actions/primeiros-passos";
import { useTour } from "@/components/tour/provedor-do-tour";
import { Button } from "@/components/ui/button";
import { chamarAcao } from "@/lib/acoes/cliente";
import { ANCORAS, ancora } from "@/lib/tour/ancoras";
import type { PrimeirosPassos as Dados } from "@/lib/dados/primeiros-passos";
import type { Tour } from "@/lib/tour/passos";

export function PrimeirosPassos({ dados, tour }: { dados: Dados; tour: Tour }) {
  const { comecar, andando } = useTour();
  const [gravando, comecarTransicao] = useTransition();
  const [mexendo, setMexendo] = useState<string | null>(null);

  // A CAIXA SEGUE O SERVIDOR, e não um estado otimista: é a forma de
  // `corrente-do-post.tsx`, e aqui ela é a honesta — enquanto a escrita não
  // volta, a caixa desligada diz que está gravando, e uma caixa que já virou
  // afirmaria o que o banco ainda não aceitou.
  function dispensar(chave: string, dispensado: boolean) {
    setMexendo(chave);
    comecarTransicao(async () => {
      const r = await chamarAcao(() => dispensarPrimeiroPasso(chave, dispensado));
      setMexendo(null);
      if (r.ok) toast.success(r.mensagem);
      else toast.error(r.error);
    });
  }

  if (dados.pendentes === 0 && !dados.recemChegada) return null;

  if (dados.pendentes === 0) {
    return (
      <section
        aria-labelledby="primeiros-passos"
        className="bg-success-soft rounded-card shadow-cartao flex items-start gap-3 border border-transparent p-4"
        {...ancora(ANCORAS.primeirosPassos)}
      >
        <PartyPopper aria-hidden className="text-success mt-0.5 size-5 shrink-0" />
        <div>
          <h2 id="primeiros-passos" className="font-medium">
            Primeiros passos, todos feitos.
          </h2>
          <p className="text-text-muted mt-1 text-sm">
            Bem-vindo de verdade. Daqui para a frente esta tela é o que está te
            esperando.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="primeiros-passos"
      className="bg-card rounded-card shadow-cartao border p-4"
      {...ancora(ANCORAS.primeirosPassos)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="primeiros-passos" className="font-semibold">
          Primeiros passos
        </h2>
        {/* A CONTAGEM FICA NO CABEÇALHO, como em todo grupo deste produto: ela
            é o que diz o tamanho do que falta antes de a pessoa ler a lista. */}
        <p className="text-text-muted text-sm tabular-nums">
          {dados.itens.length - dados.pendentes} de {dados.itens.length}
        </p>
      </div>

      <ul className="mt-3 space-y-1">
        {dados.itens.map((item) => (
          <li key={item.chave} className="flex items-center gap-2.5 text-sm">
            {item.derivado ? (
              <span className="bg-success-soft text-success flex size-4 shrink-0 items-center justify-center rounded-md">
                <Check aria-hidden className="size-3" />
              </span>
            ) : (
              <input
                type="checkbox"
                className="accent-brand size-4 shrink-0"
                checked={item.feito}
                disabled={gravando && mexendo === item.chave}
                onChange={(e) => dispensar(item.chave, e.target.checked)}
                aria-label={
                  item.feito
                    ? `Desmarcar "${item.titulo}" e voltar para a lista`
                    : `Marcar "${item.titulo}" como já sei fazer`
                }
              />
            )}

            {item.feito ? (
              <span className="text-text-muted line-through">{item.titulo}</span>
            ) : item.href ? (
              <Link
                href={item.href}
                className="text-text-primary hover:text-accent-strong hover:underline"
              >
                {item.titulo}
              </Link>
            ) : (
              <span className="text-text-primary">{item.titulo}</span>
            )}

            {/* `· já sei` SÓ NO DISPENSADO, e é ele que impede a lista de
                afirmar o que não aconteceu: sem a palavra, o item riscado
                diria que a foto foi subida. No derivado-feito ele não entra —
                ali o fato é o fato, e a frase seria ruído em toda linha. */}
            {item.feito && !item.derivado ? (
              <span className="text-text-muted shrink-0 text-xs">· já sei</span>
            ) : null}

            {/* O ÚNICO ITEM COM BOTÃO é o do tour, porque ele não é uma tela:
                um link para uma rota qualquer não começaria tour nenhum. */}
            {item.chave === "tour" && !item.feito ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="ml-auto"
                disabled={andando}
                onClick={() => comecar(tour)}
              >
                <Compass aria-hidden />
                Começar
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
