import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Download, ExternalLink, FileText, FolderOpen, Lock } from "lucide-react";

import { ArteComMarcas } from "@/components/shared/arte-com-marcas";
import { ImagemAssinada } from "@/components/shared/imagem-assinada";

import { EmptyState } from "@/components/shared/empty-state";
import { UserAvatar } from "@/components/shared/user-avatar";
import { formatoDoArquivo } from "@/lib/dominio/arquivos";
import { folhas } from "@/lib/dominio/tasks";
import type { SubtarefaDetalhada } from "@/lib/dados/tasks";

const EH_IMAGEM = /\.(jpe?g|png|gif|webp|avif)$/i;

export function ArquivosDaEntrega({
  subtarefas,
}: {
  subtarefas: SubtarefaDetalhada[];
}) {
  const comArquivo = folhas(subtarefas).filter((s) => s.entregas.length > 0);
  const quantos = comArquivo.reduce((soma, s) => soma + s.entregas.length, 0);

  return (
    <section className="space-y-3" id="arquivos-da-entrega">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Arquivos da entrega</h2>
        {/* A CONTAGEM FICA NO CABEÇALHO e não num ladrilho: a lista logo
            abaixo É esse número, item por item — é o cartão de "11 entregues"
            com sete na lista embaixo, que o Resumo da Agência já pagou. */}
        {quantos > 0 ? (
          <span className="text-text-muted text-xs tabular-nums">
            {quantos} {quantos === 1 ? "arquivo" : "arquivos"} em{" "}
            {comArquivo.length} {comArquivo.length === 1 ? "etapa" : "etapas"}
          </span>
        ) : null}
      </div>

      {comArquivo.length === 0 ? (
        /* O VAZIO DIZ ONDE SE ANEXA, em vez de só dizer que não há nada.
           Anexar mora no painel da etapa, que é onde o trabalho está — e sem
           esta frase a pessoa procura um botão nesta seção e não acha. */
        <EmptyState
          icon={FolderOpen}
          title="Nada entregue ainda"
          description="Os arquivos são anexados dentro de cada etapa, em Subtarefas — e aparecem aqui, todos juntos."
          className="bg-card rounded-card shadow-cartao border-solid"
        />
      ) : (
        <ul className="space-y-3">
          {comArquivo.map((sub) => (
            <li
              key={sub.id}
              className="bg-surface-card rounded-card shadow-cartao space-y-2 border p-3.5"
            >
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {sub.titulo}
                </p>
                {sub.responsavel ? (
                  <span className="text-text-muted flex shrink-0 items-center gap-1.5 text-xs">
                    <UserAvatar
                      name={sub.responsavel.nome}
                      src={sub.responsavel.avatar_url}
                      size="xs"
                      tooltip={false}
                    />
                    {sub.responsavel.nome}
                  </span>
                ) : null}
              </div>

              <ul className="divide-y">
                {sub.entregas.map((entrega) => {
                  const formato = formatoDoArquivo(entrega.nome ?? entrega.url);
                  return (
                    <li
                      key={entrega.id}
                      className="flex min-w-0 flex-wrap items-center gap-2 py-1.5 text-sm"
                    >
                      <span className="bg-muted relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border">
                        {entrega.tipo === "arquivo" &&
                        entrega.assinado &&
                        EH_IMAGEM.test(entrega.nome ?? entrega.url) ? (
                          <ImagemAssinada
                            src={entrega.assinado}
                            alt=""
                            className="size-full object-cover"
                            aoFalhar={
                              <FileText aria-hidden className="text-text-muted size-4" />
                            }
                          />
                        ) : entrega.tipo === "arquivo" ? (
                          <FileText aria-hidden className="text-text-muted size-4" />
                        ) : (
                          <ExternalLink aria-hidden className="text-text-muted size-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate">
                          {entrega.nome ?? entrega.url}
                        </p>
                        <p className="text-text-muted text-xs">
                          {entrega.autor?.nome ?? "Alguém"} ·{" "}
                          {format(
                            parseISO(entrega.created_at),
                            "dd/MM/yy 'às' HH:mm",
                            {
                              locale: ptBR,
                            },
                          )}
                          {entrega.approval_round_id ? (
                            <>
                              {" · "}
                              <span className="inline-flex items-center gap-1">
                                <Lock aria-hidden className="size-3" />
                                enviado ao cliente
                              </span>
                            </>
                          ) : null}
                        </p>
                        {entrega.observacao ? (
                          <p className="text-text-secondary text-xs">
                            {entrega.observacao}
                          </p>
                        ) : null}
                      </div>

                      {formato ? (
                        <span className="text-text-muted shrink-0 text-[11px] font-semibold">
                          {formato}
                        </span>
                      ) : null}

                      {entrega.assinado ? (
                        <a
                          href={entrega.assinado}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:bg-accent border-input bg-card inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors"
                        >
                          {entrega.tipo === "arquivo" ? (
                            <>
                              <Download aria-hidden className="size-3.5" />
                              Baixar
                            </>
                          ) : (
                            <>
                              Abrir
                              <ExternalLink aria-hidden className="size-3.5" />
                            </>
                          )}
                        </a>
                      ) : (
                        /* A ASSINATURA FALHOU, e a frase diz isso em vez de
                           um botão que não leva a lugar nenhum. O erro já foi
                           para o log do servidor, em `assinarArquivos`. */
                        <span className="text-text-muted shrink-0 text-xs italic">
                          endereço indisponível
                        </span>
                      )}

                      {/* OS PONTOS QUE O CLIENTE MARCOU NA ARTE (0165). A
                          linha ganha um bloco inteiro embaixo, fechado até
                          alguém abrir: a mesma imagem, com os mesmos números
                          que o cliente vê. */}
                      {(entrega.marcas?.length ?? 0) > 0 ? (
                        <details className="bg-muted w-full rounded-lg">
                          <summary className="text-action cursor-pointer px-3 py-2 text-sm font-medium">
                            {entrega.marcas!.length === 1
                              ? "1 ponto marcado pelo cliente"
                              : `${entrega.marcas!.length} pontos marcados pelo cliente`}
                          </summary>
                          <ArteComMarcas
                            entregaId={entrega.id}
                            src={entrega.assinado}
                            alt={entrega.nome ?? "Arquivo da entrega"}
                            marcas={entrega.marcas!}
                            familia={
                              /\.pdf$/i.test(entrega.nome ?? entrega.url)
                                ? "pdf"
                                : /\.(mp4|webm|mov|m4v)$/i.test(
                                      entrega.nome ?? entrega.url,
                                    )
                                  ? "video"
                                  : "imagem"
                            }
                            podeMarcar={false}
                            className="max-h-[480px]"
                          />
                        </details>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
