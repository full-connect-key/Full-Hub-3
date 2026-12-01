/**
 * A CONTA QUE O CLIENTE ESTÁ VENDO (0192).
 *
 * Quem administra mais de uma empresa escolhe uma ao entrar. A escolha mora
 * num cookie de sessão — some ao fechar o navegador, então a pergunta volta a
 * cada entrada — e viaja ao banco no cabeçalho de toda consulta, onde
 * `my_client_ids()` a usa para estreitar o portal inteiro àquela empresa.
 *
 * Os nomes moram aqui porque três lugares precisam do mesmo texto: o cliente
 * Supabase do servidor, o do navegador e a ação que grava a escolha.
 */
export const COOKIE_DA_CONTA = "fullhub_conta";
export const CABECALHO_DA_CONTA = "x-fullhub-conta";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O valor do cookie, só se tiver forma de id — o resto é ignorado. */
export function contaValida(valor: string | null | undefined): string | null {
  return valor && UUID.test(valor) ? valor : null;
}
