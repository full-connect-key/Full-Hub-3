"use client";

import { useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function SenhaDoPrimeiroAcesso({ senha }: { senha: string }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(senha);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Sem permissão de área de transferência: a senha continua visível e
      // selecionável logo abaixo.
      setCopiado(false);
    }
  }

  return (
    <Alert variant="warning">
      <KeyRound />
      <AlertTitle>Senha provisória — anote agora</AlertTitle>
      <AlertDescription className="space-y-2">
        <div className="flex w-full flex-wrap items-center gap-2">
          <code className="bg-muted flex-1 rounded border px-3 py-2 font-mono text-sm tracking-wider">
            {senha}
          </code>
          <Button type="button" variant="outline" size="sm" onClick={copiar}>
            {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copiado ? "Copiada" : "Copiar"}
          </Button>
        </div>
        <p>
          Passe para a pessoa. No primeiro acesso, o sistema pede que ela escolha a senha dela — e
          esta deixa de valer.
        </p>
        <p className="text-xs">
          Ela aparece só desta vez. Se esta tela fechar antes de você copiar, use “Esqueci minha
          senha” na tela de login.
        </p>
      </AlertDescription>
    </Alert>
  );
}
