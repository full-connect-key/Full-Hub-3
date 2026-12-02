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

/**
 * As propriedades da Task, numa GRADE logo abaixo do título.
 *
 * Eram uma coluna estreita à direita, e o preço disso aparecia nos dois
 * lados: os campos ficavam espremidos num terço da largura — o link de
 * entrega cortado no meio, as duas datas lado a lado sem caber — enquanto o
 * briefing e as subtarefas, que são o conteúdo, abriam mão de um terço da
 * tela para eles.
 *
 * Numa grade em cima, cada campo é uma linha rótulo → valor, e o que vem
 * depois usa a largura inteira.
 *
 * O QUE NÃO EXISTE AQUI, e é o modelo e não esquecimento:
 *
 *   **Responsável da Task.** A Task agrupa a demanda; quem tem dono é cada
 *   subtarefa. O que aparece no lugar é a EQUIPE — as pessoas que têm etapa
 *   dentro dela. Um responsável único não representa uma campanha com
 *   conceito, KV, adaptações e mídia, cada um com uma pessoa.
 *
 *   **Tempo próprio.** O que a Task mostra é a SOMA das subtarefas.
 *
 *   **Período.** Sai das etapas desde a migration 0028 — a primeira que
 *   começa e a última que termina. Eram dois campos de data editáveis, e
 *   isso criava duas verdades sobre a mesma demanda.
 *
 * Período, Equipe e Tempo são desenhados como DERIVADOS: sem borda de input,
 * com a explicação embaixo. Com cara de campo, a primeira reação é tentar
 * digitar neles.
 */
