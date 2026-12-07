"use client";

import { createContext, useContext } from "react";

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
