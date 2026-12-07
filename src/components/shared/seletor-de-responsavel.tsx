"use client";

import { UserAvatar } from "@/components/shared/user-avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** O valor que o `Select` do Radix usa para "ninguém": ele não aceita "". */
export const SEM_RESPONSAVEL = "__sem__";

export type PessoaDoSeletor = {
  id: string;
  nome: string;
  avatar_url?: string | null;
};

export function SeletorDeResponsavel({
  valor,
  atual,
  equipe,
  aoMudar,
  podeEditar,
  compacto = false,
  desabilitado = false,
}: {
  valor: string | null;
  atual?: PessoaDoSeletor | null;
  equipe: PessoaDoSeletor[];
  aoMudar: (responsavelId: string | null) => void;
  podeEditar: boolean;
  compacto?: boolean;
  desabilitado?: boolean;
}) {
  const pessoa = valor
    ? ((atual?.id === valor ? atual : undefined) ??
      equipe.find((p) => p.id === valor))
    : undefined;

  // O NOME DE QUEM NINGUÉM SABE QUEM É, e a ausência é honesta: sobra o caso
  // em que há `responsavel_id` gravado e nem a lista nem a linha sabem de quem
  // é. Escrever "sem responsável" afirmaria que a etapa não tem dono; o que a
  // tela sabe é que não sabe quem é.
  const rotulo = pessoa
    ? pessoa.nome
    : valor
      ? "Responsável fora da equipe"
      : "Sem responsável";

  const conteudo = pessoa ? (
    <span className="flex items-center gap-1.5">
      <UserAvatar
        name={pessoa.nome}
        src={pessoa.avatar_url}
        size="sm"
        tooltip={false}
      />
      {compacto ? null : <span className="truncate">{pessoa.nome}</span>}
    </span>
  ) : (
    // NO COMPACTO A FRASE ENCURTA e nunca troca de sentido: "fora da equipe"
    // é a mesma informação de "Responsável fora da equipe" numa linha que tem
    // dez peças disputando a largura, e o rótulo inteiro continua no
    // `aria-label` e no `title`.
    <span
      className={cn("truncate", compacto && "text-muted-foreground text-xs")}
    >
      {compacto ? (valor ? "fora da equipe" : "sem responsável") : rotulo}
    </span>
  );

  if (!podeEditar) {
    return pessoa ? (
      <UserAvatar name={pessoa.nome} src={pessoa.avatar_url} size="sm" />
    ) : (
      <span className="text-muted-foreground text-xs" title={rotulo}>
        {compacto ? (valor ? "fora da equipe" : "sem responsável") : rotulo}
      </span>
    );
  }

  return (
    <Select
      value={valor ?? SEM_RESPONSAVEL}
      disabled={desabilitado}
      onValueChange={(escolhido) =>
        aoMudar(escolhido === SEM_RESPONSAVEL ? null : escolhido)
      }
    >
      <SelectTrigger
        aria-label={`Responsável: ${rotulo}`}
        title={compacto ? `Responsável: ${rotulo}` : undefined}
        className={cn(
          compacto
            ? // O GATILHO SEM CHROME, E O CHEVRON APARECE EM REPOUSO.
              //
              // A primeira versão era `[&>svg]:opacity-0 hover:…:opacity-100`,
              // e ela errava o pedido inteiro: *"quero que a plataforma de
              // maneira geral seja intuitiva"*. Em repouso o controle ficava
              // IDÊNTICO ao `<span>` morto que ele substituiu — o nome da
              // pessoa, ou "sem responsável", em texto cinza. Quem não passasse
              // o ponteiro por cima não tinha como saber que ali se clica, que
              // é exatamente a queixa que abriu esta entrega.
              //
              // **E A IMAGEM PROVOU ISSO**, pelo outro lado: a tela do
              // protótipo precisava ABRIR a lista para a peça aparecer — e
              // fotografar um `Select` aberto custa três nós de
              // `aria-hidden-focus` no axe, que é comportamento dos 52 Selects
              // do produto e não desta tela. Com o chevron em repouso, a
              // imagem fechada já prova que o controle existe.
              //
              // Ele é `--text-muted` e some para `--text-primary` no ponteiro:
              // visível o bastante para dizer "aqui se escolhe", discreto o
              // bastante para onze linhas não virarem onze setas gritando.
              "h-auto w-auto gap-1 border-0 bg-transparent p-0 shadow-none focus-visible:ring-1 data-[size=default]:h-auto [&>svg]:text-muted-foreground hover:[&>svg]:text-foreground focus-visible:[&>svg]:text-foreground"
            : "w-full",
        )}
      >
        {compacto ? conteudo : <SelectValue />}
      </SelectTrigger>
      <SelectContent>
        {/* "Sem responsável" É UMA OPÇÃO e fica no topo: tirar o dono de uma
            etapa é um estado que o produto desenha — o board diz isso, e a
            abertura do mês de social avisa por extenso. */}
        <SelectItem value={SEM_RESPONSAVEL}>Sem responsável</SelectItem>
        {equipe.map((p) => (
          <SelectItem key={p.id} value={p.id} textValue={p.nome}>
            <span className="flex items-center gap-2">
              <UserAvatar
                name={p.nome}
                src={p.avatar_url}
                size="sm"
                tooltip={false}
              />
              {p.nome}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
