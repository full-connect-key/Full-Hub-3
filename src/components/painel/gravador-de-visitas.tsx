"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import { registrarVisita } from "@/app/(interno)/painel/_actions/visitas";

export function GravadorDeVisitas() {
  const caminho = usePathname();
  const ultima = useRef<string | null>(null);

  useEffect(() => {
    if (!caminho || ultima.current === caminho) return;
    ultima.current = caminho;
    // SEM `chamarAcao`: aquele embrulho existe para transformar a rejeição em
    // mensagem de tela, e aqui não há tela que a mostre. O `catch` é o que
    // impede uma promessa rejeitada de subir para o console como erro não
    // tratado numa navegação que deu certo.
    void registrarVisita(caminho).catch(() => {});
  }, [caminho]);

  return null;
}