export function PropriedadesDaTask({
  task,
  clientes,
  tipos,
  vertentes,
  campanhas = [],
  podeEditar,
  driveLigado,
}: {
  task: TaskCompleta;
  clientes: { id: string; nome_empresa: string }[];
  /**
   * Os workflows que esta conta alcança, com as etapas que entregam mais de
   * uma peça (migration 0140).
   *
   * `multiplicam` é o que decide se o seletor PERGUNTA antes de aplicar: num
   * workflow em que toda etapa entrega uma peça não há escolha a fazer, e um
   * diálogo com a lista vazia seria um passo a mais entre o clique e o
   * resultado.
   */
  tipos: { id: string; nome: string; multiplicam: EtapaQueMultiplica[] }[];
  /**
   * As vertentes da conta desta demanda (migration 0118) — todas, inclusive
   * as desativadas. Quem decide o que o seletor oferece é
   * `vertentesParaEscolher()`, e é ela que mantém na lista a frente que esta
   * demanda já aponta mesmo depois de a conta tirá-la do ar.
   */
  vertentes: Vertente[];
  /** As campanhas da conta, para ligar a demanda a uma delas (0166). */
  campanhas?: { id: string; nome: string }[];
  podeEditar: boolean;
  /**
   * A integração com o Drive está configurada?
   *
   * **Vem de cima, respondida no servidor.** `lib/drive/config.ts` é
   * `server-only` — tem a chave privada da conta de serviço dentro —, e um
   * valor exportado de lá não vale aqui. É a mesma fronteira que derrubou a
   * Gestão de Pessoas, e a convenção é esta: o servidor pergunta, o cliente
   * recebe a resposta como prop.
   */
  driveLigado: boolean;
}) {
  const temEtapas = task.subtarefas.length > 0;
  const router = useRouter();
  const [, iniciar] = useTransition();

  /**
   * O workflow escolhido que ainda espera o número de peças (migration 0140).
   *
   * Ele é o ESTADO e não um booleano, porque o diálogo precisa das etapas
   * daquele workflow — trocar de workflow com o diálogo aberto trocaria as
   * perguntas, e um `aberto: boolean` deixaria as do anterior na tela.
   */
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

  /**
   * Cria a pasta no Drive.
   *
   * Tem transição própria e não usa `iniciar`: esta é a única ação da tela
   * que fala com um sistema de fora, e pode levar dois segundos. Com a
   * transição compartilhada, o campo inteiro ficaria desabilitado enquanto o
   * Google responde — e quem está digitando o título perderia o que digitou.
   */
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

        {/* O PERÍODO É DERIVADO DAS ETAPAS (migration 0028), e por isso não
            é mais um par de campos de data. Eram dois inputs no topo, e isso
            criava duas verdades sobre a mesma demanda: a que a pessoa digitou
            e a que as etapas dizem. Quem escreve agora é o trigger.

            E campo derivado precisa PARECER derivado — sem borda de input,
            com a explicação embaixo. Com cara de campo, a primeira reação é
            tentar digitar nele. */}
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

        {/* ---------------------------------------------------------------
            A VERTENTE DA CONTA (migration 0118, decisão do usuário).

            **ELE SÓ EXISTE QUANDO A CONTA TEM VERTENTE.** A maioria não tem
            — e um seletor permanentemente vazio na grade de propriedades é
            um campo que pede uma escolha que não existe, que é o pior tipo
            de campo: quem responde acha que garantiu alguma coisa. A mesma
            decisão da ficha do cliente, onde a aba abre num estado vazio
            explicado em vez de um formulário em branco.

            **E ELE VEM DEPOIS DO CLIENTE**, que é a frase do usuário: *"após
            selecionar o cliente, exibir o campo Vertente / Área"*. É a ordem
            da decisão — a conta decide quais frentes existem, então acima do
            cliente ele perguntaria sobre uma conta que ainda não foi
            escolhida.

            **A opção "Sem vertente" fica**, e não é indecisão: uma demanda
            interna da conta — a reunião mensal, o relatório — não pertence a
            nenhuma frente, e obrigar uma escolha faria a pessoa classificar
            na primeira da lista. Quem cobra a vertente na publicação é a
            barra do rascunho, que avisa e deixa seguir.
            --------------------------------------------------------------- */}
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

        {/* "ISTO É UMA CAMPANHA" (0153). O banco estava pronto e a tela não
            existia: marcar faz a campanha nascer desta demanda — na hora, se
            ela já está publicada; na publicação, se ainda é rascunho — e cada
            etapa vira uma peça que o cliente acompanha no portal. Depois de
            marcada não se desmarca aqui: a campanha já existe. */}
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

        {/* DEMANDA INTERNA (0194) — pedido do usuário: trabalho como o de
            mídia é feito e concluído sem ir ao cliente. Marcada, a demanda
            some do portal e nenhuma etapa pede a aprovação dele; o banco
            recusa o envio. Vale para demanda de campanha também: uma coisa não
            interfere na outra (pedido do usuário). */}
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

        {/* ESCOLHER O WORKFLOW GERA AS ETAPAS AQUI MESMO. Antes isso só
            acontecia no diálogo de criação, e na tela de detalhe o campo era
            um rótulo que não fazia nada — quem quisesse a cadeia pronta tinha
            que abrir outra demanda.

            Com etapas já montadas, pergunta antes: trocar de workflow
            substitui o que está lá, e ninguém espera perder trabalho ao
            trocar um campo de um seletor. */}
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
              {/*
                O BOTÃO SÓ APARECE QUANDO HÁ ONDE CRIAR, e some quando já há
                pasta. Um "Criar no Drive" ao lado de um endereço preenchido
                convida a criar a segunda pasta da mesma demanda — e o Drive
                aceita duas irmãs com o mesmo nome sem reclamar, o que espalha
                o material entre as duas. Trocar de pasta continua sendo
                possível pelo campo, que é o que a 0015 pede: pasta muda de
                lugar.

                Com o Drive desligado ele não aparece: um botão que responde
                "não configurado" ensina a não clicar nele.
              */}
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

      {/* MONTADO SÓ ENQUANTO HÁ O QUE PERGUNTAR, e desmontado na resposta:
          nascendo a cada escolha, ele abre com a sugestão do workflow que
          está na tela em vez de com o número que alguém digitou para outro —
          e sem um efeito ressincronizando estado, que é o que o lint do
          projeto reprova. */}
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

/**
 * Um valor que a demanda NÃO tem, e sim calcula.
 *
 * Período, Equipe e Tempo saem das etapas. Desenhá-los como input convida a
 * digitar, e digitar ali criaria a segunda verdade que os triggers existem
 * para impedir — então eles não têm borda, não têm fundo de campo, e trazem
 * embaixo a frase que diz de onde o número veio.
 *
 * Quando ainda não há de onde calcular, a frase ocupa o lugar do valor: "—"
 * diria que o valor é vazio, e o que se quer dizer é que ele ainda não tem
 * origem.
 */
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

/**
 * Uma linha da grade: rótulo à esquerda, valor à direita.
 *
 * O rótulo tem largura FIXA para as linhas alinharem entre si — sem isso,
 * "Status" e "Pasta de entrega" empurrariam o controle para posições
 * diferentes, e a grade deixaria de se ler como coluna.
 */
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
