"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { chamarEMostrar } from "@/lib/acoes/cliente";
import type { TipoDeEntregavel } from "@/lib/dados/campanhas";

import {
  apagarTipoDeEntregavel,
  criarTipoDeEntregavel,
  mudarTipoDeEntregavel,
} from "./acoes";

const TODAS = "todas";

/**
 * O CADASTRO DOS TIPOS DE ENTREGÁVEL (0167). Um tipo vale para UMA conta ou
 * para todas; desativar tira da lista sem apagar o que já foi usado.
 */
export function CadastroDeTipos({
  tipos,
  contas,
  podeEditar,
  podeApagar,
}: {
  tipos: TipoDeEntregavel[];
  contas: { id: string; nome: string }[];
  podeEditar: boolean;
  podeApagar: boolean;
}) {
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();
  const [nome, setNome] = useState("");
  const [conta, setConta] = useState(TODAS);

  function agir(acao: () => Promise<{ ok: boolean }>, depois?: () => void) {
    iniciar(async () => {
      const r = await acao();
      if (r.ok) {
        depois?.();
        router.refresh();
      }
    });
  }

  const grupos = new Map<string, TipoDeEntregavel[]>();
  for (const tipo of tipos) {
    const chave = tipo.cliente ?? "Todas as contas";
    grupos.set(chave, [...(grupos.get(chave) ?? []), tipo]);
  }
  const ordenados = [...grupos].sort(([a], [b]) =>
    a === "Todas as contas" ? -1 : b === "Todas as contas" ? 1 : a.localeCompare(b),
  );

  return (
    <div className="space-y-6">
      {podeEditar ? (
        <div
          className="bg-surface-card rounded-card shadow-cartao grid items-end gap-4 border p-5 sm:grid-cols-[1fr_260px_auto]"
          data-tour="tipos-novo"
        >
          <div className="space-y-1.5">
            <Label htmlFor="novo-tipo">Nome do tipo</Label>
            <Input
              id="novo-tipo"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Faixa de gôndola"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Vale para</Label>
            <Select value={conta} onValueChange={setConta}>
              <SelectTrigger className="w-full" aria-label="Para qual conta">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODAS}>Todas as contas</SelectItem>
                {contas.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            disabled={ocupado || nome.trim().length < 2}
            onClick={() =>
              agir(
                () =>
                  chamarEMostrar(() =>
                    criarTipoDeEntregavel(nome, conta === TODAS ? null : conta),
                  ),
                () => setNome(""),
              )
            }
          >
            <Plus className="size-4" /> Cadastrar
          </Button>
        </div>
      ) : null}

      {tipos.length === 0 ? (
        <EmptyState
          title="Nenhum tipo cadastrado"
          description="Cadastre os tipos de entregável que a agência produz — para uma conta ou para todas."
        />
      ) : (
        ordenados.map(([grupo, lista]) => (
          <section
            key={grupo}
            className="bg-surface-card rounded-card shadow-cartao border p-5"
          >
            <h2 className="mb-3 text-base font-bold">{grupo}</h2>
            <ul className="divide-y">
              {lista.map((tipo) => (
                <li key={tipo.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <NomeDoTipo
                    tipo={tipo}
                    podeEditar={podeEditar}
                    aoSalvar={(novo) =>
                      agir(() =>
                        chamarEMostrar(() =>
                          mudarTipoDeEntregavel(tipo.id, { nome: novo }),
                        ),
                      )
                    }
                  />
                  <label className="text-text-secondary flex items-center gap-2 text-sm">
                    <Switch
                      checked={tipo.ativo}
                      disabled={!podeEditar || ocupado}
                      onCheckedChange={(ativo) =>
                        agir(() =>
                          chamarEMostrar(() =>
                            mudarTipoDeEntregavel(tipo.id, { ativo }),
                          ),
                        )
                      }
                    />
                    {tipo.ativo ? "Em uso" : "Desativado"}
                  </label>
                  {podeApagar ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Apagar ${tipo.nome}`}
                      disabled={ocupado}
                      onClick={() => {
                        if (!window.confirm(`Apagar o tipo "${tipo.nome}"?`)) return;
                        agir(() =>
                          chamarEMostrar(() => apagarTipoDeEntregavel(tipo.id)),
                        );
                      }}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function NomeDoTipo({
  tipo,
  podeEditar,
  aoSalvar,
}: {
  tipo: TipoDeEntregavel;
  podeEditar: boolean;
  aoSalvar: (nome: string) => void;
}) {
  const [valor, setValor] = useState(tipo.nome);
  if (!podeEditar) {
    return <span className="min-w-0 flex-1 font-medium">{tipo.nome}</span>;
  }
  return (
    <Input
      value={valor}
      onChange={(e) => setValor(e.target.value)}
      onBlur={() => {
        const limpo = valor.trim();
        if (limpo && limpo !== tipo.nome) aoSalvar(limpo);
        else setValor(tipo.nome);
      }}
      aria-label={`Nome do tipo ${tipo.nome}`}
      className="bg-card min-w-0 flex-1"
    />
  );
}
