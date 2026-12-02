import {
  siFacebook,
  siInstagram,
  siLinkedin,
  siPinterest,
  siTiktok,
  siX,
  siYoutube,
} from "simple-icons";

import { ROTULO_DA_PLATAFORMA } from "@/lib/dominio/posts";
import type { PlataformaSocial } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

const DESENHO: Record<PlataformaSocial, string> = {
  instagram: siInstagram.path,
  facebook: siFacebook.path,
  linkedin: siLinkedin.path,
  tiktok: siTiktok.path,
  youtube: siYoutube.path,
  twitter: siX.path,
  pinterest: siPinterest.path,
};

export function IconeDaRede({
  plataforma,
  className,
}: {
  plataforma: PlataformaSocial;
  className?: string;
}) {
  return (
    <svg
      role="img"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={cn("size-3.5 shrink-0", className)}
    >
      <title>{ROTULO_DA_PLATAFORMA[plataforma]}</title>
      <path d={DESENHO[plataforma]} />
    </svg>
  );
}
