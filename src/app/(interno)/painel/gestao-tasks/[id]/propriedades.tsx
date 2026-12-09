"use client";

import type { ReactNode } from "react";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Building2,
  CalendarRange,
  CircleDot,
  Clock,
  Flag,
  FolderOpen,
  FolderPlus,
  ClipboardList,
  Layers,
  EyeOff,
  Megaphone,
  Loader2,
  Users,
  Workflow,
} from "lucide-react";
import { toast } from "sonner";

import { SeletorDeStatus } from "@/components/shared/seletor-de-status";
import { UserAvatarGroup } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { chamarAcao } from "@/lib/acoes/cliente";
import { PRIORIDADES, ROTULOS_DE_PRIORIDADE } from "@/lib/dominio/tasks";
import { itensParaADemanda, type ItemDoEscopo } from "@/lib/dominio/escopo";
import { vertentesParaEscolher, type Vertente } from "@/lib/dominio/vertentes";
import { formatarMinutos } from "@/lib/dominio/tempo";
import type {
  EtapaQueMultiplica,
  PecasPorEtapa,
} from "@/lib/dominio/workflows";
import { EXPLICACAO_DO_STATUS } from "@/lib/tasks/state-machine";
import type { TaskCompleta } from "@/lib/dados/tasks";

import { DialogoDePecas } from "./dialogo-de-pecas";
import {
  aplicarWorkflowNaTask,
  atualizarTask,
  criarPastaDeEntrega,
  voltarACalcularStatus,
} from "../acoes";

const SEM_VALOR = "__sem__";

