export const COOKIE_DA_CONTA = "fullhub_conta";
export const CABECALHO_DA_CONTA = "x-fullhub-conta";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O valor do cookie, só se tiver forma de id — o resto é ignorado. */
export function contaValida(valor: string | null | undefined): string | null {
  return valor && UUID.test(valor) ? valor : null;
}
