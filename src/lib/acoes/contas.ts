import "server-only";

import { gerarSenhaProvisoria } from "./senha-provisoria";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import type { UserRole } from "@/lib/supabase/database.types";

import { ErroDeAcao, mensagemDeErro } from "./resultado";

export type ContaCriada = {
  usuarioId: string;
  /** Já tinha conta no Full Hub: nada foi criado, só reaproveitado. */
  jaExistia: boolean;
  emailEnviado: boolean;
  /** Só vem preenchido quando o e-mail não pôde ser enviado. */
  linkDeSenha: string | null;
  /** Motivo real da falha de envio, para explicar na tela. */
  motivoDoEmail: string | null;
};

export type ClienteAdmin = ReturnType<typeof criarClienteAdmin>;

/** Traduz os erros do Supabase Auth que a equipe vai encontrar de verdade. */
export function traduzirErroDeAuth(mensagem: string): string {
  const m = mensagem.toLowerCase();
  if (m.includes("already registered") || m.includes("already been registered")) {
    return "Já existe uma conta com esse e-mail.";
  }
  if (m.includes("invalid email")) return "Esse e-mail não parece válido.";
  if (m.includes("rate limit") || m.includes("too many")) {
    return "Muitos envios seguidos. Aguarde alguns minutos e tente de novo.";
  }
  if (m.includes("service_role") || m.includes("not authorized") || m.includes("invalid api key")) {
    return (
      "A chave de serviço do Supabase não está configurada ou está errada. " +
      "Confira SUPABASE_SERVICE_ROLE_KEY no .env.local e reinicie o servidor."
    );
  }
  if (m.includes("database error")) {
    return `O banco recusou a criação da conta: ${mensagem}. Rode a migration 0005.`;
  }
  return mensagem;
}

/** O admin, com erro legível quando a chave não está configurada. */
export function adminOuErro(): ClienteAdmin {
  try {
    return criarClienteAdmin();
  } catch (e) {
    throw new ErroDeAcao(traduzirErroDeAuth(mensagemDeErro(e)));
  }
}

export async function criarConta(
  admin: ClienteAdmin,
  { email, nome, role }: { email: string; nome: string; role: UserRole },
): Promise<{ usuarioId: string; jaExistia: boolean; senhaProvisoria: string | null }> {
  const enderecoNormalizado = email.trim().toLowerCase();

  const { data: existente } = await admin
    .from("profiles")
    .select("id, role, nome")
    .eq("email", enderecoNormalizado)
    .maybeSingle();

  if (existente) return { usuarioId: existente.id, jaExistia: true, senhaProvisoria: null };

  const senhaProvisoria = gerarSenhaProvisoria();

  const { data, error } = await admin.auth.admin.createUser({
    email: enderecoNormalizado,
    email_confirm: true,
    password: senhaProvisoria,
    user_metadata: { nome, role },
  });

  if (error || !data.user) {
    throw new ErroDeAcao(traduzirErroDeAuth(error?.message ?? "Falha ao criar a conta."));
  }

  const usuarioId = data.user.id;

  // O trigger handle_new_user já deve ter criado o profile. A partir da 0005
  // ele não derruba mais o cadastro quando falha, só avisa no log — então
  // conferimos e criamos a linha na mão se precisar.
  const { error: erroDoPerfil } = await admin
    .from("profiles")
    .upsert(
      {
        id: usuarioId,
        email: enderecoNormalizado,
        nome,
        role,
        ativo: true,
        deve_trocar_senha: true,
      },
      { onConflict: "id" },
    );

  if (erroDoPerfil) {
    await admin.auth.admin.deleteUser(usuarioId).catch(() => undefined);
    throw new ErroDeAcao(
      `A conta foi criada mas o perfil falhou (${erroDoPerfil.message}). Nada foi mantido — tente de novo.`,
    );
  }

  return { usuarioId, jaExistia: false, senhaProvisoria };
}

/** Desfaz uma conta recém-criada quando um passo seguinte falha. */
export async function desfazerConta(admin: ClienteAdmin, usuarioId: string): Promise<void> {
  const { error } = await admin.auth.admin.deleteUser(usuarioId);
  if (error) {
    console.error("[contas] rollback nao conseguiu apagar o usuario", usuarioId, error);
  }
}
