import "server-only";

import { ouFalha } from "@/lib/dados/consulta";
import {
  etapasQueMultiplicam,
  expandirQuantidades,
  pecasDaEtapa,
  type EtapaComQuantidade,
  type EtapaQueMultiplica,
  type PecasPorEtapa,
} from "@/lib/dominio/workflows";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { TaskType, TeamFuncao, WorkflowStep } from "@/lib/supabase/database.types";

export type WorkflowDaAgencia = TaskType & {
  cliente: { id: string; nome_empresa: string } | null;
  workflow: {
    id: string;
    nome: string;
    etapas: number;
    multiplicam: EtapaQueMultiplica[];
  } | null;
};

export type EtapaDeWorkflow = WorkflowStep & {
  responsavelPadrao: { id: string; nome: string } | null;
};

/** Um workflow com as etapas que ele gera. É a unidade da tela. */
export type TipoComFluxo = TaskType & {
  cliente: { id: string; nome_empresa: string } | null;
  etapas: EtapaDeWorkflow[];
  demandas: number;
};

export async function listarWorkflows(clienteId?: string | null): Promise<WorkflowDaAgencia[]> {
  const supabase = await criarClienteServidor();

  let consulta = supabase.from("task_types").select("*").eq("ativo", true);
  if (clienteId) consulta = consulta.or(`client_id.is.null,client_id.eq.${clienteId}`);

  const tipos = ouFalha(
    "os workflows da agência",
    await consulta.order("nome"),
  );
  if (!tipos || tipos.length === 0) return [];

  const idsDeClientes = [...new Set(tipos.map((t) => t.client_id).filter(Boolean))] as string[];
  const idsDeWorkflows = [
    ...new Set(tipos.map((t) => t.workflow_template_id).filter(Boolean)),
  ] as string[];

  const [resposta0, resposta1, resposta2] = await Promise.all([
    idsDeClientes.length
      ? supabase.from("clients").select("id, nome_empresa").in("id", idsDeClientes)
      : Promise.resolve({ error: null, data: [] as { id: string; nome_empresa: string }[] }),
    idsDeWorkflows.length
      ? supabase.from("workflow_templates").select("id, nome").in("id", idsDeWorkflows)
      : Promise.resolve({ error: null, data: [] as { id: string; nome: string }[] }),
    idsDeWorkflows.length
      ? supabase
          .from("workflow_steps")
          .select("template_id, ordem, nome, quantidade, dias_da_semana")
          .in("template_id", idsDeWorkflows)
          .order("ordem")
      : Promise.resolve({
          error: null,
          data: [] as {
            template_id: string;
            ordem: number;
            nome: string;
            quantidade: number;
            dias_da_semana: number[];
          }[],
        }),
  ]);
  const clientes = ouFalha("as empresas dos workflows", resposta0);
  const workflows = ouFalha("os workflows", resposta1);
  const etapas = ouFalha("as etapas dos workflows", resposta2);

  const porCliente = new Map(clientes.map((c) => [c.id, c]));
  const porWorkflow = new Map(workflows.map((w) => [w.id, w]));
  const contagem = new Map<string, number>();
  const multiplicam = new Map<string, EtapaQueMultiplica[]>();
  // QUEM DECIDE SE A ETAPA MULTIPLICA É `etapasQueMultiplicam()`, e não um
  // `> 1` escrito aqui: a mesma pergunta é feita na expansão, e duas respostas
  // para "esta etapa entrega mais de uma peça" divergiriam no dia em que o
  // piso mudasse de lado.
  for (const etapa of etapas) {
    contagem.set(etapa.template_id, (contagem.get(etapa.template_id) ?? 0) + 1);
    for (const multiplica of etapasQueMultiplicam([etapa])) {
      const lista = multiplicam.get(multiplica.template_id) ?? [];
      lista.push({
        ordem: multiplica.ordem,
        nome: multiplica.nome,
        quantidade: multiplica.quantidade,
        // OS DIAS VIAJAM COM A ETAPA porque é o diálogo que os LÊ: ele diz
        // quantas semanas o número cobre, e sem eles diria "50 peças" sobre
        // uma etapa que a tela acabou de datar por dia da semana.
        dias: multiplica.dias_da_semana ?? [],
      });
      multiplicam.set(multiplica.template_id, lista);
    }
  }

  return tipos.map((tipo) => {
    const workflow = tipo.workflow_template_id
      ? porWorkflow.get(tipo.workflow_template_id)
      : undefined;
    return {
      ...tipo,
      cliente: tipo.client_id ? (porCliente.get(tipo.client_id) ?? null) : null,
      workflow: workflow
        ? {
            ...workflow,
            etapas: contagem.get(workflow.id) ?? 0,
            multiplicam: multiplicam.get(workflow.id) ?? [],
          }
        : null,
    };
  });
}

