import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowRight } from "lucide-react";

import { StatusBadge, type Status } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import type { TaskCompleta } from "@/lib/dados/tasks";
import { hojeNaAgencia, horaNaAgencia } from "@/lib/dominio/datas";

const FRASES: Record<string, string> = {
  task_criada: "criou a demanda",
  subtarefa_criada: "criou uma etapa",
  responsavel_alterado: "trocou o responsável",
  status_da_task: "mudou o status da demanda",
  status_da_subtarefa: "mudou o status da etapa",
  // ESCRITA PELO GATILHO `subtasks_registra_status` (0035), e não por action
  // nenhuma: é por isso que ela faltava no mapa antigo.
  status_da_etapa: "mudou o status da etapa",
  enviada_para_aprovacao: "pediu o aval interno",
  aprovacao_interna: "aprovou internamente",
  ajustes_solicitados: "pediu ajustes",
  enviada_ao_cliente: "enviou ao cliente",
  cliente_aprovou: "aprovou",
  cliente_pediu_ajustes: "pediu ajustes",
  entrega_anexada: "anexou uma entrega",
  entrega_removida: "removeu uma entrega",
  // AS QUATRO DA CONVERSA E DO MATERIAL DE APOIO. Nenhuma entra em
  // `MOSTRAM_O_VALOR`: o `para_valor` da referência é o NOME dela, que não é
  // status nenhum, e as duas do comentário não gravam valor — o texto mora em
  // `task_comentarios`, na aba ao lado, e o que foi apagado é o que se perde.
  comentou: "comentou",
  comentario_removido: "removeu um comentário",
  referencia_anexada: "anexou uma referência",
  referencia_removida: "removeu uma referência",
  // TAMBÉM DO BANCO (0040/0041/0113): a rotina da madrugada grava isto na
  // demanda que ela acabou de criar.
  gerada_por_recorrencia: "foi gerada por uma recorrência",
  assumiu_a_etapa: "assumiu a etapa",
  editou_a_etapa: "alterou a etapa",
};

const MOSTRAM_O_VALOR = new Set([
  "status_da_task",
  "status_da_subtarefa",
  "status_da_etapa",
]);

function tituloDoDia(dia: string, hoje: string): string {
  if (dia === hoje) return "Hoje";

  const [a, m, d] = hoje.split("-").map(Number);
  const ontem = new Date(Date.UTC(a ?? 0, (m ?? 1) - 1, (d ?? 1) - 1))
    .toISOString()
    .slice(0, 10);
  if (dia === ontem) return "Ontem";

  return format(parseISO(dia), "d 'de' MMMM 'de' yyyy", { locale: ptBR });
}

export function HistoricoDaTask({
  eventos,
}: {
  eventos: TaskCompleta["historico"];
}) {
  if (eventos.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Nada registrado ainda. Cada movimento da demanda aparece aqui.
      </p>
    );
  }

  const hoje = hojeNaAgencia();

  const dias: { dia: string; eventos: TaskCompleta["historico"] }[] = [];
  for (const evento of eventos) {
    const dia = hojeNaAgencia(parseISO(evento.created_at));
    const ultimo = dias.at(-1);
    if (ultimo?.dia === dia) ultimo.eventos.push(evento);
    else dias.push({ dia, eventos: [evento] });
  }

  return (
    <div className="space-y-5">
      {dias.map(({ dia, eventos: doDia }) => (
        <section key={dia} className="space-y-2">
          <h3 className="text-text-muted text-xs font-semibold tracking-wide uppercase">
            {tituloDoDia(dia, hoje)}
          </h3>

          <ol className="space-y-2.5">
            {doDia.map((evento) => {
              const quem = evento.autor?.nome ?? "O Full Hub";
              const mostraValor = MOSTRAM_O_VALOR.has(evento.acao);

              return (
                <li key={evento.id} className="flex items-start gap-2.5 text-sm">
                  {/* O ROSTO SÓ EXISTE QUANDO HÁ PESSOA: um círculo genérico
                      para o que um gatilho escreveu afirmaria que existe
                      alguém — a regra da pilha de avatares. O vão fica, para a
                      coluna do texto não andar de linha para linha. */}
                  {evento.autor ? (
                    <UserAvatar
                      name={evento.autor.nome}
                      src={evento.autor.avatar_url}
                      size="xs"
                      tooltip={false}
                      className="mt-0.5 shrink-0"
                    />
                  ) : (
                    <span aria-hidden className="mt-0.5 size-5 shrink-0" />
                  )}

                  <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                    <span className="font-medium">{quem}</span>
                    <span className="text-text-secondary">
                      {FRASES[evento.acao] ?? evento.acao}
                    </span>

                    {mostraValor && evento.de_valor ? (
                      <>
                        <StatusBadge status={evento.de_valor as Status} />
                        <ArrowRight
                          aria-hidden
                          className="text-text-muted size-3.5 shrink-0"
                        />
                      </>
                    ) : null}
                    {mostraValor && evento.para_valor ? (
                      <StatusBadge status={evento.para_valor as Status} />
                    ) : null}
                  </span>

                  {/* A HORA À DIREITA, porque o dia já está no cabeçalho —
                      e no relógio da AGÊNCIA, pela razão de `hojeNaAgencia()`:
                      `format(..., "HH:mm")` responde pelo fuso do processo, e
                      num container em UTC ele adianta três horas. */}
                  <span className="text-text-muted ms-auto shrink-0 tabular-nums">
                    {horaNaAgencia(parseISO(evento.created_at))}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
