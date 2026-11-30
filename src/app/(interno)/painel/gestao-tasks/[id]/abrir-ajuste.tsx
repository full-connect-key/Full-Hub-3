"use client";

import { OpcaoDePessoa } from "@/components/shared/opcao-de-pessoa";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Undo2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { chamarEMostrar } from "@/lib/acoes/cliente";
import type { Pessoa } from "@/lib/dados/tasks";
import { cn } from "@/lib/utils";

import { abrirAjuste } from "../acoes-de-aprovacao";

type Escopo = "conteudo" | "arte" | "ambos";

const ESCOPOS: { chave: Escopo; rotulo: string }[] = [
  { chave: "conteudo", rotulo: "Conteúdo" },
  { chave: "arte", rotulo: "Arte" },
  { chave: "ambos", rotulo: "Conteúdo e arte" },
];

/**
 * O AJUSTE VOLTA PARA O FLUXO COMO UMA V2. Quem triou o pedido diz onde está o
 * erro — conteúdo, arte ou os dois — e para quem volta; a tela cria a etapa de
 * ajuste de cada um, com o conteúdo antes da arte quando são os dois.
 */
export function AbrirAjuste({
  subtaskId,
  equipe,
  responsavelAtual,
  aoAbrir,
}: {
  subtaskId: string;
  equipe: Pessoa[];
  /** Quem entregou a etapa: a sugestão para a arte. */
  responsavelAtual: string | null;
  aoAbrir?: () => void;
}) {
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();
  const [escopo, setEscopo] = useState<Escopo>("arte");
  const [conteudoId, setConteudoId] = useState("");
  const [arteId, setArteId] = useState(responsavelAtual ?? "");

  const querConteudo = escopo !== "arte";
  const querArte = escopo !== "conteudo";
  const pronto =
    (!querConteudo || conteudoId !== "") && (!querArte || arteId !== "");

  const pessoa = (
    rotulo: string,
    valor: string,
    aoMudar: (id: string) => void,
  ) => (
    <label className="block space-y-1.5 text-sm">
      <span className="text-text-secondary">{rotulo}</span>
      <Select value={valor} onValueChange={aoMudar}>
        <SelectTrigger aria-label={rotulo} className="bg-card w-full">
          <SelectValue placeholder="Escolha a pessoa" />
        </SelectTrigger>
        <SelectContent>
          {equipe.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              <OpcaoDePessoa pessoa={p} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );

  return (
    <section className="bg-warning-soft space-y-4 rounded-xl border p-4">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <Undo2 aria-hidden className="size-4" />
          Abrir o ajuste desta etapa
        </h3>
        <p className="text-text-secondary mt-1 text-sm">
          Diga onde está o erro. Cada parte volta como uma etapa nova, para
          quem vai refazer; depois de corrigida, ela segue para a validação do
          Atendimento, que faz a entrega.
        </p>
      </div>

      <div
        role="group"
        aria-label="Onde está o erro"
        className="bg-card inline-flex rounded-lg border p-0.5 text-sm"
      >
        {ESCOPOS.map((e) => (
          <button
            key={e.chave}
            type="button"
            aria-pressed={escopo === e.chave}
            onClick={() => setEscopo(e.chave)}
            className={cn(
              "rounded-md px-3 py-1.5 font-medium",
              escopo === e.chave
                ? "bg-action text-action-foreground"
                : "text-text-secondary hover:bg-muted",
            )}
          >
            {e.rotulo}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {querConteudo
          ? pessoa("Quem refaz o conteúdo", conteudoId, setConteudoId)
          : null}
        {querArte ? pessoa("Quem refaz a arte", arteId, setArteId) : null}
      </div>

      {escopo === "ambos" ? (
        <p className="text-text-secondary text-xs">
          O conteúdo vem primeiro; a arte só é liberada depois dele.
        </p>
      ) : null}

      <Button
        type="button"
        disabled={ocupado || !pronto}
        onClick={() =>
          iniciar(async () => {
            const r = await chamarEMostrar(() =>
              abrirAjuste(subtaskId, {
                escopo,
                conteudoId: querConteudo ? conteudoId : null,
                arteId: querArte ? arteId : null,
              }),
            );
            if (r.ok) {
              aoAbrir?.();
              router.refresh();
            }
          })
        }
      >
        Abrir o ajuste
      </Button>
    </section>
  );
}