export function PropriedadesDaTask({
  task,
  clientes,
  tipos,
  vertentes,
  itensDoEscopo = [],
  campanhas = [],
  podeEditar,
  driveLigado,
}: {
  /** Os itens do contrato da conta, para dizer em qual a demanda conta. */
  itensDoEscopo?: ItemDoEscopo[];
  task: TaskCompleta;
  clientes: { id: string; nome_empresa: string }[];
  tipos: { id: string; nome: string; multiplicam: EtapaQueMultiplica[] }[];
  vertentes: Vertente[];
  /** As campanhas da conta, para ligar a demanda a uma delas (0166). */
  campanhas?: { id: string; nome: string }[];
  podeEditar: boolean;
  driveLigado: boolean;
}) {
  const temEtapas = task.subtarefas.length > 0;
  // Os itens da conta toda e os da vertente desta demanda.
  const escopoParaEscolher = itensParaADemanda(
    itensDoEscopo,
    task.vertente_id,
    task.escopo_item_id,
  );
  const router = useRouter();
  const [, iniciar] = useTransition();

  const [aPerguntar, setAPerguntar] = useState<{
    id: string;
    nome: string;
    multiplicam: EtapaQueMultiplica[];
  } | null>(null);

  function aplicarWorkflow(tipoId: string | null, pecas?: PecasPorEtapa) {
    iniciar(async () => {
      const resultado = await chamarAcao(() =>
        aplicarWorkflowNaTask(task.id, tipoId, pecas),
      );
      if (!resultado.ok) toast.error(resultado.error);
      else {
        toast.success(resultado.mensagem);
        router.refresh();
      }
    });
  }

  function voltarAoCalculo() {
    iniciar(async () => {
      const resultado = await chamarAcao(() => voltarACalcularStatus(task.id));
      if (!resultado.ok) toast.error(resultado.error);
      else router.refresh();
    });
  }

  const [criandoPasta, criarPasta] = useTransition();

  function pastaNoDrive() {
    criarPasta(async () => {
      const resultado = await chamarAcao(() => criarPastaDeEntrega(task.id));
      if (!resultado.ok) toast.error(resultado.error);
      else {
        toast.success(resultado.mensagem);
        router.refresh();
      }
    });
  }

  function salvar(campos: Record<string, unknown>) {
    iniciar(async () => {
      const resultado = await chamarAcao(() => atualizarTask(task.id, campos));
      if (!resultado.ok) toast.error(resultado.error);
      else router.refresh();
    });
  }

  return (
    <section className="bg-surface-card rounded-card border p-4">
      <dl className="grid gap-x-10 gap-y-4 lg:grid-cols-2">
        <Campo icone={CircleDot} rotulo="Status">
          {task.publicada_em === null ? (
            // NO RASCUNHO O STATUS NÃO SE ESCOLHE. Ele ainda não faz parte do
            // trabalho de ninguém, e oferecer os sete aqui seria oferecer uma
            // escolha sobre uma demanda que não existe para a equipe. Ela
            // nasce em "Iniciar" no instante em que for criada.
            <Derivado
              vazio={false}
              explicacao="Enquanto for rascunho não há status. Ao criar a task, ele passa a sair do andamento das etapas."
              quandoVazio=""
            >
              Rascunho
            </Derivado>
          ) : (
            <SeletorDeStatus
              status={task.status}
              podeEditar={podeEditar}
              aoMudar={(novo) => salvar({ status: novo })}
              calculado={!task.status_manual}
              aoCalcular={() => voltarAoCalculo()}
            />
          )}
          {/* A linha diz de ONDE veio o status que está ali. Sem ela, quem
              marcou à mão e quem viu o cálculo trabalhar olham para a mesma
              tela e não têm como distinguir — e a pergunta seguinte ("por que
              essa task está em Aguardando aprovação?") fica sem resposta. */}
          {task.publicada_em === null ? null : (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="text-text-secondary mt-1 inline-flex cursor-help text-xs">
                  {task.status_manual
                    ? "Marcado à mão — o cálculo não mexe mais nele."
                    : "Calculado pelo andamento das etapas."}
                </span>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                {EXPLICACAO_DO_STATUS[task.status]}
              </TooltipContent>
            </Tooltip>
          )}
        </Campo>

        <Campo icone={Flag} rotulo="Prioridade">
          {podeEditar ? (
            <Select
              value={task.prioridade}
              onValueChange={(valor) => salvar({ prioridade: valor })}
            >
              <SelectTrigger aria-label="Prioridade" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRIORIDADES.map((p) => (
                  <SelectItem key={p} value={p}>
                    {ROTULOS_DE_PRIORIDADE[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <p className="text-sm">{ROTULOS_DE_PRIORIDADE[task.prioridade]}</p>
          )}
        </Campo>

        <Campo icone={CalendarRange} rotulo="Período">
          <Derivado
            vazio={task.data_fim === null}
            explicacao="Sai das datas das etapas — a primeira que começa e a última que termina."
            quandoVazio="Definido pelas subtarefas."
          >
            {format(parseISO(task.data_inicio), "dd/MM/yyyy", { locale: ptBR })}
            {task.data_fim
              ? ` → ${format(parseISO(task.data_fim), "dd/MM/yyyy", { locale: ptBR })}`
              : ""}
          </Derivado>
        </Campo>

        <Campo icone={Building2} rotulo="Cliente">
          {podeEditar ? (
            <Select
              value={task.client_id ?? ""}
              onValueChange={(valor) => salvar({ client_id: valor })}
            >
              <SelectTrigger
                aria-label="Cliente"
                className="w-full"
                // O rascunho nasce sem cliente, e é o campo que a publicação
                // aponta primeiro. O anel marca onde olhar sem precisar de um
                // aviso em vermelho antes de a pessoa ter errado alguma coisa.
                data-falta={task.client_id === null ? "" : undefined}
              >
                <SelectValue placeholder="Escolha o cliente" />
              </SelectTrigger>
              <SelectContent>
                {clientes.map((cliente) => (
                  <SelectItem key={cliente.id} value={cliente.id}>
                    {cliente.nome_empresa}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <p className="text-sm">{task.cliente?.nome_empresa ?? "—"}</p>
          )}
        </Campo>

        {vertentes.length > 0 ? (
          <Campo icone={Layers} rotulo="Vertente / Área">
            {podeEditar ? (
              <Select
                value={task.vertente_id ?? SEM_VALOR}
                onValueChange={(valor) =>
                  salvar({ vertente_id: valor === SEM_VALOR ? null : valor })
                }
              >
                <SelectTrigger
                  aria-label="Vertente da conta"
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_VALOR}>Sem vertente</SelectItem>
                  {vertentesParaEscolher(vertentes, task.vertente_id).map(
                    (vertente) => (
                      <SelectItem key={vertente.id} value={vertente.id}>
                        {vertente.nome}
                        {vertente.ativa ? "" : " (desativada)"}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-sm">
                {vertentes.find((v) => v.id === task.vertente_id)?.nome ?? "—"}
              </p>
            )}
          </Campo>
        ) : null}

        {/* EM QUAL ITEM DO CONTRATO ESTA DEMANDA CONTA (0234). Só aparece para
            quem distribui o trabalho (atendimento e gestão), e só para
            escolher: não vira selo nem linha de leitura na demanda — pedido do
            usuário, "não deve ficar aparente nas tasks". Quem vê o resultado é
            o cliente, no portal, e a gestão, na ficha da conta. */}
        {podeEditar && escopoParaEscolher.length > 0 ? (
          <Campo icone={ClipboardList} rotulo="Conta no escopo do contrato">
            <Select
              value={task.escopo_item_id ?? SEM_VALOR}
              onValueChange={(valor) =>
                salvar({ escopo_item_id: valor === SEM_VALOR ? null : valor })
              }
            >
              <SelectTrigger aria-label="Item do contrato em que a demanda conta" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM_VALOR}>Não conta no escopo</SelectItem>
                {escopoParaEscolher.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.descricao}
                    {item.ativo ? "" : " (desativado)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
        ) : null}

        {task.campanha_id === null ? (
          <Campo icone={Megaphone} rotulo="Tipo de trabalho">
            <label className="flex items-center gap-2.5 text-sm">
              <Switch
                checked={task.campanha_pedida}
                // ENQUANTO A CAMPANHA NÃO NASCEU, DESMARCA (pedido do
                // usuário): no rascunho ela só existe na publicação.
                disabled={!podeEditar}
                onCheckedChange={(ligado) =>
                  salvar({ campanha_pedida: ligado })
                }
              />
              {task.campanha_pedida
                ? "Esta demanda é uma campanha"
                : "Isto é uma campanha"}
            </label>
          </Campo>
        ) : null}

        <Campo icone={EyeOff} rotulo="Entrega ao cliente">
          <label className="flex items-center gap-2.5 text-sm">
            <Switch
              checked={task.interna}
              disabled={!podeEditar}
              onCheckedChange={(ligado) => salvar({ interna: ligado })}
            />
            {task.interna
              ? "Demanda interna: não vai ao cliente"
              : "Vai ao cliente"}
          </label>
        </Campo>

        {/* A CAMPANHA DA DEMANDA (0166). Pedido do usuário: uma demanda aberta
            fora da campanha precisa poder entrar nela depois. O campo só
            existe quando a conta TEM campanha — sem nenhuma, ele perguntaria
            sobre uma lista vazia. */}
        {campanhas.length > 0 ? (
          <Campo icone={Megaphone} rotulo="Campanha">
            {podeEditar ? (
              <Select
                value={task.campanha_id ?? SEM_VALOR}
                onValueChange={(valor) =>
                  salvar({ campanha_id: valor === SEM_VALOR ? null : valor })
                }
              >
                <SelectTrigger
                  aria-label="Campanha da demanda"
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_VALOR}>Fora de campanha</SelectItem>
                  {campanhas.map((campanha) => (
                    <SelectItem key={campanha.id} value={campanha.id}>
                      {campanha.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-sm">
                {campanhas.find((c) => c.id === task.campanha_id)?.nome ?? "—"}
              </p>
            )}
          </Campo>
        ) : null}

        <Campo icone={Workflow} rotulo="Workflow">
          {podeEditar ? (
            <Select
              value={task.task_type_id ?? SEM_VALOR}
              onValueChange={(valor) => {
                const novo = valor === SEM_VALOR ? null : valor;
                if (
                  temEtapas &&
                  !window.confirm(
                    "Aplicar este workflow substitui as subtarefas que já estão nesta demanda. Continuar?",
                  )
                ) {
                  return;
                }
                /* A PERGUNTA DO NÚMERO VEM DEPOIS DA CONFIRMAÇÃO, e a ordem
                   é a da 0128: perguntar quantas peças e só então avisar que
                   isto apaga as etapas de agora seria pedir uma escolha para
                   em seguida descobrir que ela pode ser cancelada. */
                const escolhido = tipos.find((tipo) => tipo.id === novo);
                if (escolhido && escolhido.multiplicam.length > 0) {
                  setAPerguntar(escolhido);
                  return;
                }
                aplicarWorkflow(novo);
              }}
            >
              <SelectTrigger aria-label="Workflow" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM_VALOR}>Sem workflow</SelectItem>
                {tipos.map((tipo) => (
                  <SelectItem key={tipo.id} value={tipo.id}>
                    {tipo.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <p className="text-sm">{task.tipo?.nome ?? "—"}</p>
          )}
        </Campo>

        {/* Um só, e separado das referências: o que alguém procura semanas
            depois é a pasta do material final. */}
        <Campo icone={FolderOpen} rotulo="Pasta de entrega">
          {podeEditar ? (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                key={task.link_entrega ?? ""}
                defaultValue={task.link_entrega ?? ""}
                aria-label="Pasta de entrega"
                placeholder="https://figma.com/… ou https://drive.google.com/…"
                className="min-w-48 flex-1"
                onBlur={(evento) => {
                  if (evento.target.value !== (task.link_entrega ?? "")) {
                    salvar({ link_entrega: evento.target.value });
                  }
                }}
              />
              {driveLigado && !task.link_entrega ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={criandoPasta}
                  onClick={pastaNoDrive}
                >
                  {criandoPasta ? (
                    <Loader2 aria-hidden className="size-4 animate-spin" />
                  ) : (
                    <FolderPlus aria-hidden className="size-4" />
                  )}
                  Criar no Drive
                </Button>
              ) : null}
            </div>
          ) : task.link_entrega ? (
            <a
              href={task.link_entrega}
              target="_blank"
              rel="noreferrer"
              className="text-accent-strong flex items-center gap-1.5 text-sm hover:underline"
            >
              <FolderOpen aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 truncate">{task.link_entrega}</span>
            </a>
          ) : (
            <p className="text-sm">—</p>
          )}
        </Campo>

        <Campo icone={Users} rotulo="Equipe">
          <Derivado
            vazio={task.equipe.length === 0}
            explicacao="São as pessoas com etapa nesta demanda. Muda quando as etapas mudam."
            quandoVazio="Nenhuma etapa atribuída ainda."
          >
            <UserAvatarGroup
              users={task.equipe.map((p) => ({
                name: p.nome,
                src: p.avatar_url,
              }))}
              size="sm"
            />
          </Derivado>
        </Campo>

        <Campo icone={Clock} rotulo="Tempo">
          <Derivado
            vazio={false}
            explicacao="Soma das subtarefas — a Task não tem tempo próprio."
            quandoVazio=""
          >
            {formatarMinutos(task.tempoRealMinutos)} realizado
            <span className="text-text-muted">
              {" "}
              de {formatarMinutos(task.estimativaMinutos)} estimado
            </span>
          </Derivado>
        </Campo>
      </dl>

      <p className="text-text-muted mt-4 border-t pt-3 text-xs">
        Criada por {task.autor?.nome ?? "—"}.
      </p>

      {aPerguntar ? (
        <DialogoDePecas
          etapas={aPerguntar.multiplicam}
          onFechar={() => setAPerguntar(null)}
          onConfirmar={(pecas) => {
            const id = aPerguntar.id;
            setAPerguntar(null);
            aplicarWorkflow(id, pecas);
          }}
        />
      ) : null}
    </section>
  );
}

function Derivado({
  vazio,
  explicacao,
  quandoVazio,
  children,
}: {
  vazio: boolean;
  explicacao: string;
  quandoVazio: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-0.5">
      {vazio ? (
        <p className="text-text-muted py-2 text-sm italic">{quandoVazio}</p>
      ) : (
        <p className="py-2 text-sm">{children}</p>
      )}
      {explicacao ? (
        <p className="text-text-muted text-xs">{explicacao}</p>
      ) : null}
    </div>
  );
}

function Campo({
  icone: Icone,
  rotulo,
  children,
}: {
  icone: typeof CircleDot;
  rotulo: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[8rem_1fr] items-start gap-x-3">
      <dt className="flex items-center gap-1.5 pt-2">
        <Icone aria-hidden className="text-text-muted size-3.5 shrink-0" />
        <Label className="text-text-secondary text-xs font-normal">
          {rotulo}
        </Label>
      </dt>
      <dd className="min-w-0 space-y-1">{children}</dd>
    </div>
  );
}
