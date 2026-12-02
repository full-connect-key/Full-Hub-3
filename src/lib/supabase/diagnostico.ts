import "server-only";

import { SUPABASE_ANON_KEY, SUPABASE_URL, variaveisFaltando } from "@/lib/env";
import { servicoConfigurado } from "./admin";
import { emailConfigurado, enderecoDeDesvio, envioAoVivo } from "@/lib/email/config";
import { driveConfigurado, faltandoNoDrive } from "@/lib/drive/config";
import { criarClienteServidor } from "./server";

export type Situacao = "ok" | "alerta" | "falha";

export type Checagem = {
  nome: string;
  situacao: Situacao;
  detalhe: string;
  /** O que fazer quando nao esta ok. */
  comoResolver?: string;
};

export type Diagnostico = {
  situacaoGeral: Situacao;
  host: string | null;
  verificadoEm: string;
  checagens: Checagem[];
};

const TEMPO_LIMITE_MS = 8000;

/** As variaveis publicas estao preenchidas e a URL faz sentido? */
function checarVariaveis(): Checagem {
  const faltando = variaveisFaltando();

  if (faltando.length > 0) {
    return {
      nome: "Variáveis de ambiente",
      situacao: "falha",
      detalhe: `Faltando: ${faltando.join(", ")}.`,
      comoResolver:
        "Copie .env.local.example para .env.local e preencha com os dados de Supabase > Project Settings > Data API e API Keys.",
    };
  }

  try {
    const url = new URL(SUPABASE_URL);

    // Barra no final, ou qualquer caminho depois do dominio. E invisivel na
    // tela e quebra toda chamada montada por concatenacao -- o supabase-js
    // guarda a URL como recebeu, sem tirar a barra.
    const temBarraFinal = SUPABASE_URL.trimEnd().endsWith("/");
    if (url.pathname !== "/" || temBarraFinal) {
      // A URL certa sai da errada: o que sobra tirando o caminho. Mostrar o
      // valor pronto poupa a viagem ao painel do Supabase -- e é lá que o
      // erro nasce, porque a tela do Data API mostra o "Project URL" e o
      // endereço REST (`.../rest/v1`) um do lado do outro.
      const correta = `${url.protocol}//${url.host}`;

      return {
        nome: "Variáveis de ambiente",
        situacao: "falha",
        detalhe:
          url.pathname === "/"
            ? "A URL termina com uma barra. Ela é invisível na tela e quebra as chamadas."
            : `A URL tem um caminho depois do domínio: "${url.pathname}".`,
        comoResolver:
          `O valor correto é exatamente ${correta} — sem caminho e sem barra no final. ` +
          "Se você copiou o endereço REST (terminado em /rest/v1), pegue o campo “Project URL” em Supabase > Project Settings > Data API. " +
          "Depois de corrigir, RECONSTRUA: este valor é embutido no build, e só reiniciar não muda nada.",
      };
    }

    if (url.protocol !== "https:") {
      return {
        nome: "Variáveis de ambiente",
        situacao: "alerta",
        detalhe: `A URL usa ${url.protocol} em vez de https.`,
        comoResolver: "Em produção a URL do Supabase precisa começar com https://.",
      };
    }
  } catch {
    return {
      nome: "Variáveis de ambiente",
      situacao: "falha",
      detalhe: "NEXT_PUBLIC_SUPABASE_URL não é uma URL válida.",
      comoResolver: "O formato correto é https://<referência-do-projeto>.supabase.co (sem barra no final).",
    };
  }

  return {
    nome: "Variáveis de ambiente",
    situacao: "ok",
    detalhe: "URL e chave anon preenchidas.",
  };
}

