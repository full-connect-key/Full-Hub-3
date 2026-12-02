"use client";

import { useState } from "react";
import { ExternalLink, Search } from "lucide-react";

import { LogoDaConta } from "@/components/shared/logo-da-conta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PortalDeCliente } from "@/lib/dados/portais-de-clientes";

/** Acima disto, procurar é mais rápido que percorrer a grade com os olhos. */
const LIMITE_PARA_BUSCA = 8;

export function PortaisDeClientes({
  clientes,
}: {
  clientes: PortalDeCliente[];
}) {
  const [busca, setBusca] = useState("");

  const termo = busca.trim().toLowerCase();
  const visiveis = termo
    ? clientes.filter(
        (c) =>
          c.nome_empresa.toLowerCase().includes(termo) || c.slug.includes(termo.replace(/\s+/g, "-")),
      )
    : clientes;

  return (
    <section className="space-y-3">
      {clientes.length > LIMITE_PARA_BUSCA ? (
        <div className="relative max-w-sm">
          <Search
            aria-hidden
            className="text-text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="Buscar cliente"
            aria-label="Buscar cliente"
            className="pl-9"
          />
        </div>
      ) : null}

      {clientes.length === 0 ? (
        <p className="text-text-secondary rounded-card border border-dashed p-6 text-center text-sm">
          Nenhum cliente ativo cadastrado.
        </p>
      ) : visiveis.length === 0 ? (
        <p className="text-text-secondary rounded-card border border-dashed p-6 text-center text-sm">
          Nenhum cliente com “{busca.trim()}”.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visiveis.map((cliente) => (
            <li
              key={cliente.id}
              className="bg-surface-card rounded-card shadow-cartao flex items-center gap-3 border p-4"
            >
              <LogoDaConta
                nome={cliente.nome_empresa}
                src={cliente.fotoAssinada}
                tamanho="lg"
              />

              <span className="flex min-w-0 flex-col leading-tight">
                <span className="text-text-primary truncate text-sm font-medium">
                  {cliente.nome_empresa}
                </span>
                <span className="text-text-muted truncate text-xs">/{cliente.slug}</span>
              </span>

              <Button asChild size="sm" className="ml-auto shrink-0">
                <a
                  href={`/portal/${cliente.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Abrir o portal de ${cliente.nome_empresa} em uma nova aba`}
                >
                  Abrir Portal
                  <ExternalLink aria-hidden className="size-3.5" />
                </a>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
