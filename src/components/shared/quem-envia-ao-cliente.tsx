"use client";

import { createContext, useContext } from "react";

/**
 * QUEM PODE ENVIAR AO CLIENTE, dito uma vez pela página e lido pelos botões.
 *
 * A resposta é a do banco (`is_atendimento()`: Atendimento, sócio ou
 * desenvolvedor) e a página já a tem. Em Minhas Tasks o botão mora três
 * componentes abaixo, em três visões diferentes — passar a resposta de mão em
 * mão por nove assinaturas é o tipo de coisa que uma delas esquece.
 */
const Contexto = createContext<boolean | null>(null);

export function QuemEnviaAoCliente({
  pode,
  children,
}: {
  pode: boolean;
  children: React.ReactNode;
}) {
  return <Contexto.Provider value={pode}>{children}</Contexto.Provider>;
}

/** `null` quando a página não disse nada: vale a regra do componente. */
export function usePodeEnviarAoCliente(): boolean | null {
  return useContext(Contexto);
}