export async function listarTiposComFluxo(): Promise<TipoComFluxo[]> {
  const supabase = await criarClienteServidor();

  const tipos = ouFalha(
    "as pessoas das etapas",
    await supabase
      .from("task_types")
      .select("*")
      .order("ativo", { ascending: false })
      .order("nome"),
  );

  if (!tipos || tipos.length === 0) return [];

  const idsDeClientes = [...new Set(tipos.map((t) => t.client_id).filter(Boolean))] as string[];
  const idsDeFluxos = [
    ...new Set(tipos.map((t) => t.workflow_template_id).filter(Boolean)),
  ] as string[];

  const [resposta0, resposta1, resposta2] = await Promise.all([
    idsDeClientes.length
      ? supabase.from("clients").select("id, nome_empresa").in("id", idsDeClientes)
      : Promise.resolve({ error: null, data: [] as { id: string; nome_empresa: string }[] }),
    idsDeFluxos.length
      ? supabase.from("workflow_steps").select("*").in("template_id", idsDeFluxos).order("ordem")
      : Promise.resolve({ error: null, data: [] as WorkflowStep[] }),
    // Uma consulta para TODOS os tipos, e não uma por cartão: a tela lista
    // dezenas, e contar demanda por cartão seria dezenas de idas ao banco
    // por um número que aparece só na confirmação.
    supabase
      .from("tasks")
      .select("task_type_id")
      .in(
        "task_type_id",
        tipos.map((t) => t.id),
      ),
  ]);
  const clientes = ouFalha("as empresas do workflow", resposta0);
  const etapas = ouFalha("as etapas do workflow", resposta1);
  const usos = ouFalha("as demandas que usam o workflow", resposta2);

  const porTipo = new Map<string, number>();
  for (const linha of usos) {
    if (!linha.task_type_id) continue;
    porTipo.set(linha.task_type_id, (porTipo.get(linha.task_type_id) ?? 0) + 1);
  }

  const idsDePessoas = [
    ...new Set(etapas.map((e) => e.responsavel_padrao_id).filter(Boolean)),
  ] as string[];

  const pessoas = idsDePessoas.length
    ? ouFalha(
        "as pessoas padrão das etapas",
        await supabase
          .from("profiles")
          .select("id, nome")
          .in("id", idsDePessoas),
      )
    : [];

  const porPessoa = new Map(pessoas.map((p) => [p.id, p]));
  const porCliente = new Map(clientes.map((c) => [c.id, c]));

  return tipos.map((tipo) => ({
    ...tipo,
    demandas: porTipo.get(tipo.id) ?? 0,
    cliente: tipo.client_id ? (porCliente.get(tipo.client_id) ?? null) : null,
    etapas: etapas
      .filter((e) => e.template_id === tipo.workflow_template_id)
      .map((etapa) => ({
        ...etapa,
        responsavelPadrao: etapa.responsavel_padrao_id
          ? (porPessoa.get(etapa.responsavel_padrao_id) ?? null)
          : null,
      })),
  }));
}

export async function fluxoDoWorkflow(
  tipoId: string,
  dataInicio: string,
  clienteId?: string | null,
  pecas?: PecasPorEtapa | null,
): Promise<FluxoAplicado | null> {
  const supabase = await criarClienteServidor();

  // `limit(1)` E NÃO `maybeSingle()`: o genérico de `ouFalha` resolve a união de
  // duas formas que ele devolve para `never`, e o erro sai na linha de baixo
  // dizendo que a propriedade não existe em `never`.
  const [tipo] = ouFalha(
    "o workflow do modelo de task",
    await supabase
      .from("task_types")
      .select("workflow_template_id")
      .eq("id", tipoId)
      .limit(1),
  );

  if (!tipo?.workflow_template_id) return null;
  return etapasDoWorkflow(tipo.workflow_template_id, dataInicio, clienteId, pecas);
}

export type EtapaAplicada = {
  titulo: string;
  prazo: string | null;
  responsavel_id: string | null;
  funcao_padrao: WorkflowStep["funcao_padrao"];
  prioridade: WorkflowStep["prioridade"];
  requer_aprovacao: boolean;
  tipo_aprovacao: WorkflowStep["tipo_aprovacao"];
  depende_de: number | null;
  parent_de: number | null;
};

export type FluxoAplicado = {
  etapas: EtapaAplicada[];
  snapshot: unknown;
  semDono: TeamFuncao[];
};

