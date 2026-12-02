const SINAIS = [
  "could not find the function",
  "could not find the",
  "schema cache",
  "pgrst202",
  "pgrst204",
];

/** É um erro de schema desatualizado? */
export function ehMigrationPendente(mensagem: string): boolean {
  const m = mensagem.toLowerCase();
  // As DUAS metades: "não achei" e "no cache de schema". Só a segunda pegaria
  // qualquer menção a cache; só a primeira pegaria um "não encontrado"
  // qualquer, que é a metade das recusas do produto.
  return m.includes("schema cache") && SINAIS.some((s) => m.includes(s));
}

export function explicarMigrationPendente(mensagem: string): string {
  return (
    "Esta tela está pedindo ao banco uma coisa que ele ainda não tem — o código " +
    "subiu e a migration correspondente não foi aplicada. Não é erro seu nem da " +
    "tela: alguém precisa rodar as migrations pendentes no Supabase (o " +
    "scripts/onde-esta-o-banco.sql diz qual falta). Detalhe técnico: " +
    mensagem
  );
}

/** Traduz se for o caso; devolve a original se não for. */
export function traduzirErroDoBanco(mensagem: string): string {
  return ehMigrationPendente(mensagem) ? explicarMigrationPendente(mensagem) : mensagem;
}
