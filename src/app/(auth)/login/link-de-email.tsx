"use client";

import { useEffect } from "react";

export function LinkDeEmailNaEntrada() {
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes("access_token=") && hash.includes("type=recovery")) {
      window.location.replace(`/redefinir-senha/entrar${hash}`);
    }
  }, []);
  return null;
}