async function checarAlcance(): Promise<Checagem> {
  const base = SUPABASE_URL.replace(/\/+$/, "");

  try {
    const resposta = await fetch(`${base}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_ANON_KEY },
      cache: "no-store",
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });

    if (resposta.ok) {
      const config = (await resposta.json()) as {
        external?: Record<string, boolean>;
        disable_signup?: boolean;
      };

      if (config.external?.email === false) {
        return {
          nome: "Login por e-mail",
          situacao: "falha",
          detalhe: "O serviço respondeu, mas o provedor Email está DESLIGADO.",
          comoResolver:
            "Em Supabase > Authentication > Sign In / Providers, religue o provedor Email. O que fecha o cadastro público é “Enable Sign Ups”, e ele pode continuar desmarcado.",
        };
      }

      return {
        nome: "Login por e-mail",
        situacao: "ok",
        detalhe: config.disable_signup
          ? "Provedor Email ligado, e o cadastro público fechado — como deve ser."
          : "Provedor Email ligado. Atenção: o cadastro público está ABERTO.",
      };
    }

    if (resposta.status === 401) {
      return {
        nome: "Login por e-mail",
        situacao: "falha",
        detalhe: "O projeto respondeu, mas recusou a chave (401).",
        comoResolver:
          "A NEXT_PUBLIC_SUPABASE_ANON_KEY não confere com o projeto da URL. Copie as duas do mesmo projeto.",
      };
    }

    return {
      nome: "Login por e-mail",
      situacao: "falha",
      detalhe: `O serviço de autenticação respondeu HTTP ${resposta.status} em ${base}/auth/v1/settings.`,
      comoResolver:
        "Se a checagem da tabela profiles passou, o projeto está no ar e a chave vale — então o problema é o endereço. Confira se NEXT_PUBLIC_SUPABASE_URL é exatamente https://<referência>.supabase.co, sem barra no final e sem nada depois do .co.",
    };
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : String(erro);
    return {
      nome: "Login por e-mail",
      situacao: "falha",
      detalhe: `Não foi possível alcançar o servidor (${motivo}).`,
      comoResolver:
        "Verifique a URL e se a máquina tem saída para a internet. Num servidor, confira o firewall para saídas HTTPS.",
    };
  }
}

/** A migration 0002 ja foi aplicada neste projeto? */
async function checarSchema(): Promise<Checagem> {
  try {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.from("profiles").select("id", { count: "exact", head: true });

    if (!error) {
      return {
        nome: "Tabela profiles",
        situacao: "ok",
        detalhe: "Tabela encontrada e respondendo com RLS ativo.",
      };
    }

    // 42P01 = undefined_table no Postgres
    if (error.code === "42P01" || error.message.includes("does not exist")) {
      return {
        nome: "Tabela profiles",
        situacao: "alerta",
        detalhe: "A tabela public.profiles ainda não existe.",
        comoResolver:
          "Abra Supabase > SQL Editor, cole o conteúdo de supabase/migrations/0002_estrutura_base.sql e clique em Run.",
      };
    }

    return {
      nome: "Tabela profiles",
      situacao: "alerta",
      detalhe: `${error.message} (codigo ${error.code ?? "?"}).`,
    };
  } catch (erro) {
    return {
      nome: "Tabela profiles",
      situacao: "alerta",
      detalhe: erro instanceof Error ? erro.message : String(erro),
    };
  }
}

function checarChaveDeServico(): Checagem {
  if (servicoConfigurado()) {
    return {
      nome: "Chave de serviço",
      situacao: "ok",
      detalhe: "Configurada e disponível apenas no servidor.",
    };
  }
  return {
    nome: "Chave de serviço",
    situacao: "alerta",
    detalhe:
      "SUPABASE_SERVICE_ROLE_KEY não configurada. Sem ela não é possível adicionar " +
      "colaboradores nem convidar usuários para o portal do cliente — e o LIMITE DE " +
      "TENTATIVAS fica desligado: login e recuperação de senha passam a aceitar " +
      "repetição sem contar.",
    comoResolver:
      "Pegue a chave em Supabase > Project Settings > API Keys > service_role, coloque no " +
      ".env.local como SUPABASE_SERVICE_ROLE_KEY (sem o prefixo NEXT_PUBLIC_) e reinicie o servidor.",
  };
}

function checarEmail(): Checagem {
  if (!emailConfigurado()) {
    return {
      nome: "E-mail (Resend)",
      situacao: "alerta",
      detalhe:
        "RESEND_API_KEY não configurada. Nenhum e-mail sai do Full Hub: o cliente não " +
        "é avisado quando a agência envia material, e a agência não é avisada quando " +
        "ele decide. O sino continua funcionando — ele é do banco.",
      comoResolver:
        "Crie uma chave em resend.com > API Keys, coloque no .env.local como RESEND_API_KEY " +
        "e reinicie o servidor.",
    };
  }

  if (!envioAoVivo()) {
    return {
      nome: "E-mail (Resend)",
      situacao: "alerta",
      detalhe:
        `Configurado, mas TODO envio está sendo desviado para ${enderecoDeDesvio()} — ` +
        "nenhum cliente recebe nada. É o padrão, e é de propósito: só vai para endereço " +
        "de verdade quem ligar EMAIL_AO_VIVO.",
      comoResolver:
        "No ambiente que publica, e só nele, defina EMAIL_AO_VIVO=\"true\". " +
        "Em desenvolvimento, deixe como está e ponha o seu endereço em EMAIL_DESVIO " +
        "para ver as mensagens.",
    };
  }

  return {
    nome: "E-mail (Resend)",
    situacao: "ok",
    detalhe: "Configurado e enviando para os destinatários de verdade.",
  };
}

function checarDrive(): Checagem {
  if (driveConfigurado()) {
    return {
      nome: "Google Drive",
      situacao: "ok",
      detalhe: "Conta de serviço configurada. A pasta de entrega nasce no Drive da agência.",
    };
  }

  return {
    nome: "Google Drive",
    situacao: "alerta",
    detalhe:
      `Faltando: ${faltandoNoDrive().join(", ")}. Sem isso o botão "Criar no Drive" não ` +
      "aparece, e a pasta de entrega continua sendo um endereço colado à mão — que é " +
      "como sempre foi. Nada mais depende disto.",
    comoResolver:
      "Crie uma conta de serviço no Google Cloud, habilite a Drive API, dê acesso a ela ao " +
      "Drive Compartilhado da agência e preencha GOOGLE_SERVICE_ACCOUNT_EMAIL, " +
      "GOOGLE_PRIVATE_KEY e GOOGLE_DRIVE_ID no .env.local.",
  };
}

function consolidar(checagens: Checagem[]): Situacao {
  if (checagens.some((c) => c.situacao === "falha")) return "falha";
  if (checagens.some((c) => c.situacao === "alerta")) return "alerta";
  return "ok";
}

export async function diagnosticarSupabase(
  { completo = false }: { completo?: boolean } = {},
): Promise<Diagnostico> {
  const variaveis = checarVariaveis();

  // Sem credenciais validas as outras checagens nao teriam o que testar.
  if (variaveis.situacao === "falha") {
    return {
      situacaoGeral: "falha",
      host: null,
      verificadoEm: new Date().toISOString(),
      checagens: [variaveis],
    };
  }

  const [alcance, schema] = await Promise.all([checarAlcance(), checarSchema()]);

  // AS DUAS DA PORTA, sempre. Elas respondem "é o sistema ou sou eu", que é a
  // pergunta de quem chegou aqui sem conseguir entrar -- e nenhuma das duas
  // diz nada sobre a infraestrutura que não esteja no bundle do navegador.
  const daPorta = [variaveis, alcance];

  if (!completo) {
    return {
      situacaoGeral: consolidar(daPorta),
      // O HOST FICA DE FORA da versão rasa. Ele já viaja no bundle para quem
      // abre a aplicação de verdade — mas repeti-lo aqui é entregá-lo a quem
      // só digitou /status, sem nem carregar o app.
      host: null,
      verificadoEm: new Date().toISOString(),
      checagens: daPorta,
    };
  }

  const checagens = [variaveis, alcance, schema, checarChaveDeServico(), checarEmail(), checarDrive()];

  return {
    situacaoGeral: consolidar(checagens),
    host: new URL(SUPABASE_URL).host,
    verificadoEm: new Date().toISOString(),
    checagens,
  };
}
