import { UserAvatar } from "@/components/shared/user-avatar";

/**
 * UMA PESSOA NUMA LISTA DE ESCOLHA: a foto e o nome.
 *
 * Pedido do usuário: "em todo lugar que apareça um campo de selecionar a
 * pessoa responsável, tenha a FOTO da pessoa". Eram catorze seletores, cada
 * um escrevendo só o nome. Este é o desenho único da opção; quem não tem foto
 * cadastrada aparece com as iniciais, no mesmo lugar.
 *
 * Aceita a ficha como ela vier — `avatar_url` (do banco) ou `avatar` (já
 * mapeado) —, para nenhuma tela precisar remontar o objeto só por isso.
 */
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
