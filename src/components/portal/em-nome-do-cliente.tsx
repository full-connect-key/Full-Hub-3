"use client";

import { createContext, useContext } from "react";

/**
 * O SÓCIO DECIDE EM NOME DO CLIENTE — pedido do usuário: o cliente aprova por
 * fora (WhatsApp, ligação) e alguém precisa registrar isso no Hub.
 *
 * Na visualização administrativa (`/portal/{slug}`) os botões de decisão
 * ficam desligados para a equipe. Este contexto os religa SÓ para o sócio; a
 * resposta vem do servidor (o layout pergunta ao perfil) e o banco confere de
 * novo com `is_socio()` na hora de gravar (0184).
 */
const Contexto = createContext(false);

export function EmNomeDoCliente({
  pode,
  children,
}: {
  pode: boolean;
  children: React.ReactNode;
}) {
  return <Contexto.Provider value={pode}>{children}</Contexto.Provider>;
}

export function useEmNomeDoCliente(): boolean {
  return useContext(Contexto);
}