export async function etapasDoWorkflow(
  templateId: string,
  dataInicio: string,
  clienteId?: string | null,
  pecas?: PecasPorEtapa | null,
): Promise<FluxoAplicado | null> {
  const supabase = await criarClienteServidor();

  const [modelo] = ouFalha(
    "o workflow pedido",
    await supabase
      .from("workflow_templates")
      .select("*")
      .eq("id", templateId)
      .limit(1),
  );
  if (!modelo) return null;

  const cadeia = clienteId
    ? await resolvidasPelaConta(templateId, clienteId)
    : await cruasDoModelo(templateId);

  const lista = cadeia.map((etapa) => ({
    ...etapa,
    quantidade: pecasDaEtapa(etapa.ordem, etapa.quantidade, pecas),
  }));

  const posicaoPorOrdem = new Map(lista.map((e, indice) => [e.ordem, indice + 1]));

  return {
    snapshot: {
      workflow_id: modelo.id,
      nome: modelo.nome,
      copiado_em: new Date().toISOString(),
      resolvido_para_cliente: clienteId ?? null,
      etapas: lista,
    },
    semDono: [
      ...new Set(
        lista
          .filter((etapa) => etapa.responsavel_id === null && etapa.funcao_padrao !== null)
          .map((etapa) => etapa.funcao_padrao as TeamFuncao),
      ),
    ],
    etapas: expandirQuantidades(lista.map((etapa): EtapaComQuantidade => ({
      quantidade: etapa.quantidade,
      dias: etapa.dias_da_semana ?? [],
      titulo: etapa.nome,
      prazo:
        etapa.prazo_offset_dias !== null
          ? somarDias(dataInicio, etapa.prazo_offset_dias)
          : null,
      responsavel_id: etapa.responsavel_id,
      funcao_padrao: etapa.funcao_padrao,
      prioridade: etapa.prioridade,
      requer_aprovacao: etapa.requer_aprovacao,
      tipo_aprovacao: etapa.tipo_aprovacao,
      depende_de:
        etapa.depende_de_ordem !== null
          ? (posicaoPorOrdem.get(etapa.depende_de_ordem) ?? null)
          : null,
      // O PAI PELA MESMA TRADUÇÃO que a dependência: a `ordem` do modelo vira
      // a posição nesta lista. Elas não são a mesma coisa — `ordem` tem folga
      // (10, 20, 30) justamente para alguém acrescentar no meio sem renumerar,
      // e a posição é 1, 2, 3.
      parent_de:
        etapa.parent_ordem !== null
          ? (posicaoPorOrdem.get(etapa.parent_ordem) ?? null)
          : null,
    })), dataInicio),
  };
}

/** A forma que as duas leituras devolvem, para o resto não precisar saber qual foi. */
type EtapaDoModelo = {
  ordem: number;
  nome: string;
  responsavel_id: string | null;
  funcao_padrao: TeamFuncao | null;
  prioridade: WorkflowStep["prioridade"];
  prazo_offset_dias: number | null;
  requer_aprovacao: boolean;
  tipo_aprovacao: WorkflowStep["tipo_aprovacao"];
  depende_de_ordem: number | null;
  parent_ordem: number | null;
  /** Quantas peças iguais esta etapa entrega (migration 0140). */
  quantidade: number;
  /** Em que dias da semana elas saem (migration 0152), 0=domingo a 6=sábado. */
  dias_da_semana: number[];
};

async function resolvidasPelaConta(
  templateId: string,
  clienteId: string,
): Promise<EtapaDoModelo[]> {
  const supabase = await criarClienteServidor();

  const resolvidas = ouFalha(
    "as etapas do workflow resolvidas pela conta",
    await supabase.rpc("etapas_resolvidas_do_workflow", {
      p_template_id: templateId,
      p_client_id: clienteId,
    }),
  );

  return resolvidas;
}

async function cruasDoModelo(templateId: string): Promise<EtapaDoModelo[]> {
  const supabase = await criarClienteServidor();

  const etapas = ouFalha(
    "as etapas do workflow",
    await supabase
      .from("workflow_steps")
      .select("*")
      .eq("template_id", templateId)
      .order("ordem"),
  );

  return etapas.map((etapa) => ({
    ordem: etapa.ordem,
    nome: etapa.nome,
    responsavel_id: etapa.responsavel_padrao_id,
    funcao_padrao: etapa.funcao_padrao,
    prioridade: etapa.prioridade,
    prazo_offset_dias: etapa.prazo_offset_dias,
    requer_aprovacao: etapa.requer_aprovacao,
    tipo_aprovacao: etapa.tipo_aprovacao,
    depende_de_ordem: etapa.depende_de_ordem,
    parent_ordem: etapa.parent_ordem,
    quantidade: etapa.quantidade,
    dias_da_semana: etapa.dias_da_semana,
  }));
}

function somarDias(data: string, dias: number): string {
  const [ano, mes, dia] = data.split("-").map(Number);
  const resultado = new Date(Date.UTC(ano, mes - 1, dia + dias));
  return resultado.toISOString().slice(0, 10);
}
