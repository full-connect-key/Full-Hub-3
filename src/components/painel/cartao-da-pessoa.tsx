import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { iniciaisDe } from "@/components/shared/user-avatar";
import { ROTULOS_DE_ROLE } from "@/lib/auth/roles";
import type { UserRole } from "@/lib/supabase/database.types";

export function CartaoDaPessoa({
  nome,
  cargo,
  role,
  avatarUrl,
}: {
  nome: string;
  cargo: string | null;
  role: UserRole;
  avatarUrl: string | null;
}) {
  return (
    <div className="bg-surface-sidebar-2 recolhido:lg:justify-center recolhido:lg:px-2 flex items-center gap-3 rounded-lg px-3 py-2.5">
      <Avatar className="size-8 shrink-0">
        {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
        <AvatarFallback className="bg-brand-blue text-brand-foreground text-xs font-semibold">
          {iniciaisDe(nome)}
        </AvatarFallback>
      </Avatar>

      <span className="recolhido:lg:hidden flex min-w-0 flex-col leading-tight">
        <span className="text-text-primary truncate text-sm font-medium">{nome}</span>
        {cargo ? (
          <span className="text-text-muted truncate text-xs">{cargo}</span>
        ) : null}
        <span className="text-accent-strong truncate text-[11px] font-medium">
          {ROTULOS_DE_ROLE[role]}
        </span>
      </span>
    </div>
  );
}
