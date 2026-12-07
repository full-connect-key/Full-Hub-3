"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { createClient } from "@supabase/supabase-js";

import { SITE_URL, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";
import {
  consumirTentativa,
  enderecoDeQuemChama,
  esperePor,
  LIMITES,
  perdoarTentativas,
} from "@/lib/acoes/limite";
import { COOKIE_DA_CONTA } from "@/lib/dominio/conta-do-portal";
import { criarClienteServidor } from "@/lib/supabase/server";
import { ehCliente, rotaInicialDoRole } from "./roles";
import { esquemaDeLogin, esquemaDeNovaSenha, esquemaDeRecuperacao } from "./esquemas";

export type EstadoFormulario = { erro?: string; sucesso?: string };

function traduzirErro(mensagem: string, contexto: string): string {
  console.error(`[auth:${contexto}] Supabase respondeu: ${mensagem}`);

  const m = mensagem.toLowerCase();
  if (m.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed"))
    return "Confirme seu e-mail antes de entrar. Verifique a caixa de entrada.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.";
  if (m.includes("password should be at least"))
    return "A senha precisa ter pelo menos 8 caracteres.";
  if (m.includes("new password should be different"))
    return "A nova senha precisa ser diferente da atual.";
  if (m.includes("fetch failed") || m.includes("network"))
    return "Não foi possível falar com o Supabase. Confira a conexão e as variáveis de ambiente.";

  // Login por e-mail desligado no projeto. Acontece ao desmarcar "Enable
  // Email provider" querendo desmarcar "Enable Sign Ups" — são dois
  // interruptores na mesma tela, e um deles mata o login de todo mundo.
  if (m.includes("logins are disabled") || m.includes("provider is disabled"))
    return "O login por e-mail está desligado no Supabase. Em Authentication → Sign In / Providers, religue o provedor Email — o que fecha o cadastro é “Enable Sign Ups”, não o provedor.";

  // Chave anon errada, trocada ou revogada.
  if (m.includes("invalid api key") || m.includes("invalid jwt"))
    return "A chave do Supabase não foi aceita. Confira NEXT_PUBLIC_SUPABASE_ANON_KEY no servidor e reconstrua — o valor é embutido no build.";

  // Schema de auth incompleto, ou a migration não rodou inteira.
  if (m.includes("database error"))
    return "O banco recusou a consulta de autenticação. Abra /status para o diagnóstico.";

  return "Não foi possível entrar, e não foi por causa da senha. Isto é configuração: abra /status para o diagnóstico, ou veja o motivo exato no log do servidor.";
}

function destinoDepoisDoLogin(role: Parameters<typeof rotaInicialDoRole>[0], pedido: string) {
  const padrao = rotaInicialDoRole(role);
  if (!pedido.startsWith("/") || pedido.startsWith("//")) return padrao;

  const areaDoCliente = pedido === "/portal" || pedido.startsWith("/portal/");
  const areaInterna = pedido === "/painel" || pedido.startsWith("/painel/");

  if (ehCliente(role) && areaDoCliente) return pedido;
  if (!ehCliente(role) && areaInterna) return pedido;
  return padrao;
}

export async function entrar(
  _estadoAnterior: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const validacao = esquemaDeLogin.safeParse({
    email: String(formData.get("email") ?? "").trim(),
    senha: String(formData.get("senha") ?? ""),
  });

  if (!validacao.success) {
    return { erro: validacao.error.issues[0]?.message ?? "Confira os dados informados." };
  }

  const email = validacao.data.email.toLowerCase();
  const ip = await enderecoDeQuemChama();
  const chaveDoEmail = `login:email:${email}`;

  const porEmail = await consumirTentativa(chaveDoEmail, LIMITES.loginPorEmail);
  const porIp = ip
    ? await consumirTentativa(`login:ip:${ip}`, LIMITES.loginPorIp)
    : { permitido: true, espereSegundos: 0 };

  if (!porEmail.permitido || !porIp.permitido) {
    const espere = Math.max(
      porEmail.permitido ? 0 : porEmail.espereSegundos,
      porIp.permitido ? 0 : porIp.espereSegundos,
    );
    console.error(`[auth:entrar] limite de tentativas atingido (ip=${ip ?? "?"})`);
    return {
      erro: `Muitas tentativas seguidas. Aguarde ${esperePor(espere)} e tente de novo.`,
    };
  }

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: validacao.data.email,
    password: validacao.data.senha,
  });

  if (error || !data.user) {
    return { erro: error ? traduzirErro(error.message, "entrar") : "E-mail ou senha incorretos." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, ativo")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile) {
    await supabase.auth.signOut();
    return {
      erro: "Sua conta existe, mas ainda não tem perfil de acesso. Fale com a equipe interna.",
    };
  }

  if (!profile.ativo) {
    await supabase.auth.signOut();
    return { erro: "Esta conta está desativada. Fale com a equipe interna." };
  }

  await perdoarTentativas(chaveDoEmail);

  // A CONTA DO PORTAL É PERGUNTADA A CADA ENTRADA (0192): quem administra
  // mais de uma empresa escolhe de novo, e a escolha de quem usou este
  // navegador antes não vale para quem entra agora.
  (await cookies()).delete(COOKIE_DA_CONTA);

  const destino = destinoDepoisDoLogin(
    profile.role,
    String(formData.get("redirecionar") ?? ""),
  );

  revalidatePath("/", "layout");
  // redirect() funciona lancando uma excecao interna do Next: precisa ficar
  // fora de qualquer try/catch.
  redirect(destino);
}

export async function sair(): Promise<void> {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  (await cookies()).delete(COOKIE_DA_CONTA);
  revalidatePath("/", "layout");
  redirect("/login");
}

export async function enviarLinkDeRecuperacao(
  _estadoAnterior: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const validacao = esquemaDeRecuperacao.safeParse({
    email: String(formData.get("email") ?? "").trim(),
  });

  if (!validacao.success) {
    return { erro: validacao.error.issues[0]?.message ?? "Confira o e-mail informado." };
  }

  const emailPedido = validacao.data.email.toLowerCase();
  const enderecoIp = await enderecoDeQuemChama();

  const cotaEmail = await consumirTentativa(
    `recuperacao:email:${emailPedido}`,
    LIMITES.recuperacaoPorEmail,
  );
  const cotaIp = enderecoIp
    ? await consumirTentativa(`recuperacao:ip:${enderecoIp}`, LIMITES.recuperacaoPorIp)
    : { permitido: true, espereSegundos: 0 };

  if (!cotaEmail.permitido || !cotaIp.permitido) {
    const espere = Math.max(
      cotaEmail.permitido ? 0 : cotaEmail.espereSegundos,
      cotaIp.permitido ? 0 : cotaIp.espereSegundos,
    );
    console.error(
      `[auth:recuperar-senha] limite atingido (ip=${enderecoIp ?? "?"})`,
    );
    return {
      erro: `Muitos pedidos seguidos. Aguarde ${esperePor(espere)} e tente de novo.`,
    };
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.auth.resetPasswordForEmail(validacao.data.email, {
    redirectTo: `${await enderecoDoSite()}/redefinir-senha/entrar`,
  });

  if (error) return { erro: traduzirErro(error.message, "recuperar-senha") };

  // Resposta identica havendo conta ou nao: nao entregamos a quem tenta
  // adivinhar a informacao de quais e-mails existem.
  return {
    sucesso: "Se houver uma conta com esse e-mail, o link de redefinição chega em instantes.",
  };
}

async function enderecoDoSite(): Promise<string> {
  const cabecalhos = await headers();
  const origem = cabecalhos.get("origin");
  if (origem && /^https?:\/\/[^/]+$/.test(origem)) return origem;
  const host = cabecalhos.get("x-forwarded-host") ?? cabecalhos.get("host");
  if (host && !host.startsWith("localhost") && /^[a-z0-9.-]+(:\d+)?$/i.test(host)) {
    return `https://${host}`;
  }
  return SITE_URL;
}

export async function entrarPeloLinkDeEmail(
  acesso: string,
  renovacao: string,
): Promise<EstadoFormulario> {
  if (typeof acesso !== "string" || typeof renovacao !== "string" || !acesso || !renovacao) {
    return { erro: "Link expirado ou inválido. Peça um novo link de redefinição." };
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.setSession({
    access_token: acesso,
    refresh_token: renovacao,
  });
  if (error) {
    console.error("[auth:link-de-email]", error.message);
    return { erro: "Link expirado ou inválido. Peça um novo link de redefinição." };
  }

  redirect("/redefinir-senha");
}

export async function definirNovaSenha(
  _estadoAnterior: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const validacao = esquemaDeNovaSenha.safeParse({
    senha: String(formData.get("senha") ?? ""),
    confirmacao: String(formData.get("confirmacao") ?? ""),
  });

  if (!validacao.success) {
    return { erro: validacao.error.issues[0]?.message ?? "Confira as senhas informadas." };
  }

  const supabase = await criarClienteServidor();

  // O link do e-mail ja criou uma sessao temporaria. Sem ela nao ha o que
  // redefinir -- normalmente quer dizer que o link expirou.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { erro: "Link expirado ou inválido. Peça um novo link de redefinição." };
  }

  const { error } = await supabase.auth.updateUser({ password: validacao.data.senha });
  if (error) return { erro: traduzirErro(error.message, "definir-senha") };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  revalidatePath("/", "layout");
  redirect(profile ? rotaInicialDoRole(profile.role) : "/login");
}
