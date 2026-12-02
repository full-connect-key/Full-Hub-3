import Link from "next/link";
import { FileEdit } from "lucide-react";

import { rotinasAgendadas } from "@/lib/dados/rotinas";
import { rascunhosAExpirar } from "@/lib/dados/tasks";

export async function RascunhosAExpirar() {
  const [rascunhos, agendadas] = await Promise.all([
    rascunhosAExpirar(),
    rotinasAgendadas(),
  ]);
  if (rascunhos.length === 0) return null;

  return (
    <section className="bg-warning-soft rounded-card border p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <FileEdit aria-hidden className="size-4" />
        {rascunhos.length === 1
          ? "Um rascunho seu está parado há uma semana"
          : `${rascunhos.length} rascunhos seus estão parados há uma semana`}
      </h2>

      <p className="text-text-secondary mt-1 text-sm">
        Ninguém mais vê um rascunho além de você.{" "}
        {agendadas
          ? "Rascunho parado há mais de sete dias é apagado durante a noite — termine e clique em Criar task, se ainda quiser."
          : "E o Full Hub não apaga sozinho: termine e clique em Criar task, ou apague pelo fim da página."}
      </p>

      <ul className="mt-3 space-y-1">
        {rascunhos.map((r) => (
          <li key={r.id}>
            <Link
              href={`/painel/gestao-tasks/${r.id}`}
              className="text-accent-strong text-sm hover:underline"
            >
              {r.titulo || "Sem título"}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
