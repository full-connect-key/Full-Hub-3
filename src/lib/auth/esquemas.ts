import { z } from "zod";

const email = z
  .string()
  .min(1, "Informe seu e-mail.")
  .email("Esse e-mail não parece válido.");

const senha = z.string().min(1, "Informe sua senha.");

export const esquemaDeLogin = z.object({
  email,
  senha,
});

export const esquemaDeRecuperacao = z.object({
  email,
});

export const esquemaDeNovaSenha = z
  .object({
    senha: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres."),
    confirmacao: z.string().min(1, "Repita a senha."),
  })
  .refine((dados) => dados.senha === dados.confirmacao, {
    message: "As duas senhas não são iguais.",
    path: ["confirmacao"],
  });

export type DadosDeLogin = z.infer<typeof esquemaDeLogin>;
export type DadosDeRecuperacao = z.infer<typeof esquemaDeRecuperacao>;
export type DadosDeNovaSenha = z.infer<typeof esquemaDeNovaSenha>;
