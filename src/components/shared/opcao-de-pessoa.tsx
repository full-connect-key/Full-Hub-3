import { UserAvatar } from "@/components/shared/user-avatar";

export function OpcaoDePessoa({
  pessoa,
  complemento,
}: {
  pessoa: { nome: string; avatar_url?: string | null; avatar?: string | null };
  /** Um texto a mais depois do nome (a função, por exemplo). */
  complemento?: string | null;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <UserAvatar
        name={pessoa.nome}
        src={pessoa.avatar_url ?? pessoa.avatar ?? null}
        size="xs"
        tooltip={false}
      />
      <span className="truncate">
        {pessoa.nome}
        {complemento ? ` · ${complemento}` : ""}
      </span>
    </span>
  );
}
