
export type Operacao = "INSERT" | "UPDATE" | "DELETE";

export const ROTULOS_DE_TABELA: Record<string, string> = {
  profiles: "Perfil de acesso",
  clients: "Cliente",
  client_users: "Acesso ao portal",
  team_members: "Ficha da equipe",
  finance_entries: "Gasto",
  finance_categories: "Categoria de gasto",
  hr_requests: "Day Off",
  tasks: "Demanda",
  subtasks: "Etapa",
  campaigns: "Campanha",
  posts: "Post",
  deliverables: "Material de campanha",
};

export const ROTULOS_DE_OPERACAO: Record<Operacao, string> = {
  INSERT: "Criou",
  UPDATE: "Mudou",
  DELETE: "Apagou",
};

/** Nome de coluna → o que a pessoa chama aquilo. */
export const ROTULOS_DE_COLUNA: Record<string, string> = {
  role: "perfil de acesso",
  ativo: "situação",
  nome: "nome",
  nome_empresa: "nome da empresa",
  slug: "endereço do portal",
  email: "e-mail",
  telefone: "telefone",
  cargo: "cargo",
  funcao: "função na agência",
  area: "área",
  valor: "valor",
  status: "situação",
  competencia: "competência",
  vencimento: "vencimento",
  pagamento: "pagamento",
  dias_uteis: "dias",
  inicio: "início",
  fim: "fim",
  data_inicio: "início",
  data_fim: "fim",
  prazo: "prazo",
  capacidade_minutos_dia: "capacidade por dia",
  dias_ferias_ano: "dias de day off por ano",
  max_parcelas_ferias: "parcelas de day off",
  deve_trocar_senha: "precisa trocar a senha",
  link_entrega: "pasta de entrega",
  titulo: "título",
  client_id: "cliente",
  user_id: "pessoa",
  criado_por: "criado por",
  created_at: "criado em",
  descricao: "descrição",
  observacoes: "observações",
};

export function rotuloDaColuna(coluna: string): string {
  return ROTULOS_DE_COLUNA[coluna] ?? coluna.replaceAll("_", " ");
}

export function rotuloDaTabela(tabela: string): string {
  return ROTULOS_DE_TABELA[tabela] ?? tabela;
}

export function valorLegivel(valor: unknown): string {
  if (valor === null || valor === undefined) return "(vazio)";
  if (typeof valor === "boolean") return valor ? "sim" : "não";
  if (typeof valor === "string") {
    const limpo = valor.trim();
    if (limpo === "") return "(vazio)";
    // TEXTO LONGO É CORTADO, e o corte é dito. Um briefing inteiro numa célula
    // de tabela empurra tudo o mais para fora da tela — e o que a auditoria
    // precisa responder é "mudou", não "mudou para exatamente este texto".
    return limpo.length > 80 ? `${limpo.slice(0, 80)}…` : limpo;
  }
  if (typeof valor === "number") return String(valor);
  return JSON.stringify(valor);
}

export const TABELAS_AUDITADAS = Object.keys(ROTULOS_DE_TABELA);
