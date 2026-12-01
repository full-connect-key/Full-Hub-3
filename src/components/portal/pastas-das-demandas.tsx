"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderPlus,
  Pencil,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import {
  apagarPasta,
  criarPasta,
  moverDemanda,
  renomearPasta,
} from "@/app/(cliente)/portal/_actions/pastas";
import { CartaoDaDemanda } from "@/components/portal/demandas-em-andamento";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { chamarAcao } from "@/lib/acoes/cliente";
import type { Resultado } from "@/lib/acoes/tipos";
import type {
  DemandaNoPortal,
  PastaDoPortal,
} from "@/lib/dados/demandas-do-portal";

const SEM_PASTA = "__sem_pasta__";

/**
 * AS DEMANDAS EM PASTAS (0193) — pedido do usuário: o cliente cria pastas e
 * coloca as demandas dentro. "Sem pasta" vem primeiro, e só aparece quando
 * tem demanda ou quando ainda não há pasta nenhuma. Apagar a pasta devolve
 * as demandas para "Sem pasta".
 */
export function PastasDasDemandas({
  demandas,
  pastas,
  pastaDaDemanda,
  clienteId,
  base,
  comoEquipe,
}: {
  demandas: DemandaNoPortal[];
  pastas: PastaDoPortal[];
  pastaDaDemanda: Record<string, string>;
  clienteId: string | null;
  base: string;
  comoEquipe: boolean;
}) {
  const router = useRouter();
  const [, iniciar] = useTransition();
  const [criando, setCriando] = useState(false);
  const [nomeNovo, setNomeNovo] = useState("");
  const [fechadas, setFechadas] = useState<Set<string>>(new Set());

  if (demandas.length === 0) return null;

  const existe = new Set(pastas.map((p) => p.id));
  const semPasta = demandas.filter(
    (d) => !existe.has(pastaDaDemanda[d.id] ?? ""),
  );

  function executar<T>(acao: () => Promise<Resultado<T>>) {
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) toast.error(r.error);
      else {
        toast.success(r.mensagem);
        router.refresh();
      }
    });
  }

  function criar() {
    if (!clienteId) return;
    const nome = nomeNovo;
    executar(() => chamarAcao(() => criarPasta(clienteId, nome)));
    setNomeNovo("");
    setCriando(false);
  }

  function alternar(id: string) {
    setFechadas((atual) => {
      const nova = new Set(atual);
      if (nova.has(id)) nova.delete(id);
      else nova.add(id);
      return nova;
    });
  }

  function seletor(demanda: DemandaNoPortal) {
    if (pastas.length === 0) return null;
    return (
      <Select
        value={
          existe.has(pastaDaDemanda[demanda.id] ?? "")
            ? pastaDaDemanda[demanda.id]
            : SEM_PASTA
        }
        onValueChange={(valor) =>
          executar(() =>
            chamarAcao(() =>
              moverDemanda(demanda.id, valor === SEM_PASTA ? null : valor),
            ),
          )
        }
      >
        <SelectTrigger
          className="h-8 w-full text-xs"
          aria-label={`Mover ${demanda.titulo} para uma pasta`}
        >
          <Folder aria-hidden className="size-3.5" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={SEM_PASTA}>Sem pasta</SelectItem>
          {pastas.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  function grade(lista: DemandaNoPortal[]) {
    return (
      <ul className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {lista.map((demanda) => (
          <li key={demanda.id}>
            <CartaoDaDemanda
              demanda={demanda}
              base={base}
              comoEquipe={comoEquipe}
              rodape={seletor(demanda)}
            />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div data-tour="portal-demandas" className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {criando ? (
          <form
            className="flex w-full items-center gap-2 sm:w-auto"
            onSubmit={(e) => {
              e.preventDefault();
              criar();
            }}
          >
            <Input
              autoFocus
              value={nomeNovo}
              onChange={(e) => setNomeNovo(e.target.value)}
              placeholder="Nome da pasta"
              aria-label="Nome da pasta"
              maxLength={80}
              className="h-9 sm:w-56"
            />
            <Button type="submit" size="sm" disabled={!nomeNovo.trim()}>
              Criar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setCriando(false)}
            >
              Cancelar
            </Button>
          </form>
        ) : clienteId ? (
          <Button variant="outline" size="sm" onClick={() => setCriando(true)}>
            <FolderPlus aria-hidden />
            Nova pasta
          </Button>
        ) : null}
      </div>

      {semPasta.length > 0 ? (
        <section className="space-y-3">
          {pastas.length > 0 ? (
            <h3 className="text-text-secondary text-sm font-semibold">
              Sem pasta
              <span className="text-text-muted ml-2 font-normal tabular-nums">
                {semPasta.length}
              </span>
            </h3>
          ) : null}
          {grade(semPasta)}
        </section>
      ) : null}

      {pastas.map((pasta) => {
        const dentro = demandas.filter(
          (d) => pastaDaDemanda[d.id] === pasta.id,
        );
        const aberta = !fechadas.has(pasta.id);
        return (
          <section key={pasta.id} className="space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => alternar(pasta.id)}
                aria-expanded={aberta}
                className="text-text-primary hover:text-foreground flex min-w-0 items-center gap-2 text-sm font-semibold"
              >
                {aberta ? (
                  <ChevronDown aria-hidden className="size-4 shrink-0" />
                ) : (
                  <ChevronRight aria-hidden className="size-4 shrink-0" />
                )}
                <Folder
                  aria-hidden
                  className="text-accent-strong size-4 shrink-0"
                />
                <span className="truncate">{pasta.nome}</span>
                <span className="text-text-muted font-normal tabular-nums">
                  {dentro.length}
                </span>
              </button>
              <MenuDaPasta
                pasta={pasta}
                aoRenomear={(nome) =>
                  executar(() =>
                    chamarAcao(() => renomearPasta(pasta.id, nome)),
                  )
                }
                aoApagar={() =>
                  executar(() => chamarAcao(() => apagarPasta(pasta.id)))
                }
              />
            </div>
            {aberta ? (
              dentro.length > 0 ? (
                grade(dentro)
              ) : (
                <p className="text-text-muted text-sm">
                  Pasta vazia. Use o “Mover para” de uma demanda para colocá-la
                  aqui.
                </p>
              )
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

function MenuDaPasta({
  pasta,
  aoRenomear,
  aoApagar,
}: {
  pasta: PastaDoPortal;
  aoRenomear: (nome: string) => void;
  aoApagar: () => void;
}) {
  const [renomeando, setRenomeando] = useState(false);
  const [nome, setNome] = useState(pasta.nome);

  if (renomeando) {
    return (
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          aoRenomear(nome);
          setRenomeando(false);
        }}
      >
        <Input
          autoFocus
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          aria-label="Novo nome da pasta"
          maxLength={80}
          className="h-8 w-48"
        />
        <Button type="submit" size="sm" disabled={!nome.trim()}>
          Salvar
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setRenomeando(false)}
        >
          Cancelar
        </Button>
      </form>
    );
  }

  return (
    <div className="flex items-center">
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={`Renomear a pasta ${pasta.nome}`}
        onClick={() => setRenomeando(true)}
      >
        <Pencil aria-hidden />
      </Button>
      <ConfirmDialog
        title={`Apagar a pasta “${pasta.nome}”?`}
        description="As demandas de dentro não são apagadas: elas voltam para Sem pasta."
        confirmLabel="Apagar pasta"
        onConfirm={aoApagar}
        trigger={
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`Apagar a pasta ${pasta.nome}`}
          >
            <Trash2 aria-hidden />
          </Button>
        }
      />
    </div>
  );
}
