import "server-only";

import { obterUsuario } from "@/lib/auth/dal";
import { ouFalha } from "@/lib/dados/consulta";
import { criarClienteServidor } from "@/lib/supabase/server";

export type SituacaoDaTarefa = "esperando" | "virou_task" | "so_registro";

export type TarefaRegistrada = {
  id: string;
  titulo: string;
  descricao: string | null;
  feitoEm: string;
  minutos: number | null;
  situacao: SituacaoDaTarefa;
  nota: string | null;
  taskId: string | null;
  autor: string;
  cliente: string | null;
  /** O registro é de quem está olhando (o Atendimento lê os de todos). */
  minha: boolean;
};

/**
 * As tarefas registradas (0252). Quem registra vê as suas; o Atendimento e a
 * gestão veem as de todos — é a policy `tarefas_registradas_select`.
 */
export async function tarefasRegistradas(): Promise<TarefaRegistrada[]> {
  const supabase = await criarClienteServidor();
  const user = await obterUsuario();

  const linhas = ouFalha(
    "as tarefas registradas",
    await supabase
      .from("tarefas_registradas")
      .select(
        "id, autor_id, client_id, titulo, descricao, feito_em, minutos, situacao, nota, task_id, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(200),
  );
  if (linhas.length === 0) return [];

  const idsDePessoas = [...new Set(linhas.map((l) => l.autor_id))];
  const idsDeContas = [
    ...new Set(linhas.map((l) => l.client_id).filter((c): c is string => !!c)),
  ];
  const [pessoas, contas] = await Promise.all([
    supabase.from("profiles").select("id, nome").in("id", idsDePessoas),
    idsDeContas.length > 0
      ? supabase.from("clients").select("id, nome_empresa").in("id", idsDeContas)
      : Promise.resolve({ data: [] as { id: string; nome_empresa: string }[], error: null }),
  ]);
  const nomes = new Map(
    ouFalha("quem registrou as tarefas", pessoas).map((p) => [p.id, p.nome]),
  );
  const empresas = new Map(
    ouFalha("as contas das tarefas registradas", contas).map((c) => [
      c.id,
      c.nome_empresa,
    ]),
  );

  return linhas.map((l) => ({
    id: l.id,
    titulo: l.titulo,
    descricao: l.descricao,
    feitoEm: l.feito_em,
    minutos: l.minutos,
    situacao: l.situacao,
    nota: l.nota,
    taskId: l.task_id,
    autor: nomes.get(l.autor_id) ?? "Alguém da equipe",
    cliente: l.client_id ? (empresas.get(l.client_id) ?? null) : null,
    minha: l.autor_id === user?.id,
  }));
}
