"use client";

import { OpcaoDePessoa } from "@/components/shared/opcao-de-pessoa";
import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TABELAS_AUDITADAS, rotuloDaTabela } from "@/lib/dominio/auditoria";

const TODAS = "todas";

export function FiltrosDaAuditoria({
  pessoas,
}: {
  pessoas: { id: string; nome: string; avatar_url?: string | null }[];
}) {
  const router = useRouter();
  const parametros = useSearchParams();

  function trocar(chave: string, valor: string) {
    const novos = new URLSearchParams(parametros.toString());
    if (valor === TODAS) novos.delete(chave);
    else novos.set(chave, valor);
    router.push(`/painel/auditoria?${novos.toString()}`);
  }

  const temFiltro =
    parametros.has("tabela") ||
    parametros.has("quem") ||
    parametros.has("de") ||
    parametros.has("ate") ||
    parametros.has("busca");

  return (
    <div className="flex flex-wrap items-end gap-2">
      <Busca />
      <label className="flex flex-col gap-1">
        <span className="text-muted-foreground text-xs font-medium">O quê</span>
        <Select
          value={parametros.get("tabela") ?? TODAS}
          onValueChange={(v) => trocar("tabela", v)}
        >
          <SelectTrigger aria-label="Tabela" className="w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODAS}>Tudo</SelectItem>
            {TABELAS_AUDITADAS.map((tabela) => (
              <SelectItem key={tabela} value={tabela}>
                {rotuloDaTabela(tabela)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-muted-foreground text-xs font-medium">Quem</span>
        <Select
          value={parametros.get("quem") ?? TODAS}
          onValueChange={(v) => trocar("quem", v)}
        >
          <SelectTrigger aria-label="Quem mexeu" className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODAS}>Qualquer pessoa</SelectItem>
            {pessoas.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                <OpcaoDePessoa pessoa={p} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-muted-foreground text-xs font-medium">De</span>
        <input
          type="date"
          className="border-input bg-transparent h-9 rounded-md border px-3 text-sm"
          defaultValue={parametros.get("de") ?? ""}
          onChange={(e) => trocar("de", e.target.value || TODAS)}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-muted-foreground text-xs font-medium">Até</span>
        <input
          type="date"
          className="border-input bg-transparent h-9 rounded-md border px-3 text-sm"
          defaultValue={parametros.get("ate") ?? ""}
          onChange={(e) => trocar("ate", e.target.value || TODAS)}
        />
      </label>

      {temFiltro ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push("/painel/auditoria")}
        >
          Limpar
        </Button>
      ) : null}
    </div>
  );
}

function Busca() {
  const router = useRouter();
  const parametros = useSearchParams();
  const naUrl = parametros.get("busca") ?? "";

  function enviar(valor: string) {
    const limpo = valor.trim();
    if (limpo === naUrl) return;

    const novos = new URLSearchParams(parametros.toString());
    if (limpo === "") novos.delete("busca");
    else novos.set("busca", limpo);
    router.push(`/painel/auditoria?${novos.toString()}`);
  }

  return (
    <label className="flex flex-col gap-1">
      <span className="text-muted-foreground text-xs font-medium">Procurar</span>
      <div className="relative">
        <Search
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
        />
        <Input
          key={naUrl}
          defaultValue={naUrl}
          type="search"
          aria-label="Procurar na auditoria"
          placeholder="Nome, cliente, valor…"
          className="h-9 w-56 pl-8"
          onBlur={(e) => enviar(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              enviar(e.currentTarget.value);
            }
          }}
        />
      </div>
    </label>
  );
}
