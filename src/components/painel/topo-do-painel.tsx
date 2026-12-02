"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

export function TopoDoPainel({ children }: { children: React.ReactNode }) {
  const [rolou, setRolou] = useState(false);

  useEffect(() => {
    const aoRolar = () => setRolou(window.scrollY > 0);
    // Lido uma vez na montagem: quem chega por um link com âncora, ou volta
    // para uma página que o navegador restaura rolada, já começa rolado.
    aoRolar();
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => window.removeEventListener("scroll", aoRolar);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex h-16 items-center gap-2 px-3 sm:gap-3 lg:px-6",
        // Sem transição: um esmaecimento deixaria o conteúdo aparecer por
        // baixo durante a troca, que é justamente o que isto existe para
        // impedir.
        rolou && "bg-surface-page",
      )}
    >
      {children}
    </header>
  );
}
