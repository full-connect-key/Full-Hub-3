"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { chamarAcao } from "@/lib/acoes/cliente";

import { entrarNoFinanceiro } from "./acoes";

/** O segundo login do Financeiro (0221): a senha da conta, de novo. */
export function EntrarNoFinanceiro() {
  const router = useRouter();
  const [senha, setSenha] = useState("");
  const [entrando, entrar] = useTransition();

  function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    entrar(async () => {
      const r = await chamarAcao(() => entrarNoFinanceiro(senha));
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setSenha("");
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={enviar}
      className="bg-surface-card rounded-card shadow-cartao mx-auto mt-10 max-w-sm space-y-4 border p-6"
    >
      <div className="flex items-center gap-2">
        <LockKeyhole aria-hidden className="text-text-muted size-5" />
        <h1 className="text-lg font-semibold">Entrar no Financeiro</h1>
      </div>
      <p className="text-text-secondary text-sm">
        Digite a senha da sua conta de novo. A liberação vale por 30 minutos.
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="senha-financeiro">Senha</Label>
        <Input
          id="senha-financeiro"
          type="password"
          autoComplete="current-password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
        />
      </div>
      <Button type="submit" className="w-full" disabled={entrando || !senha}>
        {entrando ? (
          <Loader2 aria-hidden className="size-4 animate-spin" />
        ) : null}
        Entrar
      </Button>
    </form>
  );
}
