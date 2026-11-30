"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, MessageSquareWarning } from "lucide-react";

import { decidirArquivos } from "@/app/(cliente)/portal/_actions/conteudo";
import { useEmNomeDoCliente } from "@/components/portal/em-nome-do-cliente";
import { ImagemAssinada } from "@/components/shared/imagem-assinada";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { chamarEMostrar } from "@/lib/acoes/cliente";

export type ArquivoNaDecisao = {
  caminho: string;
  nome: string;
  url: string | null;
  aprovadoAntes: boolean;
};

type Escolha = { decisao: "aprovado" | "ajuste" | null; comentario: string };

/**
 * A DECISÃO ARQUIVO POR ARQUIVO (0186) — pedido do usuário: a entrega tem mais
 * de um arquivo (o mesmo material em dois formatos) e "eu posso aprovar uma e
 * não aprovar outra".
 *
 * Ela toma o lugar dos três botões quando a entrega tem mais de um arquivo.
 * Cada linha é um arquivo, na mesma ordem e com o mesmo número da faixa de
 * miniaturas da prévia. A peça só fica aprovada quando TODOS estão aprovados;
 * um ajuste em qualquer um devolve a peça à equipe, com o que foi dito de
 * cada arquivo — e o que já foi aprovado não precisa ser decidido de novo.
 */
export function DecisaoPorArquivo({
  rodadaId,
  arquivos,
  somenteLeitura = false,
}: {
  rodadaId: string;
  arquivos: ArquivoNaDecisao[];
  somenteLeitura?: boolean;
}) {
  const router = useRouter();
  const emNomeDoCliente = useEmNomeDoCliente();
  const travado = somenteLeitura && !emNomeDoCliente;
  const [enviando, iniciar] = useTransition();
  const [escolhas, setEscolhas] = useState<Record<string, Escolha>>(() =>
    Object.fromEntries(
      arquivos.map((a) => [
        a.caminho,
        { decisao: a.aprovadoAntes ? "aprovado" : null, comentario: "" } as Escolha,
      ]),
    ),
  );

  const mudar = (caminho: string, parte: Partial<Escolha>) =>
    setEscolhas((atuais) => ({
      ...atuais,
      [caminho]: { ...atuais[caminho], ...parte },
    }));

  const faltam = arquivos.filter((a) => escolhas[a.caminho]?.decisao === null).length;
  const semMotivo = arquivos.some(
    (a) =>
      escolhas[a.caminho]?.decisao === "ajuste" &&
      escolhas[a.caminho].comentario.trim().length === 0,
  );
  const comAjuste = arquivos.some((a) => escolhas[a.caminho]?.decisao === "ajuste");

  function enviar() {
    iniciar(async () => {
      const r = await chamarEMostrar(() =>
        decidirArquivos(
          rodadaId,
          arquivos.map((a) => ({
            arquivo: a.caminho,
            decisao: escolhas[a.caminho].decisao!,
            comentario: escolhas[a.caminho].comentario,
          })),
        ),
      );
      if (r.ok) router.refresh();
    });
  }

  return (
    <div className="w-full space-y-3">
      <p className="text-sm font-bold">
        Esta entrega tem {arquivos.length} arquivos. Decida cada um.
      </p>

      <ul className="space-y-2">
        {arquivos.map((arquivo, i) => {
          const escolha = escolhas[arquivo.caminho];
          return (
            <li key={arquivo.caminho} className="bg-muted space-y-2 rounded-xl p-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="bg-card relative size-14 shrink-0 overflow-hidden rounded-lg">
                  {arquivo.url ? (
                    <ImagemAssinada src={arquivo.url} alt="" className="object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {i + 1}. {arquivo.nome}
                  </p>
                  {arquivo.aprovadoAntes ? (
                    <p className="text-success text-xs font-medium">
                      Você já aprovou este arquivo
                    </p>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={escolha.decisao === "aprovado" ? "default" : "outline"}
                    aria-pressed={escolha.decisao === "aprovado"}
                    disabled={travado || enviando}
                    onClick={() => mudar(arquivo.caminho, { decisao: "aprovado" })}
                  >
                    <Check aria-hidden className="size-4" />
                    Aprovar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={escolha.decisao === "ajuste" ? "default" : "outline"}
                    aria-pressed={escolha.decisao === "ajuste"}
                    disabled={travado || enviando}
                    onClick={() => mudar(arquivo.caminho, { decisao: "ajuste" })}
                  >
                    <MessageSquareWarning aria-hidden className="size-4" />
                    Pedir ajuste
                  </Button>
                </div>
              </div>
              {escolha.decisao === "ajuste" ? (
                <Textarea
                  rows={2}
                  value={escolha.comentario}
                  onChange={(e) => mudar(arquivo.caminho, { comentario: e.target.value })}
                  placeholder={`O que precisa mudar em ${arquivo.nome}?`}
                  aria-label={`O que precisa mudar em ${arquivo.nome}`}
                  className="bg-card"
                />
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-text-muted text-sm">
          {travado
            ? "A decisão é do cliente, ou de um sócio em nome dele."
            : faltam > 0
              ? faltam === 1
                ? "Falta decidir 1 arquivo."
                : `Falta decidir ${faltam} arquivos.`
              : comAjuste
                ? "A entrega volta para a equipe ajustar o que você apontou."
                : "Todos aprovados: a entrega fica aprovada."}
        </p>
        <Button
          type="button"
          disabled={travado || enviando || faltam > 0 || semMotivo}
          onClick={enviar}
        >
          Enviar decisão
        </Button>
      </div>
    </div>
  );
}
