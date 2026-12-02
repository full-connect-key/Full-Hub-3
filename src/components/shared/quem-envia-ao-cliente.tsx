"use client";

import { createContext, useContext } from "react";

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
