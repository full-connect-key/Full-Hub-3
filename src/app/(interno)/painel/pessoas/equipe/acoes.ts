"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirGestorNaAcao } from "@/lib/acoes/guardas";
import { ErroDeAcao, executarAcao, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { hojeNaAgencia } from "@/lib/dominio/datas";
import { FUNCOES, areaDaFuncao } from "@/lib/dominio/equipe";
import { ehSocio } from "@/lib/auth/roles";
import { criarClienteServidor } from "@/lib/supabase/server";

const esquema = z.object({
  id: z.string().uuid(),
  nome: z.string().min(2, "Informe o nome completo.").max(120),
  role: z.enum(["colaborador", "desenvolvedor", "socio"]),
  cargo: z.string().max(120).optional().nullable(),
  funcao: z.enum(FUNCOES, { message: "Escolha a função da pessoa na agência." }),
  data_admissao: z.string().optional().nullable(),
  data_nascimento: z
    .string()
    .optional()
    .nullable()
    .refine(
      (v) => !v || v <= hojeNaAgencia(),
      "A data de nascimento não pode ser no futuro.",
    ),
  dias_ferias_ano: z.number().int().min(0).max(365),
});

function vazioParaNulo(valor: unknown): string | null {
  const texto = typeof valor === "string" ? valor.trim() : "";
  return texto === "" ? null : texto;
}

export async function salvarColaborador(dados: unknown): Promise<Resultado> {
  return executarAcao("salvarColaborador", async () => {
    const sessao = await exigirGestorNaAcao();

    const validacao = esquema.safeParse(dados);
    if (!validacao.success) {
      throw new ErroDeAcao(recusaDeValidacao("salvarColaborador", validacao.error, dados, "Confira os dados informados."));
    }
    const { id, nome, role, ...ficha } = validacao.data;

    const supabase = await criarClienteServidor();

    const { data: atual } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", id)
      .maybeSingle();

    if (!atual) throw new ErroDeAcao("Pessoa não encontrada.");

    const mudouORole = atual.role !== role;
    if (mudouORole && !ehSocio(sessao.profile.role)) {
      throw new ErroDeAcao("Apenas sócios alteram o perfil de acesso.");
    }

    const { data: perfilSalvo, error: erroDoPerfil } = await supabase
      .from("profiles")
      .update(mudouORole ? { nome: nome.trim(), role } : { nome: nome.trim() })
      .eq("id", id)
      .select("id, role")
      .maybeSingle();

    if (erroDoPerfil) throw new ErroDeAcao(`Não foi possível salvar: ${erroDoPerfil.message}`);
    if (!perfilSalvo) {
      throw new ErroDeAcao(
        "O banco recusou a gravação do perfil. Normalmente é o RLS: confira se seu perfil é desenvolvedor ou sócio.",
      );
    }

    // O trigger devolve o role antigo em silêncio quando quem edita não é
    // sócio. Comparar o que voltou é a única forma de a tela não mentir.
    if (mudouORole && perfilSalvo.role !== role) {
      throw new ErroDeAcao(
        "O banco não aceitou a troca do perfil de acesso. Apenas sócios podem fazer isso.",
      );
    }

    const { data: fichaSalva, error: erroDaFicha } = await supabase
      .from("team_members")
      .upsert(
        {
          user_id: id,
          cargo: vazioParaNulo(ficha.cargo),
          // A ÁREA É DERIVADA DA FUNÇÃO, e o servidor é quem a escreve: a
          // razão inteira está em `areaDaFuncao()`. O campo saiu das duas
          // telas, e derivá-la aqui — e não lá — é o que impede o cadastro e
          // a edição de discordarem sobre a área da mesma pessoa.
          area: areaDaFuncao(ficha.funcao),
          funcao: ficha.funcao,
          data_admissao: vazioParaNulo(ficha.data_admissao),
          data_nascimento: vazioParaNulo(ficha.data_nascimento),
          dias_ferias_ano: ficha.dias_ferias_ano,
        },
        { onConflict: "user_id" },
      )
      .select("id")
      .maybeSingle();

    if (erroDaFicha) throw new ErroDeAcao(`Não foi possível salvar a ficha: ${erroDaFicha.message}`);
    if (!fichaSalva) throw new ErroDeAcao("O banco recusou a gravação da ficha de RH.");

    revalidatePath("/painel/pessoas");
    revalidatePath(`/painel/pessoas/equipe/${id}`);
    return sucesso("Dados salvos.");
  });
}
