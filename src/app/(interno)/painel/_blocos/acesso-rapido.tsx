import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { canAccess, findMenuItem, type MenuItem } from "@/lib/auth/permissions";
import type { UserRole } from "@/lib/supabase/database.types";

const PADRAO = ["/painel/minhas-tasks", "/painel/notas-fiscais", "/painel/perfil"];

const FRASES: Record<string, string> = {
  "/painel/minhas-tasks": "Tarefas em andamento",
  "/painel/notas-fiscais": "Envio e pagamento",
  "/painel/perfil": "Foto e dados pessoais",
  "/painel/gestao-tasks": "Demandas da agência",
  "/painel/social-media": "O mês de cada conta",
  "/painel/aprovacoes": "Campanhas em produção",
  "/painel/solicitacoes": "Pedidos dos clientes",
  "/painel/full-days": "Day off e ausências",
  "/painel/calendario": "A agenda da casa",
  "/painel/pessoas": "Equipe e clientes",
  "/painel/portais": "O que cada cliente vê",
  "/painel/academy": "Playbooks e cursos",
  "/painel/recomendacoes": "O que vale o tempo",
  "/painel/comodatos": "Equipamento com quem",
  "/painel/financeiro": "Notas e gastos da casa",
  "/painel/metricas": "Os números da agência",
  "/painel/resumo-agencia": "A semana da agência",
  "/painel/auditoria": "Quem mexeu em quê",
};

export function AcessoRapido({
  role,
  ehAtendimento,
  maisUsadas = [],
}: {
  role: UserRole;
  ehAtendimento: boolean;
  maisUsadas?: string[];
}) {
  // A ORDEM APRENDIDA PRIMEIRO, O PADRÃO ATRÁS — e sem repetir: quem já usa
  // Minhas Tasks todo dia a tem na frequência, e sem o `Set` ela apareceria
  // duas vezes no mesmo cartão.
  const vistos = new Set<string>();
  const escolhidos: MenuItem[] = [];

  for (const href of [...maisUsadas, ...PADRAO]) {
    if (escolhidos.length === 3) break;
    if (vistos.has(href)) continue;
    vistos.add(href);

    const item = findMenuItem(href);
    // TRÊS PERGUNTAS, E AS TRÊS SÃO DO `MENU`: a rota existe, este perfil a
    // alcança, e — quando ela é do Atendimento — esta pessoa é. A terceira é
    // a que `canAccess` não responde: `exigeAtendimento` não é perfil.
    if (!item) continue;
    if (!canAccess(role, item.href)) continue;
    if (item.exigeAtendimento && !ehAtendimento) continue;
    if (item.exigeFinanceiro) continue;

    escolhidos.push(item);
  }

  return (
    <section className="bg-surface-card rounded-card space-y-2.5 border p-4">
      <h2 className="text-text-secondary text-xs font-bold tracking-wider uppercase">
        Acesso rápido
      </h2>

      <ul className="flex flex-col gap-1">
        {escolhidos.map((item) => {
          // O ÍCONE É O DO `MENU`, e é o que faz o atalho e o item da barra
          // lateral serem a mesma coisa para quem olha — sem um segundo mapa
          // de ícone, que é a história de `ICONE_DA_AREA` em miniatura: ele
          // tinha três cópias, e duas já tinham divergido.
          const Icone = item.icon;
          const frase = FRASES[item.href];

          return (
            <li key={item.href}>
              {/* O CARTÃO INTEIRO É CLICÁVEL, não só a seta: alvo pequeno em
                  tela de celular é erro de clique, e a seta aqui é indicação
                  de direção, não botão. */}
              <Link
                href={item.href}
                className="hover:bg-accent/50 focus-visible:ring-ring/50 group -mx-1.5 flex h-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <span
                  aria-hidden
                  className="bg-accent text-accent-foreground flex size-8 shrink-0 items-center justify-center rounded-lg"
                >
                  <Icone className="size-4" />
                </span>

                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="text-text-primary truncate text-sm font-semibold">
                    {item.label}
                  </span>
                  {/* A FRASE SOME QUANDO NÃO HÁ, em vez de virar um travessão:
                      o rótulo sozinho é exatamente o que a barra lateral
                      mostra, e um "—" embaixo dele afirmaria que falta algo. */}
                  {frase ? (
                    <span className="text-text-muted truncate text-xs">{frase}</span>
                  ) : null}
                </span>

                <ArrowRight
                  aria-hidden
                  className="text-text-muted group-hover:text-accent-strong ml-auto size-4 shrink-0 transition-colors"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
