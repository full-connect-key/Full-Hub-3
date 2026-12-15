import type {
  SituacaoDaTarefa,
  TarefaRegistrada,
} from "../../src/lib/dados/tarefas-registradas";

export type { SituacaoDaTarefa, TarefaRegistrada };

export async function tarefasRegistradas(): Promise<TarefaRegistrada[]> {
  return [
    {
      id: "7a000000-0000-0000-0000-000000000001",
      titulo: "Ajuste no banner do site a pedido do cliente por telefone",
      descricao: "Troca da data no banner principal.",
      feitoEm: new Date().toISOString().slice(0, 10),
      minutos: 40,
      situacao: "esperando",
      nota: null,
      taskId: null,
      autor: "Marina Costa",
      cliente: "Cliente Exemplo",
      minha: true,
    },
    {
      id: "7a000000-0000-0000-0000-000000000002",
      titulo: "Recorte de fotos para a apresentação comercial",
      descricao: null,
      feitoEm: new Date().toISOString().slice(0, 10),
      minutos: 90,
      situacao: "so_registro",
      nota: "Fica como registro: apoio interno.",
      taskId: null,
      autor: "Bruno Lima",
      cliente: null,
      minha: false,
    },
  ];
}
