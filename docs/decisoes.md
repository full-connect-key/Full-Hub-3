# Full Hub / Full Flow

Plataforma interna da agência **Full Connect Key**.

## O produto

Uma única aplicação, um único banco de dados, duas áreas:

| Área | Quem usa | Rota |
| --- | --- | --- |
| **Painel Interno** | equipe da agência | `/painel` |
| **Portal do Cliente** | clientes da agência | `/portal` |

As duas leem e escrevem nas mesmas tabelas. O que separa uma da outra não é o
banco: é o perfil de acesso da pessoa, aplicado pelo Row Level Security do
Postgres e reforçado no servidor a cada página.

**O Full Hub é o sistema único da agência.** Não existe integração com Trello,
ClickUp ou qualquer ferramenta externa de gestão. Nunca cite essas ferramentas
na interface, em texto de ajuda ou em nome de campo.

## Stack

| Camada | Escolha |
| --- | --- |
| Framework | Next.js 16 (App Router) + TypeScript |
| Estilo | Tailwind CSS v4 + shadcn/ui (tema neutro, claro e escuro) |
| Backend | Supabase: Auth, Postgres com RLS, Storage, Realtime |
| Formulários | react-hook-form + zod |
| Datas | date-fns com locale pt-BR |
| Ícones | lucide-react |

> **Sobre a versão do Next:** o sprint pedia Next.js 15; o projeto está no 16,
> que é a versão estável atual. A diferença que aparece no código: o arquivo
> `middleware.ts` passou a se chamar `proxy.ts`, com a mesma função. É por isso
> que a renovação de sessão vive em `src/proxy.ts` e não em `middleware.ts`.

## Os quatro perfis de acesso

O tipo `user_role` no banco, e `src/lib/auth/roles.ts` no código.

| Perfil | Área | O que alcança |
| --- | --- | --- |
| `cliente` | Portal | Apenas as empresas às quais está vinculado em `client_users`. Não enxerga nada da equipe. |
| `colaborador` | Painel | Acesso operacional: lê clientes e a equipe, edita o próprio perfil. |
| `desenvolvedor` | Painel | Tudo do colaborador mais gestão: cadastra clientes, vínculos e dados de equipe. |
| `socio` | Painel | Acesso total. **É o único que altera o perfil de acesso de outra pessoa.** |

Funções SQL que traduzem isso, reutilizadas por todo o RLS:

| Função | Verdadeira para |
| --- | --- |
| `auth_role()` | devolve o perfil de quem está logado (null se inativo) |
| `is_staff()` | colaborador, desenvolvedor, socio |
| `is_gestor()` | desenvolvedor, socio |
| `is_socio()` | socio |
| `my_client_ids()` | ids das empresas do cliente logado |
| `is_atendimento()` | quem está no Atendimento, mais a gestão — **é quem cria task** |

### Regra da função Atendimento

`team_members.funcao` é o enum `team_funcao`: Atendimento, Social Media,
Redator, Design, Audiovisual, Trafego, Desenvolvimento, Gestao, Outro.

**Quem tem `funcao = 'Atendimento'` pode criar tasks mesmo sendo
`colaborador`.** Perfil de acesso e função na agência são coisas diferentes:
o perfil diz o que a pessoa alcança na plataforma, a função diz o que ela faz
no dia a dia.

A regra mora na função SQL `is_atendimento()` — verdadeira para quem está no
Atendimento **ou** para gestão. Nenhum módulo deve repetir essa consulta: a
tela pergunta ao banco com `souDoAtendimento()`, que chama a mesma função por
RPC. Assim o botão "Nova task" e a policy `tasks_insert` nunca divergem.

Quem não é do Atendimento **recebe** demanda, não abre: cria subtarefa dentro
de uma task que é dele, comenta e atualiza o próprio andamento.

## A Task e a subtarefa

**A Task é o agrupador da demanda. A SUBTAREFA é a unidade de trabalho.** Quem
tem responsável, prazo, tempo e regra de aprovação é ela — a Task tem período
(início → fim), prioridade e um status que ninguém digita.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### O status da Task é calculado até alguém pegar o volante

`recalcular_status_task()` roda por trigger a cada escrita em `subtasks` e em
`approval_rounds`, olhando **só as folhas**. A precedência, na ordem:

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### A aprovação

Quem executa produz e envia. Quem valida internamente é a gestão. Quem envia ao
cliente é a gestão. Quem aprova ou pede ajustes lá fora é o cliente.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### O Calendário Full

`/painel/calendario` — migration 0055. Até ele o produto tinha DOIS
calendários parciais: o de Gestão de Tasks (prazo de demanda e de etapa, post
e campanha) e o do Day Off (quem está fora). Nenhum dos dois respondia a
pergunta que a agência faz toda segunda: **"o que acontece nesta semana?"**

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### A carga: como o produto mede o dia de alguém

Migration 0081, e as quatro regras são decisão do usuário, palavra por palavra:
*"cada task deve contabilizar o tempo que foi preenchido (…). Se o tempo
estiver em branco, deve contar 3 horas automaticamente, sem mostrar para a
pessoa. O expediente tem 9 horas. (…) Se eu preencho o dia com 3 tasks em
branco, e a pessoa finaliza uma delas antes do tempo, deve já liberar para ser
colocadas mais tasks sem o aviso. De qualquer maneira, deve aparecer apenas um
aviso de sobrecarga, o atendimento, os sócios e desenvolvedores devem poder
registrar mesmo assim."*

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Dependências

Uma subtarefa pode depender de outras da mesma Task. Enquanto a dependência não
estiver `concluida`, ela não sai de `nao_iniciada` — o trigger recusa, e a tela
mostra o cadeado com o que está faltando. Ciclo (A → B → A) é recusado na
criação, com mensagem explicando por quê.

Bloqueio **não é status**: é derivado das dependências. Guardar como status
criaria dois lugares para a mesma verdade.

### Workflows

**Chama-se WORKFLOW, e só isso.** Um workflow — "Post de feed", "Campanha" —
CARREGA a cadeia fixa de etapas que toda demanda daquele tipo de trabalho
percorre. No banco são duas tabelas (`task_types` guarda o nome e o alcance,
`workflow_templates` + `workflow_steps` guardam as etapas) porque em tese dois
modelos poderiam compartilhar uma cadeia, mas isso é detalhe de armazenamento:
**a tela nunca mostra a divisão, e as duas são gravadas juntas pela mesma
ação.**

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Demandas recorrentes

`task_recurrences` guarda a regra, `recurrence_runs` guarda cada execução —
migration 0040. É o que faz o stories de toda segunda e o relatório de todo
dia 5 nascerem sozinhos, em vez de alguém abrir a mesma demanda doze vezes
por ano.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### A etapa tem período, e não só prazo

`subtasks.data_inicio` + `subtasks.prazo` (migration 0027). Duas etapas com o
mesmo prazo podem ser uma de três dias e uma de três horas — sem o início,
quem monta a agenda da semana tem metade da informação.

**O fim continua se chamando `prazo`**, e não virou `data_fim` por simetria
com `tasks`: ele é lido em consulta, trigger, tela e relatório, e renomear
coluna em uso é migration arriscada sem nada em troca. Período invertido é
recusado pelo check `subtasks_periodo`.

**Os dois são opcionais**, e é caso normal: quem abre a demanda costuma saber
a data de entrega e ainda não saber quando cada etapa começa. Exigir as duas
faria a pessoa inventar uma.

**Atraso continua sendo do `prazo`**, e o calendário continua mostrando só
ele. Começar tarde não é atrasar; entregar tarde é. E uma barra por data
dobraria os itens do mês — o início aparece no detalhe da etapa, que é onde
alguém pergunta "quando isso começa?".

### Tempo, sempre em minutos

`estimativa_minutos` e `tempo_real_minutos`, inteiros. A tela mostra "2h 30min"
e aceita `2h30`, `2,5h`, `150` e `90min` — a conversão é de
`lib/dominio/tempo.ts`. Hora decimal é uma conta que a pessoa faz de cabeça
antes de digitar, e arredondamento transformava "vinte minutos" em 0,33 e de
volta em 19,8.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Identidade visual

#### A marca é o arquivo da agência, não um desenho parecido

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### O Portal do Cliente

A segunda área. O cliente entra, vê o que a Full enviou, e decide.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Portal do Cliente

A gestão abre `/portal/{slug}` e vê a tela que aquele cliente vê. **Não é login
como cliente:** a sessão continua sendo a da pessoa da agência, com o
`auth.uid()` dela, nenhum token é trocado. A gestão já podia ler esses dados
pelo painel — o que a rota acrescenta é o arranjo, ver a informação na tela em
que o cliente a vê.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Gestão de Tasks: as demandas, os workflows, as recorrentes e a fila

`/painel/gestao-tasks`, com a aba na URL. **Eram TRÊS itens de menu e viraram
um**, por decisão do usuário: Gestão de Tasks, Workflows e Aprovações Internas.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Gestão de Pessoas: Equipe e Clientes numa aba só

`/painel/pessoas`, com a aba na URL. Eram dois itens de menu e viraram um, por
decisão do usuário, escolhida entre três propostas de layout. As duas listas
são as mesmas de antes.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Dois módulos que saíram: Resumo Semanal e Financeiro Pessoal

Apagados na migration 0034, por decisão do usuário: tela, rota, dados e
tabelas. **O módulo pessoal que FICA é o de Notas Fiscais** — a nota que o
colaborador manda para a agência pagar. O Financeiro da casa
(`contracts`, `finance_categories`, `finance_entries`) também fica: é outro
módulo, na Gestão, e só o sócio alcança.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### O terceiro módulo que saiu: Meu Desenvolvimento

Apagado na migration 0043, por decisão do usuário: tela, rota, a aba Skills em
Equipe, a vitrine da Academy e duas tabelas — `user_skills`, a autoavaliação de
cada pessoa, e `skill_avaliacoes`, a observação que a gestão escrevia sobre
alguém.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### A nota fiscal da pessoa

`team_invoices` — migration 0065. A equipe é toda PJ, então todo mês cada
pessoa emite a nota dela e manda para a agência pagar. **Não confundir com o
Financeiro da casa**: aquele é da agência, na Gestão; este é de cada um, na
Principal. No menu antigo os dois viviam juntos em "Financeiro e NFs", e o
resultado era o colaborador achando que não tinha onde mandar a nota.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Comodatos: qual equipamento está com quem

`assets`, `asset_loans`, `asset_photos`, `asset_events` e `asset_term_template`
— migration 0069. A equipe é toda PJ e o equipamento é da agência: o notebook
que a Carla usa, a câmera que saiu para uma gravação, a lente que ficou com
quem não trabalha mais aqui.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Feedback de desenvolvimento: um retrato do próprio trabalho

> **A ENTRADA SAIU DA BARRA, e a rota ficou** — decisão do usuário: *"excluir
> a aba de 'feedback' dentro de gestão, não vamos usar"*. Quem a tira é
> `hiddenFromMenu` em `lib/auth/permissions.ts`, nunca a linha apagada: é a
> decisão das duas entradas que saíram antes desta. Sem a entrada,
> `findMenuItem` não acharia a rota, `exigirAcessoARota` devolveria 403 a quem
> chegasse por um link, a trilha e o `<title>` sairiam em branco, e as duas
> rotas filhas — `/sobre`, que é de toda a equipe, e `/configuracoes`, que é do
> sócio — casariam no item errado. **Nenhuma policy mudou, e nenhum perfil
> perdeu nada.**
>
> **O módulo continua inteiro**, e o que ele tem no Início some sozinho: os
> dois blocos de lá são blocos de exceção, então sem ninguém gerando relatório
> não há o que mostrar, e sem ninguém abrindo a tela não nascem alertas de
> carga para o Pulso. **Apagá-lo é outra decisão**, e ela passa por um script

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### O Financeiro da agência é só do sócio, e tem DUAS ABAS

`finance_categories` e `finance_entries` fecham em `is_socio()` nos quatro
comandos. **Não existe "só leitura para o gestor", e a omissão é deliberada:**
o desenvolvedor é gestão para todo o resto do sistema — cadastra cliente,
aprova entrega, distribui trabalho — e aqui não. A fila de notas recebidas é a
folha de pagamento da agência vista de outro ângulo — quem a abre lê quanto
cada colega ganha —, e os gastos da casa são a informação mais sensível que
sobrou.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Day Off: recesso, indisponibilidade e ausência

**O módulo se chamava FULL DAYS**, e o nome trocou por decisão do usuário:
*"mudar o nome das páginas: Full Days > Day Off, Full Academy > Acervo"*.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Acervo: organizar conteúdo, não avaliar gente

**Ele se chamava FULL ACADEMY, e a LISTA dentro dele se chamava "Acervo"** —
as duas trocaram na mesma decisão do usuário. O módulo é o **Acervo**, e a
primeira das duas seções dele passou a ser a **Biblioteca**; a segunda
continua sendo o Acompanhamento. A rota segue `/painel/academy` e a chave da
seção segue `?aba=acervo`, pela razão escrita em "Day Off", acima: o link
salvo abre, e ninguém que usa o sistema vê a chave.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Recomendações: o módulo mais leve, e o desenho respeita isso

`recommendations`, `recommendation_likes` e `recommendation_comments`. Alguém
posta o que valeu o tempo dela — um filme, um curso, uma ferramenta —, os
outros curtem e comentam.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### A tela inicial, as Métricas e o Resumo da Agência

O Sprint 15 é o que faz o Full Hub responder sobre si mesmo. A camada de
indicadores já existia — migrations 0035 e 0049 — e nenhuma tela a lia.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### O upload: o que entra, quanto pesa, e como ele avisa

`components/shared/enviar-arquivos.tsx`, `lib/dominio/arquivos.ts` e a
migration 0120. Decisão do usuário, item 30: *"aceitar PDF / PSD, AI / JPG,
JPEG, PNG / MP4, MOV, WEBM nas áreas de Social, Campanhas, Tasks e Biblioteca
(…) múltiplos arquivos por entrega, barra de progresso e erros claros, prévia
de imagens, PDFs e vídeos, download dos originais, limites de tamanho
compatíveis com vídeo além de uploads resumíveis, armazenamento seguro com
controle de acesso por cliente"*.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### O sino

`notifications` **não tem policy de INSERT.** A única porta é a função
`notificar()` no Postgres: se qualquer usuário pudesse inserir, daria para
forjar um aviso no nome de outra pessoa, e um sino em que não se confia é pior
que nenhum sino. Um trigger também impede reescrever o título do próprio aviso
— policy não limita coluna.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### O e-mail que sai do Full Hub

`lib/email/`, e ele é o **segundo** caminho de aviso do produto — o primeiro é
o sino. Os dois respondem à mesma pergunta e falham de jeitos opostos, e é
essa diferença que decide o que vai em cada um.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### A pasta de entrega nasce no Drive

`lib/drive/`, e **não traz migration nenhuma** — que é a primeira coisa a
dizer sobre esta parte.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### A trilha de auditoria

`/painel/auditoria`, só do sócio. `audit_log` mais o trigger
`registrar_auditoria()` (migration 0058), com os rótulos em
`lib/dominio/auditoria.ts`.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### A tela se atualiza quando outra pessoa mexe

`components/shared/atualizacao-ao-vivo.tsx` no layout do Painel,
`lib/acoes/ao-vivo.ts` no servidor, e a policy da migration 0057 decidindo
quem ouve. O nome do canal mora em `lib/dominio/ao-vivo.ts`, que é módulo sem
diretiva nenhuma — os dois lados precisam dele, e é o caso que a convenção
cobre.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### A acessibilidade, e o que só a rodada COMPLETA do protótipo mostra

O `npm run prototipo` roda o **axe-core** em cada tela viva, depois do clique —
e só `serious` e `critical` entram na lista, porque com os avisos leves junto
ninguém lê nenhum. A rodada filtrada (`PROTOTIPO_SO=…`) varre as telas que se
pediu; a **completa** varre as cento e cinquenta, e é ela que mostra o tamanho
de verdade: sete famílias de achado, uma delas em 98 nós.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### A parte G saiu do Sprint 16, e a B e a C voltaram

**Só a G saiu**, e a razão é a única que a decisão do usuário deu: *"não temos
mais o VPS"*. Ela é a que realmente perdeu a máquina — não existe mais onde
pendurar um cron.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### A busca da topbar deixou de ser uma casca

`busca_global()` na migration 0073, `lib/dominio/busca.ts` com o vocabulário,
`lib/dados/busca.ts` com a leitura e `components/painel/busca-global.tsx` com a
paleta.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### O tour de primeiro acesso

Migration 0101. Quem entra pela primeira vez é conduzido por um tour
interativo: o sistema destaca o elemento, explica o que ele é, e em alguns
passos espera a pessoa clicar de verdade antes de seguir.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### Timeout de sessão

Só o perfil `cliente` cai por inatividade: aviso aos 28 minutos, saída aos 30.
Ele acessa de fora da agência, às vezes de um computador compartilhado. Os
perfis internos ficam o dia todo no sistema e não têm esse timeout.

## Convenções

**Banco**

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

### O `/status` é público, e conta duas coisas diferentes

Ele **precisa** ser público: `src/proxy.ts` manda todo mundo para lá quando não
há credenciais do Supabase, e travá-lo atrás de um login trava o diagnóstico no
único momento em que ele importa — nesse estado ninguém consegue entrar para
ver por quê.

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

## Estrutura

```
src/
  proxy.ts                    Renova a sessão e barra quem não está logado
  app/
    (auth)/                   login, esqueci-senha, redefinir-senha
    (interno)/painel/         Painel Interno — exige equipe
    (cliente)/portal/         Portal do Cliente — exige cliente
    auth/callback/            Chegada dos links enviados por e-mail
    forbidden.tsx             Tela do HTTP 403
    status/                   Diagnóstico da conexão com o Supabase (público em duas profundidades)
    api/status/supabase/      O mesmo diagnóstico em JSON, com a mesma regra
  components/ui/              shadcn/ui
  components/shared/          Componentes do produto
  hooks/
  lib/auth/                   roles, DAL, actions, esquemas zod
  lib/tasks/                  máquina de estados da subtarefa e da Task
  lib/tour/                   o tour de primeiro acesso: âncoras, passos, micro-tours, convite
  lib/acoes/                  contrato das Server Actions, guardas e contas
  lib/reports/                o resumo da semana da agência, montado para a tela e para o envio que ainda não existe
  lib/email/                  o e-mail que sai: a trava de sandbox, os destinatários, as mensagens
  lib/drive/                  a pasta de entrega no Google Drive: conta de serviço, achar ou criar
  lib/supabase/               clients, proxy, tipos, diagnóstico
supabase/migrations/          SQL versionado
supabase/testes/              bateria de RLS e de fluxo, rodando como gente
supabase/seed.sql             10 usuários de teste (uma pessoa desligada, com
                              equipamento em aberto), 3 empresas (uma desativada)
scripts/                      Verificação de conexão e geradores de protótipo
```

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Sobe em desenvolvimento |
| `npm run build` | Build de produção |
| `npm run lint` / `npm run typecheck` | Padrões e tipos. O `typecheck` roda `next typegen` **antes** do `tsc`: `PageProps` e `LayoutProps` são tipos que o Next GERA em `.next/types`, e sem eles o `tsc` acusa *"Cannot find name 'PageProps'"* em toda página. Na máquina de quem já construiu uma vez ele passa — o `.next` está lá —, e no CI, que começa do zero, falha |
| `npm run check:supabase` | Testa a conexão com o Supabase pelo terminal |
| `npm run check:cores` | Contraste dos pares texto/fundo, cor literal fora dos tokens, classe de cor inexistente e nome que saiu do produto |
| `npm run check:mensagens` | Confere que nenhuma action devolve a mensagem crua do zod, e que o nome da action no log bate com o `executarAcao` em volta |
| `npm run check:migrations` | Confere que nenhuma migration cita `$$` dentro de comentário, que todo marcador de dollar quoting abre e fecha, **e que a lista do `onde-esta-o-banco.sql` não ficou para trás da pasta** — migration sem linha lá é banco desatualizado lendo como banco em dia |
| `npm run check:tipos` | Confere que o `database.types.ts` acompanha as migrations, nos **dois sentidos**: coluna que o banco tem e o `Row` não — o `select("*")` a traz e o TypeScript não a conhece, então o campo fica invisível no produto sem nada quebrar (foi o caso de `clients.logo_url`, doze sprints como campo de anotação) — e coluna no `Row` que o banco não tem, que é a pior das duas porque **compila e o editor a autocompleta**: a recusa chega na tela de quem usa o sistema. Ele lê as migrations como quem as aplicaria (`create table`, as cláusulas de `alter table`, `drop column`, `rename`, `drop table`, `drop type`) e não consulta banco nenhum. Tabela alcançada só por RPC precisa de **motivo escrito** na lista de isentas, como o `-- SEM LINHA: 0026` do `onde-esta-o-banco.sql`. **E ele confere a mesma corrente um andar abaixo, em PARÂMETRO DE FUNÇÃO**: argumento que o tipo declara e a função não tem, parâmetro que a função tem e o tipo não oferece, e — a ponta que faltava — chave que uma chamada `.rpc()` manda e o tipo não declara. Esta última **não é erro de tipo**, e é por isso que ela precisa de checagem própria |
| `npm run check:acoes` | Confere que toda Server Action exportada tem CHAMADOR. **A falha que ela pega é uma tela esperando um botão**, e ela atravessa tudo o mais: o `tsc` não reclama de um `export` sem consumidor, o `lint` reclama de variável e não de função exportada, o `build` compila, e `check:tipos` confere a chamada que existe DENTRO da action. Foi assim que as quatro ações de apagar o mês de social ficaram meses sem botão — com a regra no banco, vinte e sete cenários verdes e o cabeçalho da 0086 afirmando que a tela existia. **É a ponte construída e nunca atravessada vista do outro lado**, e a pior das doze: as outras eram colunas esperando uma tela, esta era uma tela esperando um clique. Ela mede o NOME em qualquer outro arquivo e não a forma da chamada — uma action chega à tela por três caminhos neste produto —, e cada isenção carrega o motivo escrito, como o `-- SEM LINHA:` do `onde-esta-o-banco.sql`. **A isenção que deixou de ser verdade também reprova**, senão ela viraria prosa mantida à mão afirmando que uma action resolvida continua sem tela |
| `npm run check:drive` | Prova que o nome digitado — a empresa, o título da demanda — não alcança a linguagem de consulta do Drive. Duas travas independentes, e a ordem do escape |
| `npm run check:preview` | Prova que o servidor recusa buscar rede interna — os doze endereços, do `169.254.169.254` da nuvem ao `gopher://` do Redis, **pelos dois caminhos que buscam**: a prévia do link, com o endereço que a pessoa colou, e a capa da recomendação, com o que o site apontou. Ele confere o MOTIVO e não só a recusa: "o site não respondeu" é recusa da rede, e numa máquina onde o endereço responde ela vira um preview |
| `npm run check:feedback` | Prova que a verificação do texto do feedback continua pegando o que não pode chegar a uma pessoa: comparação com terceiros, julgamento de caráter, elogio vazio, nota, número que não está nos dados. **Mede os dois sentidos** — o primeiro caso é um texto limpo, que tem de sair com zero achados, senão uma função que acusa SEMPRE passaria em todos os outros. É a família do `check:email` e do `check:preview`: uma trava que, quando some, faz o programa fazer MAIS coisas não derruba build, nem tipo, nem a bateria de SQL |
| `npm run check:fronteira` | **A fronteira nos DOIS sentidos.** Arquivo de servidor importando **valor** de arquivo `"use client"` — componente pode, função e constante não: é o erro que passa no build, no lint e no tipo, e só aparece quando alguém pede a página. E arquivo cliente importando **valor** de módulo `server-only`, que é o sentido contrário e tem o argumento invertido: **o build PEGA, e só o build** — e ele é o ÚLTIMO passo do `verificar.yml`, que ninguém roda na máquina. Foi assim que a pauta da equipe subiu quebrada e **sete deploys seguidos falharam na Hostinger**, com `needs: verificar` impedindo o webhook de sair: o site passou dois dias servindo uma versão velha. Aqui componente **também não passa** — o que decide é o módulo entrar no bundle, não o que se faz com o que veio dele —, e `import type` atravessa nos dois lados, porque tipo é apagado na compilação |
| `npm run check:prototipo` | Duas coisas, e as duas existem porque o protótipo não está no CI. **Que os stubs de `scripts/prototipo/` exportem tudo o que `src/` importa deles:** o `typecheck` não vê os stubs — ele checa contra os módulos de verdade, e a troca só acontece na cópia temporária, então um export que falta atravessa build, lint e tipo e só quebra depois de dois minutos compilando. **E que o TEXTO de cada seletor de clique ainda exista** em `src/` ou nos exemplos: a tela que muda de palavra deixa o seletor morto, e a imagem sai assim mesmo, com o nome de uma tela que ela não é. A busca cobre os exemplos de propósito — metade dos seletores aponta para dado semeado. **Ela ATRAVESSA LINHA desde a busca global, e não atravessava:** a expressão exigia o `nome:` e o `clicar:` na MESMA linha, então toda entrada escrita em mais de uma — que é como as longas são escritas — ficava fora da conferência. Ela dizia "31 textos, todos no produto" sem nunca ter olhado para treze deles; hoje são 44. Ela **não** prova que o seletor casa naquela rota, nem vê ambiguidade: isso é da rodada |
| `npm run prototipo` | Gera imagens das telas em `prototipos/`, grava o **HTML renderizado** de cada uma em `prototipos/html/` e, na rodada completa, roda o `check:sprint9` em cima dele. Roda o **axe-core** em cada tela viva depois do clique; o terminal mostra três exemplos por regra e a lista inteira, com o motivo de cada nó, vai para `prototipos/acessibilidade.json` — o corte serve para ser lido, o arquivo para ser consertado. **A rodada completa que termina em zero APAGA o arquivo**, e a filtrada não: deixado para trás, ele continuaria no disco com os achados da semana passada e cara de atual — a armadilha da tabela de migrations pendentes —, mas numa rodada de três telas "zero" quer dizer zero nelas, e apagar o relatório inteiro por causa de um recorte trocaria um arquivo velho por nenhum. Ele lista à parte a tela que respondeu 500, a que saiu **sem o clique** (o seletor não casou) e a que saiu **com um aviso de erro na cara** — esta última é a que o "sem o clique" nunca pega, porque o clique deu certo e foi a ação que falhou. **E a que respondeu 403**, que é a família do 500 com a cara boa: `forbidden()` renderiza com SUCESSO, então a imagem sai com o nome do módulo no `<title>` e a tela de acesso negado no corpo, e a rodada termina dizendo "Pronto" — quem abre a imagem precisa conhecer a peça nova para notar que ela não está ali. A checagem é de **mão dupla** e o NOME da tela é a declaração: quem quer o 403 escreve `403` no nome, e uma tela assim que para de levar 403 também reprova |
| `npm run check:sprint9` | O que a tela NÃO mostra: o vocabulário que o Acervo não tem, **o vocabulário de desenvolvimento que nenhuma tela pode ter** (número de sprint, "em construção", `TODO`) e o que cada perfil alcança. Lê o texto RENDERIZADO dos dumps do protótipo — comentário não conta —; **sem eles, FALHA** em vez de passar em branco. **E o que a BARRA LATERAL lista**, esse recortado do `<nav>` e não da página inteira: "Campanhas ativas" é um cartão do Pulso, e a página toda diria que a entrada continua no menu. **E o VOCABULÁRIO DO DAY OFF** (0107), em cinco telas e de mão dupla: "Day off" de pé e "Descanso" fora — é aqui e não na lista de nomes mortos do `check:cores`, porque "descanso" continua sendo o nome de seis identificadores lidos de dentro de `src/` |
| `scripts/agendar-rotinas.sql` | **Liga as rotinas diárias**, por `pg_cron`. Cola no SQL Editor uma vez, depois de habilitar a extensão em Database → Extensions. É **script e não migration** por duas razões: a extensão se habilita no painel, então um `create extension` falharia em qualquer ambiente sem ela; e agendamento não é schema, é escolha de operação. Traz também o `select` que confere e o `cron.job_run_details` que mostra cada execução — o único lugar onde se vê que a rotina rodou e não fez nada por não haver o que fazer, que é o caso normal e é indistinguível de não ter rodado. E o `unschedule` para desligar: aí `rotinas_agendadas()` volta a devolver false e as duas telas voltam a dizer que a geração é manual, sozinhas |
| `scripts/rodar-rotinas.sh` | As rotinas diárias: gerar as demandas recorrentes que venceram e apagar rascunho parado há mais de 7 dias. **É o mesmo arquivo que a Action chama de madrugada**, e não uma cópia — a decisão do `verificar.yml` ser chamado pelo deploy. Pede `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` no ambiente; a chave entra pela **entrada padrão** do curl e nunca pela linha de comando, porque `ps` de um processo lê argumento de outro e o log do Actions ecoa o comando que falhou |
| `supabase/testes/rodar.sh` | Roda a bateria inteira contra um Postgres 16 de verdade, do zero |
| `scripts/migrations-pendentes.sh 0019 0020` | Junta as migrations que faltam num arquivo só, para colar no SQL Editor do Supabase. **A colagem inteira NÃO roda duas vezes**, e o cabeçalho dela diz isso desde a 0088: cada migration é re-executável, mas quando uma delas APAGA uma tabela que uma anterior mexe, recolar o arquivo falha na anterior — `drop trigger if exists ... on X` ainda exige que X exista. Parando no meio, o caminho é o `onde-esta-o-banco.sql` e continuar da primeira que disser FALTA, nunca recolar do início |
| `scripts/exportar-antes-da-0043.sql` | Cola no SQL Editor e mostra a autoavaliação e as observações que a 0043 vai apagar. **Conveniência, não condição** — ao contrário do da 0034, estas tabelas a gestão já lia |
| `scripts/exportar-antes-da-0034.sql` | Cola no SQL Editor e mostra o que havia no Resumo Semanal e no Financeiro Pessoal, para entregar a quem escreveu antes de a 0034 apagar. Não muda nada |
| `scripts/zerar-tasks-social-campanhas.sql` | Cola no SQL Editor e **zera as demandas, o social e as campanhas** — decisão do usuário antes da apresentação, *"tudo que foi feito nela até agora era de teste"*. **O PASSO 1 não apaga nada**, e é ele que decide: a CONTAGEM é a única coisa entre o clique e o apagamento, porque nenhuma trava do produto recusa um `delete` vindo do SQL Editor. **A ordem não é estilo, e cada passo existe por um gatilho:** os posts primeiro, porque `tasks_apaga_o_social` (0086) recusa apagar um mês com peça já enviada enquanto a 0094 não for aplicada — com os posts fora, `posts_do_mes()` acha zero e o arquivo funciona com ela aplicada ou não; as campanhas antes das demandas, por `subtasks_espelha_ao_apagar` (0080); e **as regras recorrentes junto**, senão a demanda de teste volta sozinha na madrugada seguinte. Gente, empresas e a configuração que faz o produto abrir funcionando — workflows, fluxos de social, modelos de campanha, tipos de pedido, padrões de conta — ficam; os outros módulos também. **Rodado e medido**, não só escrito: contra um Postgres 16 com as migrations e o seed, com a trava da 0086 reposta por cima — a varredura final de `approval_rounds` apaga **zero**, porque os três gatilhos de limpeza já levaram as rodadas, e as 14 tabelas dependentes ficam em zero sem órfão |
| `scripts/zerar-full-days.sql` | Cola no SQL Editor e **zera o Day Off** — decisão do usuário: *"coloquei que iria tirar férias só para testar a funcionalidade, mas ficou marcando como se eu tivesse tirado férias"*. **A ordem É a armadilha, e ela é o próprio relato:** `team_presence.hr_request_id` é `on delete SET NULL` (0011), então apagar só os PEDIDOS deixa os dias pintados na matriz — eles perdem o vínculo e continuam lá, em roxo. O `set null` está certo onde ele existe (um pedido desfeito não leva junto, em silêncio, um dia corrigido à mão); ele é errado só aqui, onde se quer zerar os dois. A matriz sai primeiro, explícita, e `proteger_presenca_de_pedido` não morde porque é `before UPDATE`. **O saldo não tem coluna para zerar:** `saldo_de_ferias()` e `descanso_do_ciclo()` contam `hr_requests` no ciclo corrente (0039, 0085), então todo mundo volta aos 15 dias sozinho — é a regra de "atraso não é coluna" pagando dividendo. Feriados, contrato de cada pessoa (`data_admissao`, `dias_ferias_ano`, `max_parcelas_ferias`) e os eventos do Calendário Full ficam. **Rodado e medido:** o arquivo inteiro leva matriz e pedidos a zero com os 78 feriados de pé e o saldo voltando de 11 para 15; só o `delete from hr_requests` deixa os 5 dias pintados, 4 ainda em descanso |
| `scripts/conferir-a-regra-do-descanso.sql` | Cola no SQL Editor e responde **se a regra do descanso vale neste banco**: 15 dias a cada ciclo de 12 meses contado da entrada, conquistados no FIM do ciclo, que **restauram** em vez de acumular. **Não escreve nada** — nem numa transação que se desfaz. **E nenhuma das quatro checagens procura texto no corpo da função:** a primeira versão procurava, e deu NÃO VALE num banco com tudo aplicado — o comentário da 0085 *explica* a mudança citando a expressão antiga, e `pg_get_functiondef` devolve o corpo com os comentários dentro. É a armadilha que este projeto já pagou sete vezes, agora de dentro do banco. Duas perguntam se uma função EXISTE (`descanso_usado_no_ciclo` nasceu na 0085; a `saldo_de_ferias` de dois argumentos foi apagada pela 0039) e duas medem o que o banco RESPONDE (ciclos de um uuid que não é de ninguém; dias corridos contra dias úteis). **E o diagnóstico não depende do que ele diagnostica:** `descanso_usado_no_ciclo()` e `proximo_descanso_em()` vão inline, senão o arquivo estoura num banco antigo em vez de dizer qual migration falta. **Medido com três bancos:** parado em 0073 acusa 0074 e 0085, parado em 0084 acusa só a 0085, em dia dá VALE nas quatro — e zero erro nos três |
| `scripts/zerar-notas-fiscais.sql` | Cola no SQL Editor e **apaga as notas fiscais recebidas** — decisão do usuário antes da apresentação. **A armadilha é a do Day Off noutro lugar, e aqui ela custa dinheiro na tela do sócio:** `team_invoices.finance_entry_id` é `on delete set null`, e toda nota marcada como paga criou uma DESPESA em `finance_entries` (0065) — apagar só as notas deixa a despesa lá, sem nota do outro lado. O `set null` está certo onde existe (um lançamento é fato contábil e não some porque alguém mexeu na nota); é errado só aqui. A despesa sai primeiro, encontrada **pela ponte**, então lançamento escrito à mão no Financeiro não é tocado. Saem junto os pedidos de "notas do mês" e os avisos do sino do módulo. **Rodado e medido**, com as notas levadas a `paga` pela máquina de estados de verdade: apagando só as notas sobram 3 despesas somando R$ 13.450,00; com o arquivo inteiro, as 5 notas e as 3 despesas saem e as categorias ficam. *Os números são de antes da 0095, quando havia contrato e receita ao lado; o que ele apaga não mudou* |
| `scripts/zerar-despesas.sql` | Cola no SQL Editor e **zera os gastos da agência** — decisão do usuário junto com as duas abas do Financeiro: *"Zera as despesas também"*. **O PASSO 1 não apaga nada**, e é ele que decide: a CONTAGEM é a única coisa entre o clique e o apagamento, porque nenhuma trava recusa um `delete` vindo do SQL Editor. **A armadilha é a do `zerar-notas-fiscais.sql` virada do avesso:** `team_invoices.finance_entry_id` é `on delete set null`, então apagar os gastos NÃO apaga as notas — e está certo, a nota é o documento que a pessoa emitiu, não o lançamento que ela gerou. O que ela perde é o vínculo, e isso fica escrito porque é consequência que aparece um ano depois: a guarda de `nota_paga_vira_despesa()` é `finance_entry_id is not null`. Quem quer zerar as duas pontas usa o arquivo das notas, que apaga na ordem certa. **O plano de contas FICA** — categoria é configuração, e sem ela a aba abre com o seletor vazio —, e `audit_log` também: a trilha é justamente o registro de que houve lançamento e de que ele saiu. **Rodado contra um Postgres com as migrations e a bateria aplicadas**, numa transação só com a conferência antes do `commit` |
| `scripts/campanhas-sem-demanda.sql` | Cola no SQL Editor: as campanhas abertas ANTES da 0051 ficaram com `task_id` nulo e sem etapa nenhuma. O PASSO 1 lista e já escreve as linhas do PASSO 2 prontas; o PASSO 2 grava. **Não é migration porque teria que inventar a pasta de entrega** — e a 0015 diz que inventar endereço é pior que não ter |
| `scripts/onde-esta-o-banco.sql` | Cola no SQL Editor e diz em que migration este banco está: uma linha por migration, e a primeira que disser FALTA é por onde continuar. É o curto, e é o que se roda antes de aplicar. **Quem confere que a lista acompanha a pasta é o `check:migrations`**, no CI. **E é a única resposta para "o que falta aplicar" — esta tabela não responde mais.** Ela já listou dezesseis migrations como pendentes, uma linha cada, com o que traziam e o que quebrava sem elas, e ficou **errada no dia em que cinco foram aplicadas e ninguém editou a prosa** — que é justamente o dia em que alguém a consulta. Pendência escrita à mão num arquivo de decisões é a armadilha do comentário datado da 0028: ela responde com confiança sobre um estado que não é mais o dela. O script pergunta ao banco; o que cada migration traz continua no cabeçalho dela, onde não envelhece |
| `scripts/conferir-migrations.sql` | O longo: item por item, para quando alguma coisa já parece errada. **305 linhas não sobrevivem a uma colagem de navegador** — foi o que aconteceu, e é por isso que existe o curto acima. **Ele vai da 0019 à 0040 e o cabeçalho diz isso**: sem a frase, um banco parado na 0054 leria tudo "ok" |
| `scripts/deploy.sh` | **Fora de uso — a VPS não existe mais.** Publicava na VPS, rodando **nela**, chamado pelo GitHub Actions por SSH |
| `scripts/prototipo-clicavel/` | Gera a página única e clicável para validação (veja o README de lá) |

## Histórico de sprints

| Sprint | Entrega |
| --- | --- |
| O cabeçalho do módulo | **O `PageHeader` passou a ser do MÓDULO e não de uma aba** — decisão do usuário, lida como correção e como auditoria: *"o page header não é só da aba de demandar, preciso que confira todas as páginas"*. **Ele estava sendo escrito dentro de uma SEÇÃO**, e com a barra navegando entre abas isso diria o nome do módulo numa e em nenhuma das outras — a tela perdendo o próprio nome a cada clique de pílula. Quem o desenha é a `BarraDeContexto`, uma vez, acima do seletor e **fora da faixa grudada**: a barra de seções continua `sticky` porque rolando quarenta demandas saber em que seção se está continua valendo, e um título dentro dela grudaria junto. **CINCO MÓDULOS NÃO TINHAM CABEÇALHO NENHUM** — Gestão de Tasks, Financeiro, Day Off, Métricas e a abertura do mês de social: o Sprint 9 tirou o `PageHeader` deles quando a topbar ainda dizia o nome, e ninguém o devolveu no dia em que ela parou de dizer. **E três linhas deste arquivo afirmavam que o `<h1>` é `sr-only`**, o que deixou de ser verdade naquele mesmo dia — prosa mantida à mão lida como verdade por quem vier depois. ***A auditoria é de TELA e não de pasta, o que foi a lição dela:*** o portal tem 27 páginas e **dez componentes de tela** (as rotas de `(meu)` e de `[slug]` desenham o MESMO componente com outras props), e dois deles são adaptadores sobre um terceiro, de onde o `<h1>` vem — uma varredura por pasta **erra nos dois sentidos**, e marcou como sem cabeçalho a abertura do mês de social, cujo `PageHeader` mora uma pasta acima, e as duas telas-índice do portal, que têm o deles. **63 páginas conferidas — 36 no painel, 27 no portal —, cada uma com exatamente UM `<h1>`**, mais as três exceções declaradas (`academy/[slug]`, onde o título mora dentro do cartão; `gestao-tasks/[id]`, onde ele é o campo editável da demanda; e Minhas Tasks, dona de "Bom dia, Ana"). |
| A fronteira nos dois sentidos | **Sete deploys seguidos falharam na Hostinger, e a causa era UMA.** O usuário mandou a imagem do histórico do Git do hPanel: sete linhas com *"Falha na construção"*, de 24/11 a 26/11, todas na branch de trabalho — **o site passou dois dias servindo uma versão velha**, e a única pista morava num log de Action que ninguém abre. A causa: `pauta-da-equipe.tsx` é `"use client"` e importava o **valor** `MINIMO_DA_BUSCA` de `lib/dados/pauta-da-equipe.ts`, que é `server-only` — o que arrasta o módulo para o bundle e o webpack recusa. **E a correção foi uma REMOÇÃO e não um módulo novo:** aquela constante era uma segunda cópia do piso de duas letras, e o comentário dela dizia isso em quantas palavras (*"o mesmo da paleta de busca (0073)"*) — o número já morava em `lib/dominio/busca.ts`, que não tem diretiva nenhuma e já era lido por uma tela cliente E por um módulo `server-only`. **O QUE TORNA ISSO CARO É O ENCADEAMENTO:** `npm run build` é o ÚLTIMO passo do `verificar.yml`, e os dois jobs de publicação têm `needs: verificar` — então um build vermelho não atrasa o deploy, ele **impede o webhook de sair**; e o auto-deploy do próprio hPanel, que constrói no host, falha pelo mesmo motivo. Quem trabalha numa tela roda os `check:` e o `tsc`, que passam os três. **`check:fronteira` PASSOU A OLHAR OS DOIS SENTIDOS, e o argumento é invertido:** a metade antiga existe porque build, lint e tipo NÃO pegam — o erro nasce quando alguém pede a página; a nova existe porque **só o build pega**, e ele é o passo que ninguém roda na máquina. **E o critério deste lado é mais simples: componente também não passa** — o que decide é o módulo entrar no bundle, não o que se faz com o que veio dele —, enquanto `import type` atravessa nos dois. Uma Server Action não é `server-only`, e a tela a importa normalmente. **Medida com mutação**, que é a régua da casa: devolvendo o import, a varredura falha nomeando o arquivo, o símbolo e o módulo do outro lado. **E o build foi conferido de verdade**, com `rm -rf .next`: ele passa, e nenhum segundo erro estava escondido atrás do primeiro. ***E as quatro migrations do lote foram aplicadas*** — 0149, 0150, 0151 e 0152, conferidas numa consulta só —, com três avisos deste arquivo corrigidos de tempo verbal: eles diziam *"a migration não foi aplicada"* sobre migrations que estão no ar, e **um aviso datado é lido como verdade por quem vier depois**. ***E fica dito em vez de escondido:*** a **0150 não tem seção neste arquivo** — ela subiu num commit de dezenove arquivos que não tocou o CLAUDE.md, e o raciocínio dela mora só na mensagem daquele commit. |
| Os feriados se calculam | **O calendário passou a gerar os feriados nacionais sozinho, e a agência grava os dela** (migration 0151) — decisão do usuário, item 3: *"no calendário, quero que você puxe sozinho os feriados, e que permita que eu salve feriados pontuais, no caso de algum cliente tiver algum feriado especifico, ou emendas de feriado"*. **O PEDIDO ESTAVA ESCRITO AQUI HÁ DOIS SPRINTS:** *"um ano sem feriado na tabela não aparece vazio — aparece normal"* — a 0011 escreveu 2026 e 2027 à mão, a 0038 estendeu para 2025 e 2028–2030, **78 linhas digitadas uma por uma**, e a conclusão daquele sprint foi que *"a tabela de feriados foi atrás do calendário"*. Ela ia atrás de novo em 2031. **SÃO QUATRO METADES, e duas não precisavam de migration:** `holidays_write` é `is_gestor()` desde a 0011 e **tela nenhuma jamais a exerceu**; `events.tipo = 'feriado_cliente'` existe desde a 0055, e o que faltava era ele CHEGAR ao aviso do campo de data. **Os treze são calculados** — nove datas fixas mais quatro contadas da Páscoa por Meeus/Butcher, com Carnaval e Corpus entrando pela decisão escrita no `comment` da 0011 (*"na prática a agência não abre"*) e 20 de novembro na lista fixa pela Lei 14.759/2023 —, e **o algoritmo foi conferido contra o que a mão escreveu:** toda linha das 78 é reproduzida, data e nome, mismatches = 0. **A GARANTIA ACONTECE NA LEITURA e não numa rotina:** uma rotina teria de adivinhar quantos anos à frente gerar, e é adivinhar errado que deixou a tabela acabando em 2030. E ela semeia os DOIS anos de um período que atravessa a virada, com o cenário medindo a DATA e não a contagem — na janela de 28/12 a 03/01 o único feriado é o do ano de baixo. **`holiday_years` É O QUE FAZ APAGAR SER DESFAZER:** sem ela o feriado que a agência apagou volta na próxima leitura, sem erro em lugar nenhum — e **o PASSO 6 é a outra metade disso**, marcando como semeados os seis anos que as migrations escreveram, senão a migration não muda nada e faz estrago. Ela tem **SELECT e mais nada**, porque marcar um ano à mão não acrescenta nada: faz o produto **nunca** semear aquele ano. **O que a agência escreveu ganha** (`on conflict (data) do nothing`), e a versão errada óbvia — `do update` — deixa a CONTAGEM idêntica: só o nome e a origem separam as duas. **A janela torta RECUSA e não grampeia:** a primeira versão usava `greatest(p_de, 2020)` e **foi medida gerando 65 linhas de 2020 a 2024** — truncar é *aceitar e fazer outra coisa*, que a 0025 diz ser pior que recusar. Na tela é a **sexta seção do Day Off**, `is_gestor()`, com três seções na ordem da decisão, chave pela DATA e recusa de sobrescrever um nome nacional; **as emendas são DERIVADAS e nunca gravadas** (dois casos só: terça sugere a segunda, quinta sugere a sexta). **E o feriado do cliente NÃO entra em `holidays`**, porque aquela tabela é lida por `dias_uteis()` e responde *"a AGÊNCIA trabalha neste dia?"* — no feriado de um cliente a agência trabalha. O Calendário Full ganhou o nacional como **terceira origem**, dividindo o âmbar com o do cliente. **2555 cenários, seis mutações medidas** (6 / 3 / 2 / 7 / 4 / 2) — e a terceira deixa o cenário da contagem **passando**, que é exatamente o que o comentário dele afirma. ***Dito em vez de escondido:*** a migration está **aplicada** (com a 0149, a 0150 e a 0152, conferidas numa consulta só), e não há tela para o feriado de cliente — ele se lança no Calendário Full, pelo seletor que existe desde a 0055. |
| O briefing do cliente | **O pedido do portal passou a ter o MESMO editor de briefing do lado de dentro** (migration 0148), e com ele quatro decisões vizinhas — *"com tabelas, grifando"*, *"pode tirar o onde isso entra"*, *"videos tbm são peças para rede"*, *"referencias devem vir só depois do briefing"*. **Quase tudo já existia:** o `EditorRico` desde o Sprint 3, o par jsonb + texto desde `tasks.briefing_rico`, o roteiro desde a 0068 — o banco são DUAS colunas, `client_requests.briefing_rico` e `request_types.frente`. **`descricao` FICA e é a metade de texto do par**, porque renomear coluna com quatro leitores é migration arriscada sem nada em troca, e **quem decide se há briefing é o TEXTO**: um doc do TipTap vazio ainda é um parágrafo. **A FRENTE PASSOU A SER DO TIPO**, e isso é o item 12 inteiro — os três cartões de frente da 0137 saem da tela, o tipo diz a frente, e ela é NULA em dois dos quatro, que é o *"Não sei dizer"* daquele sprint em outra forma. É COLUNA e não um de-para na tela porque o catálogo é **conteúdo da agência e não schema** (0137): com o mapa no código, acrescentar um tipo exigiria deploy. **O roteiro perde a pergunta que o briefing já faz** — três dos quatro tinham um `texto_longo` obrigatório que é o briefing com outro nome —, e ***a resposta que fica órfã aparece com a chave crua e um aviso***, que é a decisão da 0068: **medido contra produção, UM pedido** ficou assim. **E o VÍDEO sai por `ativo = false`** — desativar e nunca apagar, a regra da etiqueta do Acervo —, com **ZERO pedidos apontando para ele**, medido; onde ele passa a ser pedido é a pergunta `formato` de "Peça para redes", que já estava lá. ***E o REALCE é atributo de `textStyle` e nunca uma marca própria, o que só a imagem pegou:*** o exemplo escrevia `{ type: "backgroundColor" }`, e **um documento inválido não estoura no TipTap — ele cai para um parágrafo vazio**, então a tela saía com o título do briefing e nada embaixo; nenhuma das dez verificações alcança isso, porque um jsonb é um jsonb para o `tsc`. ***E o `check:cores` pegou os meus próprios comentários pela nona vez.*** **2498 cenários, três mutações medidas** (2 / 3 / 2), e o marcador do `onde-esta-o-banco.sql` são DUAS linhas, com o bloco do vídeo **movido para o fim do arquivo de propósito** — a régua da 0138: passo de que nenhum outro depende precisa da linha dele. |
| A tabela ajustável | **A tabela do briefing deixou de ser só 3×3** — decisão do usuário: *"no texto do briefing ele permite apenas tabelas 3x3, pode mudar isso? quero que seja ajustavel"*. **Isto desfaz uma decisão minha, e fica registrado como reversão:** estava escrito aqui que *"o tamanho inicial não é um seletor de dimensão, e a ausência é decisão — as linhas se acrescentam dentro com o Tab"*. **O argumento errava sobre a DESCOBERTA e não sobre o caso comum:** os comandos que fazem a tabela crescer só existem DENTRO dela, num menu que precisa do cursor numa célula, e quem leu *"Inserir tabela 3×3"* concluiu, com razão, que o produto só faz 3×3 — **um caminho que existe e não se anuncia é indistinguível de um caminho que não existe**, que é a terceira vez que este arquivo paga essa frase. **É `Popover` e não `MenuDaBarra`, por mecânica e não por desenho:** um campo de texto dentro de um `DropdownMenu` do Radix **não recebe o que se digita** — o menu captura a tecla para a busca por letra dele. **São DOIS CAMPOS e não uma grade de passar o mouse:** a grade é o que o Word faz e tem um teto que o campo não tem, e ela é um `role="grid"` com navegação por seta escrita à mão onde dois campos são teclado nativo. **O valor mora no rascunho como TEXTO**, pela razão da quantidade de peças do workflow: um `<input type="number"` controlado por número não deixa o campo ficar vazio enquanto a pessoa apaga. **E o botão CONTA** — *"Inserir tabela 4 × 6"* —, inerte fora da faixa **com a razão escrita**, nunca clampando em silêncio: *aceitar e fazer outra coisa* é o que a 0025 diz ser pior que recusar com explicação. ***E a frase do pé só existe FORA da tabela***, o que a imagem mostrou: dentro dela os cinco comandos estão logo abaixo, e dizer que o menu *ganha* o que ele já tem é a tela descrevendo o que está a dois centímetros. ***E o axe pegou o popover sem nome*** (`aria-dialog-name`) — **e o do PRAZO da Gestão de Tasks não carregava `aria-label` nenhum**, achado que nunca tinha aparecido porque tela nenhuma do protótipo o abria: saiu no mesmo commit. |
| A pauta desde sempre | **A pauta da equipe passou a dizer que é inteira, e ganhou busca por título** (migration 0147) — decisão do usuário em duas frases: *"preciso que a pauta que apareça seja toda a pauta da pessoa, desde sempre. e poder pesquisar por titulo, para achar a task caso não lembre quem fez"*. **A PRIMEIRA METADE JÁ ERA VERDADE, e o que faltava era a tela DIZER:** `carregar()` não tem janela de data nem filtro de status, e o que a fazia parecer semanal é a VIZINHANÇA — ela mora embaixo de uma grade da semana corrente. A linha no cabeçalho é a entrega dessa metade, e ela é uma frase e não SQL. **A BUSCA É DA EQUIPE INTEIRA, e a frase dele é que decide isso:** *"caso não lembre quem fez"* — uma busca que exige escolher o nome primeiro não responde nada a quem não sabe o nome. **E ela NÃO é `security definer`**, que é a linha que mais importa: `subtasks_select` é `is_staff()` desde a 0007 e `profiles_select` passou a ser `is_staff() and role <> 'cliente'` na 0132, então a RLS **já permite** e uma função comum deixa a policy valer dentro dela — é a forma de `busca_global()`. **Medido com mutação: virando `definer`, a CLIENTE acha quatro linhas da pauta da agência.** **Então por que uma função de banco, se a RLS já permite?** Por uma coisa só: `sem_acento()` é `immutable` e não pode ficar do lado esquerdo de um filtro do PostgREST — buscar "midia" tem de achar "mídia". **A comparação é `strpos` e não `like`** (com `like '%termo%'` quem busca "100%" busca qualquer coisa), e ela devolve ONDE casou, que é a ordenação. **UMA LINHA POR (ETAPA, PESSOA), e quem agrupa é a TELA** — um `jsonb` de pessoas no `returns table` é um molde que **`check:tipos` não confere**. **E `total` conta ETAPAS e não linhas, contado ANTES do corte**, que também é por etapa: cortando LINHAS, a última sairia com uma das duas pessoas dela. **A agrupadora fica fora** por `subtask_eh_agrupadora()`, e o rascunho pela consulta e não pela RLS — o par escrito desde a 0028. **O campo só vai para a URL no Enter**, que é a decisão da busca da auditoria, e o piso é de duas letras: **medido, com piso de uma a busca por "v" devolve dez linhas**. **Treze cenários novos, todos por `conferir_como`**, porque a função é `invoker` e medir como dono do banco não mediria nada. |
| O day off desde a entrada | **Seis pedidos numa mensagem, e o maior deles reverte a 0074** (migrations 0145 e 0146). *"No day off tá escrito sobre ciclo, pode tirar isso?"* e *"a pessoa pode tirar os 15 dias a partir do momento que ela entra na agência"* **são a mesma entrega**: o estado que mais falava de ciclo na tela era o PRIMEIRO CICLO, e com os 15 valendo desde a entrada ele deixa de existir. **O `+ 1` que o próprio arquivo recomendava está errado**, e isso é o achado: estava escrito que *"para inverter era o `+ 1` de `ciclos_de_descanso()`"*, e **deixou de ser verdade na própria 0074** — com ele de volta, quem entrou há três meses ganha um `inicio_do_ciclo` no FUTURO e **o day off que ela já tirou para de contar**: saldo 15 com cinco comprometidos, plausível e errado. **Medido como gente de verdade contra produção:** as cinco pessoas com menos de um ano foram de **0 para 15 dias**, quem já tinha ciclo fechado não mudou, e em transação revertida alguém com 19 dias de casa **conseguiu pedir 10**. **A 0146 é a 0076 pela segunda vez:** a recorrência recusava salvar por causa da pasta de entrega, e **desde a 0113 aquele campo não existe naquela tela** — *uma recusa que a pessoa não tem como cumprir sem sair da tela é um portão fechado*. A arqueologia é o que fez a migration ser pequena: `tasks_exige_pasta_de_entrega` **não cobra mais no insert** desde a 0028, então a única exigência viva era a de publicar. A saída é um GUC de escopo local, ligado na linha anterior ao `insert` e desligado na seguinte, e **só o ramo da PASTA o lê**. **E a função foi remendada a partir do CATÁLOGO e nunca do arquivo** — o corpo deployado tem a 0123 dentro e CRLF —, **contando as três citações e estourando com a dica** em vez de recriar a função idêntica em silêncio. **E a bateria ficou vermelha nas duas**, que é a lição que sobra: os arquivos 05 e 18 afirmavam as regras que as duas migrations existem para desfazer, e **com `publicar-hostinger` tendo `needs: verificar` o site parou de receber qualquer coisa**. Catorze cenários virados do avesso, **2473 passando**, medidos com cinco mutações (6 / 3 / 7 / 9 / 2) — e ***dois cenários caíram em cascata***: um que passa a passar move o chão dos que vêm depois dele, e isso não aparece no diff. **Com elas vieram o aviso de FERIADO no campo de data** (a ponte construída e nunca atravessada pela vigésima terceira vez: `holidays` existe desde a 0011 e a tela que data o trabalho não perguntava) e a **célula da grade da equipe abrindo QUAL task** — a quarta `<span>` morto do produto, com `projetando: false` para o painel concordar com o número ao lado. |
| A pauta é de todos | **Toda a equipe passou a ver e a mexer na pauta de todos, e quem mexe ASSUME** (migration 0144). Duas decisões do usuário na mesma mensagem — item 22: *"todos os colaboradores devem poder visualizar as pautas de todos"*; item 23: *"ao realizar uma alteração em uma pauta que não é sua, a responsabilidade dela passa a ser de quem alterou"*. **AS DUAS SÃO A MESMA MUDANÇA:** abrir a pauta sem o item 23 daria a toda a equipe o poder de mexer na etapa de qualquer pessoa **em silêncio**, e a tela de quem a faz mudaria sem nada dizendo quem mudou — o item 23 é o preço do item 22, e ele foi pedido junto. **O ITEM 22 JÁ ERA DO BANCO**, e ir medir é o que separou o SQL da tela: `subtasks_select` é `is_staff()` desde a 0007, `profiles_select` passou a ser `is_staff() and role <> 'cliente'` na 0132, e `minhasTasks(userId, …)` é parametrizada por pessoa desde o Sprint 4 — a leitura nunca precisou de consulta nova, precisou de uma tela que a pedisse. O único SQL dele é o `revoke` de `carga_da_equipe()`, que é **inconsistência e não furo** (ela não é `security definer`), e a distinção é medida: a proteção dela era inteira a RLS de duas tabelas, e a 0132 acabara de alargar uma. **E ela é a DÉCIMA NONA PONTE** — existe desde a 0055, a Linha do Tempo era o único leitor, e este arquivo escreveu a instrução de onde ela voltaria: *"devolver a visão é devolver uma função em `lib/dados/`, que o git guarda"*. **O ITEM 23 É UM GATILHO COM CINCO GUARDAS**, e não uma action, pela razão da 0045: a etapa é escrita pelo modal, pela linha, pelo board, pelo arrasto e por um PATCH — o cliente que aprova uma peça não assume nada, a rotina sem sessão não apaga o dono, gestão e Atendimento alteram **sem** assumir (o pedido em quantas palavras), a pauta própria não vira evento, e a fase do mês de social não troca de dono. **A GUARDA 4 PERGUNTA À TABELA DA 0114 E NUNCA À COLUNA**, que é o cenário que separa o certo do plausível: lendo só `responsavel_id`, a SEGUNDA pessoa da etapa seria **promovida a primeira** ao mexer na própria etapa. **E O VÍNCULO DA 0114 NÃO ACOMPANHA SOZINHO, o que a bateria mostrou:** `subtasks_vincula_o_responsavel` é `after update **of** responsavel_id`, e o `of` olha a lista de colunas do COMANDO — não o que um gatilho BEFORE fez com elas; num `update ... set prazo = ...` a etapa ficaria sendo do Bruno pela coluna e da Marina pela tabela, e `fazASubtarefa()` diria que as duas a fazem. **MEDIDO COM NOVE MUTAÇÕES sobre 2467 cenários** (12 / 20 / 3 / 2 / 2 / 2 / 1 / 1 / 1 / 0), e **a medição é a parte que mais ensinou**: a primeira rodada deu QUATRO zeros e **dois eram falsos** — o laço lia `FALHOU | N` e caía em zero quando não achava a linha, que é também o que acontece quando a bateria ABORTA; os dois "zeros" eram 12 e 1. **E uma terceira mutação não mutava nada:** renomear um gatilho não o desliga. **O zero da GUARDA 5 era um CENÁRIO QUE FALTAVA**, e foi esta medição que o encontrou: a recusa do PASSO 5 pergunta `new.responsavel_id is distinct from old`, e os dois gatilhos são `before update` — o Postgres os roda em ordem **alfabética**, então ela olha ANTES de o takeover trocar a coluna. Quer dizer que a GUARDA 5 é a **única** coisa entre um `update` de prazo e a fase do mês trocando de dono em silêncio; o arquivo 49 ganhou a fase de social e ela passou a valer 2. **O zero da GUARDA 2 é honesto e foi medido em TRÊS pontos:** tirando só ela, a GUARDA 1 pega; tirando só a 1, ela pega; **tirando as duas, a bateria ABORTA** — a montagem escreve em `subtasks` como dono da tabela e a etapa perde o dono. Na tela é **uma seção e não uma quarta visão** (`?aba=equipe`), porque o seletor de visão troca o DESENHO do mesmo conteúdo e a barra navega entre ASSUNTOS; a grade da semana vem primeiro e a pauta depois, com **a mesma escala de carga** dos outros quatro leitores dela. **A pessoa escolhida se resolve pela lista da grade e nunca direto do `?pessoa=`** — é de lá que sai o nome, e é ela que valida o uuid. |
| A caixa branca sobre o cinza | **A terceira passada da mesma regra, e a que fecha a família: o CONTÊINER.** Decisão do usuário, em duas frases: *"verifique toda a plataforma, para rodar a regra de cinza não fica sobre cinza"* e *"se tem caixa, ela deve ser branca"*. As duas anteriores fecharam o BOTÃO e o CAMPO, que são controles; o que sobrava é o que carrega conteúdo — e o defeito ali é uma **AUSÊNCIA**, não uma classe errada: um contêiner com `rounded-*` e `border` e **nenhum `bg-`** mostra a PÁGINA por dentro, e a página é cinza. **O produto já tinha encontrado essa classe de bug QUATRO vezes à mão** — os três contêineres de Minhas Tasks, a `DataTable` de seis telas, o board da Gestão de Tasks e o editor de briefing —, e estava escrito aqui, em voz alta, que *"`check:cores` não pega isso: a ausência de uma classe não é cor literal nem classe inexistente"*. **Medido:** 88 contêineres com borda e raio sem chão, dos quais **50 foram pintados** (12 controles escritos à mão que o `variant="outline"` não alcança, e 38 caixas de conteúdo — as listas `divide-y`, as caixas de `p-3`/`p-4`, o contêiner de tabela das Métricas, o seletor de visão do portal, que era a quarta cópia à mão do `SeletorDeVisao`). **QUATRO FICARAM DE PROPÓSITO, e é a distinção que esta passada precisou medir antes de pintar:** elas estão DENTRO de um cartão, onde o chão já é branco — pintar seria cartão dentro de cartão, que é a decisão escrita do `EmptyState` dentro de "Meu dia", onde a moldura SAI por ser esse caso. **E as de dentro de GAVETA e DIÁLOGO foram pintadas**, porque `DialogContent` é `bg-background`, ou seja a página cinza — é a mesma assimetria que o sprint do botão escreveu quando decidiu que *o diálogo fica cinza por argumento e não por cautela*: é o chão cinza dele que faz o branco de dentro se ler. **A TRAVA NOVA É DE FAMÍLIA**, como a dos chips: o `check:cores` varre toda `className` com `rounded-{lg,xl,2xl,3xl,md,card}` mais `border` e **falha quando não há um `bg-` de REPOUSO** — `hover:bg-muted` sozinho passaria numa caixa que só tem cor sob o ponteiro, que é o defeito. São **235 caixas conferidas**. **DUAS COISAS FICAM FORA POR CONSTRUÇÃO, e não por isenção de arquivo:** `border-dashed`, porque a moldura pontilhada do `EmptyState` existe justamente para dizer que há uma região ali e pintá-la apagaria a distinção entre *não há nada* e *há isto*; e **`border-current`**, que toma a borda da cor de TEXTO da superfície — é o botão fantasma na faixa âmbar, onde um `bg-card` partiria a faixa, e sobre a página cinza ele daria uma borda escura, ou seja o defeito não o alcança. **As NOVE isenções de arquivo carregam o motivo ao lado**, que é a decisão do `-- SEM LINHA:` do `onde-esta-o-banco.sql` e das `ISENTAS` do `check:acoes`: seis são moldura de IMAGEM — a imagem É o chão, e um branco por baixo dela não aparece em pixel nenhum — e três são as caixas dentro de cartão. ***O que esta passada não alcança, e é dito em vez de escondido:*** a regra olha a `className` de uma linha, então um contêiner cujas classes venham de uma variável ou de um `cn()` partido em várias linhas não é conferido; e ela não sabe dizer se a caixa está dentro de um cartão — quem decide isso continua sendo quem escreve, e a isenção é declarada à mão. |
| O campo branco sobre o cinza | **`Input`, `Textarea` e `SelectTrigger` deixaram de ser `bg-transparent`** — relato do usuário, com imagem da tela de Solicitações: *"aqui ainda está cinza sobre cinza"*. **ELE APONTOU PARA A DECISÃO QUE O SPRINT ANTERIOR DEIXOU ABERTA, com o número já medido:** aquele fechou o BOTÃO e escreveu, em voz alta, que os três primitivos continuavam transparentes porque *"dar chão branco a todo campo muda a aparência de cada formulário, e a queixa era sobre botão"*. A queixa seguinte foi sobre campo. **O chão é `bg-card` e a borda continua `--input`**, que já estava medida nas duas superfícies em que o controle aparece: **3,43:1 sobre a página e 3,98:1 sobre o cartão**. **E o diálogo continua cinza, por argumento e não por cautela** — com as duas superfícies brancas o campo voltaria a ser a cor do chão, que é a mesma queixa pelo outro lado; o que carrega a distinção ali é a borda. **`file:bg-transparent` FICA**, e é a razão de o `naoTem` da varredura ser a frase inteira (`border bg-transparent px-3`) e não o nome da classe: o botão interno do seletor de arquivo é legitimamente transparente, e um `naoTem` curto acusaria o conserto. **E O MESMO RELATO PEGOU DEZOITO CHIPS**, que é a metade que a imagem mostrava e o pedido não nomeava: `rounded-full border` sem `bg-` nenhum, em dez arquivos — o chip de STATUS das Solicitações (o da imagem), os de rede, de aprovador, de seção da Biblioteca, de filtro do portal, do Cronograma, das campanhas, do Calendário Full, do formulário de evento, da recorrência e do feed de Recomendações. **A TRAVA NOVA É DE FAMÍLIA E NÃO POR ARQUIVO:** o `check:cores` ganhou uma seção que varre `rounded-full border ` em `src/` e **falha quando a linha não tem um `bg-` sem prefixo de estado** — `hover:`/`data-[]:` não contam, porque ali a cor é um instante e não o chão. São 20 chips conferidos, com **uma exceção declarada**: o trilho do Switch, cujo chão é `data-[state=…]:bg-…` por definição. **E `cn` é o que faz isso ser seguro** — clsx mais tailwind-merge, então o `border-accent-strong bg-accent` do ramo ativo continua ganhando do `border-input bg-card` da base. |
| O botão branco sobre o cinza | **`variant="outline"` era `bg-background`, e `--background` aponta para `--surface-page`: o botão tinha EXATAMENTE a cor da página** — decisão do usuário: *"preciso que sempre que tenha um botão ou algum espaço de sinalização, fique aparecendo um botão branco, sobre o cinza, nunca cinza sobre cinza"*. **Ele estava descrevendo um número, e ele é 1,00:1**, com `--border` a **1,07:1** como único limite, contra o piso de 3:1 que a WCAG 1.4.11 pede para o contorno de um controle: **169 botões** sem contorno visível. **A regra já estava escrita aqui e com a palavra errada** — o `check:cores` diz, desde que a lista de pares nasceu, que *"`--input` é a borda do CAMPO"*, e `--input` é a borda de um **CONTROLE**, campo e botão; foi a palavra "campo" que deixou o botão de fora. `bg-card` + `border-input` dá **3,43:1 sobre a página e 3,98:1 sobre o cartão** — acima do piso nas duas superfícies em que o mesmo botão aparece. **E o diálogo NÃO vira branco junto**, por argumento e não por cautela: `DialogContent` e `SheetContent` são a página cinza, e com as duas superfícies brancas o botão voltaria a ser a cor do chão — a mesma queixa pelo outro lado. **O pior controle do produto era o switch, a 1,49:1:** o trilho ligado era `--brand` e o botão dentro dele era `--background`, num controle cuja única informação é de que lado a bolinha está; hoje é `--action` com `--action-foreground` (branco nos dois temas, porque preenchimento carrega o próprio chão), **5,66:1** ligado e **3,98 / 4,66** desligado. **Três seções novas no `check:cores`**, e a do meio é a que vale: *opacidade sobre um fundo qualquer dá uma cor que ninguém mediu* é a regra mais repetida deste arquivo e **estava quebrada em dezessete lugares, em doze arquivos** — `hover:` e os outros estados transitórios passam, `dark:` não, porque ele é repouso com outro nome, e as exceções declaradas são o véu do diálogo e o `.disco-da-topbar`, cujo composto está medido. **O leitor tira os comentários antes de varrer**, que é a armadilha paga oito vezes (*a explicação não pode carregar o que ela proíbe*), substituindo cada bloco pelas MESMAS quebras de linha que ele ocupava — senão o número da linha que a falha aponta não é o do arquivo. **E ela achou o caso que a busca à mão não pegou:** `barra-de-contexto.tsx` era `bg-surface-page/75` com desfoque sobre o CONTEÚDO ROLANDO. A regra que sai disto é **branco é o que fica, contornado é o que se escreve agora** — e foi ela que mudou o editor de briefing de lado, o que só a imagem pegou: ele mora direto na página, era um retângulo de 1,07:1 com a barra de ferramentas a 1,04:1, e é CONTEÚDO. ***O que isto NÃO alcançou, e o sprint seguinte alcançou:*** `Input`, `Textarea` e `SelectTrigger` continuaram `bg-transparent` — a borda a 3,43:1 passa, e dar chão branco a todo campo muda a aparência de cada formulário, o que a queixa daquele dia não pedia. A queixa seguinte pediu, e está na linha de cima. |
| A etapa por inteiro | **Cinco pedidos numa mensagem, e dois deles eram o mesmo bug de RLS.** **(1) `padronize essas cores na plataforma toda`:** a pílula cheia com ícone saiu do cabeçalho de grupo e foi para o `StatusBadge`, de vinte e uma telas, **nas duas áreas** — seis delas do Portal do Cliente. Eu tinha escrito o argumento CONTRA uma entrega atrás (*uma pílula saturada numa célula densa é peso onde o status é o dado secundário*), e ele está certo sobre densidade e não é o que decide: o que a exclusão produziu foi **o mesmo status com duas cores conforme a tela**, a dois centímetros um do outro na página da Lista. Consistência ganha de densidade. **O hover precisou sair do mapa de cor**, que é a parte não óbvia: `group-hover:` serve um `<button>`, e num selo ele faria o status piscar quando o ponteiro passasse pelo CARD em volta — o card do board e a linha da Lista são exatamente isso. **(2) O status automático:** o que ele descreve **o produto já faz** — `recalcular_status_task()` roda por trigger desde a 0007 e `em_andamento` tem precedência sobre `nao_iniciada`. O que o desliga é `status_manual` (0025), e ele era uma porta de uma mão só: **arrastar um card no board** o marca, com a tela respondendo *"Salvo."*. **Medido: das demandas publicadas daquele banco, TODAS estavam paradas na mão.** São três metades e nenhuma afrouxa a 0025 — a frase passou a dizer o que a escolha desligou, a marca **"à mão"** pinta a exceção no card e na linha, e ela É o botão que devolve o volante num clique. Nada reescreveu as demandas já paradas: soltá-las em massa desfaria, em silêncio, a escolha de quem marcou de propósito. **(3) Briefing na sub-etapa:** `descricao_rica` e `descricao_texto` existem desde o Sprint 3B, `atualizarSubtarefa` grava as duas desde então, e **nenhuma tela jamais mandou nenhuma** — a ponte construída e nunca atravessada pela vigésima primeira vez, inteira dos dois lados. O editor entrou no MESMO Salvar das cinco propriedades: um segundo botão faria a barra do pé contar duas alterações sobre um briefing que ela não grava, e *uma alteração pendente que o aviso de alteração pendente não conhece é pior que aviso nenhum*. O valor mora num `ref` e o aviso num estado, senão o modal inteiro re-renderizaria a cada tecla. **(4) e (5) A equipe que sumia:** *"quando eu preencho um responsável, com a visualização de sócio, ela desaparece na visualização de colaborador"*. **`profiles` tinha DUAS policies de SELECT, `own` e `is_gestor()`** — um colaborador lia **exatamente UM perfil, o dele**, então todo embutido `profiles(...)` do produto voltava nulo para ele: o responsável de cada etapa, a pilha de avatares, o autor de cada comentário. Medido como gente de verdade: 1 perfil e 0 responsáveis contra 15 e 1 do sócio. A **migration 0132** acrescenta `is_staff() and role <> 'cliente'` — **estreitada por LINHA e não por coluna**, porque revogar a coluna de e-mail quebraria o login de todo mundo (`dal.ts` faz `select("*")` do próprio perfil a cada página). Depois: 14 perfis, 1 responsável, **0 contatos de cliente**. Com isso as sub-etapas e as fotos delas voltaram a aparecer — elas **já entravam**, por `folhas()` e pelo mesmo componente de linha. O que de fato faltava era a SEGUNDA pessoa da etapa, que mora em `subtask_responsaveis` desde a 0114 e que `enriquecer()` não lia; *medido, isso não muda nada hoje — 3 vínculos, 0 pessoas a mais —, e é por isso que a ponte durou*. ***E a frase da busca global deixou de valer***: estava escrito que, se a regra mudasse, mudaria **na policy — num lugar, para as vinte telas que leem `profiles`**. Mudou ali, e a paleta passou a achar colega sem uma linha de código, porque `busca_global()` não é `security definer`. |

_Versão completa desta seção: `git show 70f5c1c:docs/decisoes.md`._

## Registro curto (a partir da 0154)

- **0154** — `criacao_e_revisao_das_pecas()`: os carimbos de "em criação" e "em revisão" que o cliente vê no social.
- **0155** — o aviso do sino leva até o item (`?task=`, `?post=`, `?peca=`) e sai quando o item é apagado (`avisos_saem_com_o_item`). As ações de etapa passaram a `exigirEquipeNaAcao()`: a guarda de rota GESTAO recusava quem o RLS aceita.
- **0156** — a peça de campanha nasce `em_producao` (nascia `aguardando_informacoes` e nada a movia).
- **Ponte de arquivos** (`lib/acoes/ponte-de-arquivos.ts`) — arquivo anexado na etapa vira versão da peça, e vice-versa. Só arquivo, nunca link; avisa em vez de recusar.
- **0157** — os modelos de campanha saíram; a nova campanha oferece só workflows.
- **0158** — `sugestoes`: a equipe escreve pelo botão ao lado do sino; a gestão lê e marca como vista.
- **KV** — `ehKV(nome)`: a peça que é KV ganha o campo "Defesa do KV" (`deliverables.descricao`), lido pelo cliente no portal.
- **Lista de etapas** — tópicos (agrupadoras) se recolhem; "Arquivos da entrega" ganhou miniatura.
- **CLAUDE.md** virou um resumo de regras; este arquivo é o histórico.

- **0159 — Relatório em blocos.** Substitui a grade de métricas da 0150: `relatorios.blocos` (jsonb) com destaques, crescimento contra o período anterior (obrigatório, destaca só o que cresceu), conteúdos, texto e referências. Item próprio no menu (`/painel/relatorios`) e seção no portal (`/portal/relatorios`); o cliente só lê o publicado (policy). Sem PDF por decisão do usuário.

- **0160 — Demandas no portal.** `demandas_do_portal()` (security definer) devolve nome, etapas de 1º nível e se há rodada do cliente pendente; o início do portal mostra um box por demanda, em destaque quando há material para aprovar. Sem policy nova em `tasks`/`subtasks`. Fora: rascunho, arquivada, cancelada, mês de social, demanda de campanha, concluída há mais de 14 dias.

- **0161/0162 e envio pelo Atendimento.** 0161: `posts_em_producao_do_portal()` dá ao cliente tema/data/formato do que ainda não foi enviado. 0162: `deliverables.visivel_no_portal` (padrão true) entra na policy do cliente. `enviarParaCliente` passa a aceitar `is_atendimento()` (decisão do usuário: atendimento, sócio ou desenvolvedor); o botão recebe a resposta por `podeEnviarAoCliente`, hoje só na tela da demanda.

- **0163 — Comentário editável e com reação.** `comments.editado_em`, policy de UPDATE só do autor + gatilho que só deixa mudar o texto; `comment_reactions` (cinco emojis). Apagar já era autor ou gestão (`comments_delete`) e ganhou tela. Tudo na thread do portal.

- **0164 — Comentário com ponto na arte e trecho grifado.** `comments.marca_x/marca_y` (proporção 0–1), `marca_card`, `marca_ref`, `trecho`. No portal: "Marcar na arte" no visualizador, "Comentar este trecho" ao selecionar o texto; o estado passa pelo contexto `CardSelecionado`. Pinos numerados pela ordem dos comentários.

- **0165 — Marcas na entrega de demanda.** `entrega_marcas` (ponto 0–1 + texto, preso ao arquivo); quem vê o arquivo vê as marcas. Componente `ArteComMarcas`: o cliente marca na fila de aprovações, a equipe lê em Arquivos da entrega. `comments` não serve aqui: só conhece post e deliverable.

- **0166 — Demanda dentro da campanha.** `tasks.campanha_id` (gatilho exige mesma conta) liga uma demanda já existente a uma campanha, sem virar peça; não é `campaigns.task_id`. Campo "Campanha" na demanda, painel "Demandas ligadas" na campanha, "Outros trabalhos desta campanha" no portal; `demandas_do_portal()` devolve `campanha_id`.

- **0167 — Catálogo de tipos de entregável.** `tipos_de_entregavel` (por conta, ou geral com `client_id` nulo; nome único por conta; `ativo`). Página `/painel/aprovacoes/tipos`, aberta pelo botão na tela de Campanhas. O enum `deliverable_tipo` continua agrupando a árvore e a composição; o catálogo AINDA NÃO alimenta o seletor de tipo da nova campanha.

- **0168 — Atendimento aprova por dentro e envia ao cliente.** `validar_nova_rodada` (subtask e deliverable) e `pode_aprovar_subtarefa`/`pode_aprovar_entregavel` trocam `is_gestor()` por `is_atendimento()`, remendados pelo catálogo. A tela tinha sido aberta antes do banco: o botão aparecia e o clique era recusado. Em Minhas Tasks a resposta desce pelo contexto `QuemEnviaAoCliente`. Post não mudou.

- **0169/0170.** 0169: `campanha_das_etapas()` diz à Biblioteca de qual campanha é o material de uma demanda ligada (vira frente "campanha" e ganha o nome no contexto). 0170: `deliverables.tipo_nome` guarda o tipo escolhido no catálogo; o enum continua agrupando (tipo cadastrado = balde "outro"). O seletor da nova campanha lista os tipos da conta e os gerais, com prefixo `cat:` no estado da tela.

- **0171 — Marca em vídeo e PDF.** `entrega_marcas.tempo` (segundos) e `pagina`; `x`/`y` passam a aceitar nulo. Vídeo: ponto + instante, e a marca leva ao quadro. PDF: só a página — a moldura do navegador não entrega o clique, e o projeto não tem renderizador de PDF (só `pdf-lib`, que escreve).

- **0172 — Ajuste automático como V2.** O cliente escolhe onde está o erro (texto, arte, os dois) ao pedir ajuste; `marcar_escopo_do_ajuste()` grava em `approval_rounds.ajuste_escopo` e o gatilho `approval_rounds_abre_o_ajuste` cria as etapas "Ajuste Vn" DENTRO da etapa (ela vira grupo; sub-etapa recebe o ajuste ao lado, no mesmo grupo). Conteúdo → `clients.redator_id` (ficha do cliente), arte → quem entregou; os dois = arte depende do conteúdo. A trava `o_que_e_de_quem_abre_a_demanda` aceita a marca de transação `fullhub.ajuste_automatico`. Só subtask. A triagem manual (`abrirAjuste`) continua na etapa em ajustes.

- **0173 — Ajuste do post volta para a fase certa.** No social não nasce etapa: a escolha do cliente (texto/arte/os dois) decide QUAL fase do mês reabre a caixinha do post — texto = última fase de produção com `social_campo`; arte = última sem. `fase_do_ajuste_do_post()` é chamada de dentro de `posts_corrente_do_cliente` (remendo pelo catálogo). Sem escolha ou sem a fase, vale `etapa_que_refaz_o_post`. Não testado com mês real: o banco não tem nenhum aberto.

- **0174 — Sub-etapa recebe sub-etapa (quatro níveis).** Duas frases de `subtasks_agrupadora` remendadas: a mãe só é recusada quando a avó também tem mãe; e "quem tem filha não vira filha" só vale quando a mãe tem mãe (inserir a neta recalcula a mãe e caía ali). Status sobe pelos dois grupos (medido). Só a tela da demanda desenha o 4º nível, sem arrasto. O ajuste automático e o manual nascem dentro da sub-etapa quando ela ainda cabe ter filha.

- **0175 — Ajuste automático na peça de campanha.** `abrir_ajuste_do_entregavel()` cria as etapas "Ajuste Vn" dentro da etapa da peça; o espelho (0080) cria as peças de ajuste dentro da peça original, que vira grupo. A etapa de ajuste nasce sem exigência própria: a aprovação da campanha mora na peça. No portal: escolha texto/arte também na peça, check grande ao aprovar e comentário rápido na barra de decisão.

- **Ponto exato em PDF.** `pdfjs-dist@4.10.38` (import dinâmico, só na tela de marcas) desenha as páginas em canvas; o worker mora em `public/pdf.worker.min.mjs` (mesma origem, por causa do CSP). A marca guarda `x`, `y` e `pagina`. Se o leitor falhar, volta a moldura do navegador e a marca por número de página. Teto de 12 páginas desenhadas.

- **0176 — Ponto no vídeo do post.** `comments.marca_tempo`; `VideoComMarcas` (portal e editor do post) marca ponto + instante pelo contexto `CardSelecionado`, e a marca da conversa leva o vídeo ao quadro (`pedirTempo`). Só vídeo guardado no Hub; link externo continua abrindo fora.

- **Uma etapa só leva ao cliente numa demanda comum.** Regra do usuário: mais de uma etapa com envio ao cliente só no social ou onde o workflow determinar. O atalho "Enviar ao cliente para aprovação" da etapa concluída (menu da linha, não botão) aparece só na ÚLTIMA folha da demanda, e só quando nenhuma etapa tem `tipo_aprovacao = cliente` — nesse caso quem decide é o workflow. Só a tela da demanda sabe qual é a etapa de entrega (`entregaDaDemanda`); em Minhas Tasks o atalho não aparece.

- **0177 — "Hoje" é o dia da agência.** `public.hoje_na_agencia()` (America/Sao_Paulo) substitui `current_date` nas 15 funções do schema que o usavam, pelo catálogo. Antes, das 21h à meia-noite de Brasília o banco já estava no dia seguinte: o que vencia hoje aparecia como atrasado no painel, e recorrências/disponibilidade/Day Off contavam o dia errado.

- **0178 — Aviso fixo de aprovação.** `avais_esperando_por_mim()` devolve as rodadas internas pendentes das contas em que quem olha é o responsável pelo atendimento (ou da gestão, quando a conta não tem responsável). `AvaisEsperando` no layout do painel: pilha fixa à direita (2 cartões + "+N"), faixa no pé no celular, e um diálogo no centro uma vez por entrada (marca em `sessionStorage`). Sem botão de dispensar, por decisão do usuário: sai da fila quem foi aprovado. A tela relê a cada 40s e ao voltar o foco. Todos continuam podendo ver e aprovar; a função só decide de quem é o aviso.

- **Entrega por fora do portal.** `entregarPorFora()`: só para conta SEM ninguém em `client_users`. Fecha como aprovada a rodada interna pendente, tira a exigência de aprovação do cliente da etapa e a conclui; a etapa se reabre e se altera depois como qualquer outra. Atalho no menu da linha e botão no diálogo de envio (ramo da conta sem portal). Sem isto a etapa nunca concluía e a demanda não chegava a "Entregue".

- **Board de Gestão de Tasks sem rolagem lateral.** Decisão do usuário: o kanban mostra as sete colunas de uma vez. Em tela larga o board é grade de colunas iguais (`data-largo` reabre a exceção `has-[[data-largo]]:max-w-none` no layout, com este único chamador) e recolhe o menu lateral enquanto está na tela, sem gravar a preferência. Em tela estreita continua rolando. O board de Minhas Tasks não mudou.

- **Foto em todo seletor de pessoa.** `OpcaoDePessoa` (foto + nome; iniciais quando não há foto) nas opções de 13 seletores do painel; as páginas passaram a levar `avatar_url` adiante. Na abertura do mês de social, a pauta de quem faz a etapa (`FaixaDeDisponibilidade`) aparece sozinha quando há pessoa escolhida; o botão agora ESCONDE.

## Relatório: conteúdo em destaque completo; link do briefing abre no clique

- Conteúdo em destaque: oito métricas padrão (Curtidas, Comentários, Salvamentos, Seguidores, Compartilhamentos, Visualizações, Reposts, Contas alcançadas), lista aberta (tirar, renomear, acrescentar), ícone por nome (`iconeDaMetrica`), "melhor formato analisado" e imagem do gráfico por conteúdo. Tudo no jsonb de `relatorios.blocos`, sem migration.
- `EditorRico`: `openOnClick: true` — o briefing fica em edição na tela da demanda e o link não abria.

## 0179 — o social é de toda a equipe

- `posts_update` e `post_etapa_progresso_update` passam a `is_staff()`; `podeProduzir()` responde sim. Trocar cliente/responsável do post segue da gestão; ordem da corrente e portões do cliente seguem valendo.
- `audit_log` passa a registrar criação/alteração de `posts` (antes só exclusão), `post_versions` e a marcação das caixinhas. Testado no banco como colaborador (rollback).
- 0180: trocar o responsável do post também é de toda a equipe (`proteger_colunas_do_post` perde o bloco; `liberarPost` com `exigirEquipeNaAcao`). Cliente do post segue da gestão.
- 0181: comentário do cliente em post avisa só o responsável pelo atendimento da conta (sai o aviso a quem criou o post). Visibilidade não muda.
- 0182/0183: `autores_dos_comentarios()` e `quem_sao()` devolvem nome, foto e empresa a quem já pode ler o material — no portal o comentário da agência saía "Alguém" (cliente só lê o próprio perfil). Marca na arte mostra "Nome · Empresa".
- Aviso de aval: "OK" minimiza numa pastilha (reabre no clique ou com material novo); os links levam à aba Aprovações internas; lá a caixa inteira abre o material.
- Campanha: a peça que já tem versão continua com cartão quando ganha sub-peça (a V1 sumia ao abrirem uma "V2" dentro dela).
- Reset de senha: o pedido usa cliente `flowType: implicit` e volta em `/redefinir-senha/entrar`, que lê o `#access_token` e grava a sessão por `entrarPeloLinkDeEmail`. O PKCE só fechava no navegador que pediu (log do auth: verify ok, callback falhou, 2º clique "token not found").
- Correção: `quem_sao` usava `clients.nome` (é `nome_empresa`) e derrubava as telas; o link de reset usa o endereço do próprio pedido (a env `NEXT_PUBLIC_SITE_URL` não está na produção e o link saía para localhost).
- 0184: sócio decide rodada de cliente em nome dele (cliente aprovou por fora). `decidir_rodada_do_cliente` aceita `is_socio()`; na visualização `/portal/{slug}` o contexto `EmNomeDoCliente` religa só os botões de decisão; o comentário ganha o prefixo "Registrado em nome do cliente".
- Relatório: o bloco de crescimento ganha `rede` (mesmo seletor de logo do conteúdo em destaque); a leitura mostra o logo acima do título.
- Relatório: o crescimento é lido em ladrilhos (número compacto, métrica, variação vs. período anterior; seguidores mostram quantos chegaram) no lugar das barras. A queda passa a aparecer com sinal, em tom de atenção — o usuário pediu igual ao relatório que a agência já entrega.
- Demanda: "+" ao lado do responsável na linha da etapa põe/tira os demais responsáveis (`mudarResponsavelExtra`, 0114) sem abrir o modal — pedido para a abertura da demanda.
- Relatório: a imagem enviada é assinada no navegador na hora (o servidor só assina o que está salvo, e ela não aparecia); o botão vira "Salvar alterações" quando há algo não salvo; "Baixar em PDF" usa a impressão do navegador com `@media print` em globals.css (só `[data-relatorio-leitura]` é impresso).
- Portal: a foto da conta no círculo preenche (`cover`) quando a imagem é quadrada e fica inteira com respiro (`contain`) quando é larga/alta — `FotoNoCirculo` decide pela proporção ao carregar.
- Portal: `FotoNoCirculo` mede onde o desenho está dentro do arquivo (tudo o que difere da cor dos cantos) e amplia até ele encher o círculo — decisão do usuário ("círculo com zoom"). Marca larga/alta segue inteira.
- Portal/campanha: a lista "Andamento da campanha" (todas as peças com status) virou uma barra só — peças entregues (status ≠ em_producao) sobre o total de folhas; duplicava "Materiais".
- 0185: arquivo novo numa peça de campanha entra na versão ATUAL enquanto ela não tem rodada (`gravarArquivosDaPeca` em ponte-de-arquivos, usada pela tela da campanha e pela ponte da etapa); antes cada arquivo virava uma versão e o cliente recebia "v2" na primeira entrega. O trigger de sincronia passa a valer também em update de `arquivos`.
- Portal/peça de campanha: o visualizador recebe TODOS os arquivos de imagem da versão atual (antes só a capa) — entrega com vertical e horizontal é aprovada vendo os dois.
- 0186: decisão do cliente POR ARQUIVO na peça de campanha (`decisoes_por_arquivo` + `decidir_arquivos_da_rodada`). A rodada segue uma por peça e fecha por consequência (algum ajuste → ajustes; todos aprovados → aprovada). `DecisaoPorArquivo` toma o lugar dos três botões quando a versão tem mais de uma imagem; o aprovado segue junto para a versão corrigida (`gravarArquivosDaPeca`). Testado no banco em rollback.
- 0187: `etapas_da_campanha_para_o_cliente` e `entregavel_visivel_ao_cliente` passam a exigir `visivel_no_portal` — as duas eram security definer e passavam por cima da policy da 0162; a peça oculta aparecia no portal.
- Portal: `visiveisNoPortal()` filtra a peça oculta também para a EQUIPE vendo o portal do cliente (as telas leem a tabela direto, e a equipe lê tudo); a tela da peça oculta dá 404.
- 0188: Day Off — Matriz da Equipe, Relatório Gerencial e Feriados abertos a toda a equipe para LEITURA (`hr_requests_select` → `is_staff()`; `QUEM_VE`). Editar a matriz e gravar feriado seguem da gestão (`podeEditar`); Pedidos da equipe (sócio) e Registrar período (gestão) seguem fechados.
- 0189: recorrência "uma demanda por mês" ganha `modelo.fases_da_ocorrencia` — cada data nasce como grupo com as fases dentro (ex.: e-mail marketing: Conteúdo/Layout/Programação). Cada fase pode ter pessoa fixa, o redator da conta ou ninguém, e prazo em dias antes da data ou nenhum (a pauta decide). `gerar_ocorrencia` remendada; testado em rollback (17 datas, 51 fases em jan/2027).
- 0190: a aba Fluxos de social e a escrita de `social_flows`/`social_flow_steps` passam a ser do atendimento (`is_atendimento()`, que inclui a gestão) — quem abre o mês não conseguia cadastrar nem alterar o fluxo da conta.
- Fila de aprovações internas: caiu com 398 posts num `id=in.(...)` só (URL grande demais). `rodadasQuePodemEstarNaFila()` lê as rodadas em páginas (sem o teto de mil) e mantém só quem tem interna pendente ou aval na última rodada sem rodada de cliente — a lista de ids passa a ser do tamanho do trabalho em aberto (398 → 11).
- 0191: "Registrar como já publicado" no fim do mês de social (`registrar_mes_por_fora`) — para subir histórico de contas sem portal. Fecha produção → aval interno → aprovação do cliente (sem aprovador, sem aviso) → pós-entrega, nessa ordem; o mês conclui. É do Atendimento e da gestão (`is_atendimento()`, decisão do usuário). A trava da 0128 (conta sem portal) só se cala com `fullhub.entrega_por_fora` ligada pela própria função E `is_atendimento()` (`entrega_por_fora_em_curso`), remendo pelo catálogo em `validar_nova_rodada`. Testado no banco em rollback.
- Social: a Lista dentro de um mês (`?mes=`) mostra aquele mês, com os sem data no topo; antes era sempre a fila dos próximos três meses e um mês passado vinha vazio.
- Aviso fixo de aprovação: o link ia para `/painel/gestao-tasks/aprovacoes-internas`, que cai em `[id]` e derrubava a página; agora `?aba=aprovacoes-internas`.
- 0192: Portal — uma conta por vez. Quem tem mais de uma empresa no mesmo e-mail cai em `/portal/escolher-conta` a cada entrada; a escolha é cookie de sessão (`fullhub_conta`, apagado no login e no logout) e vai em toda consulta no cabeçalho `x-fullhub-conta`; `my_client_ids()` estreita o portal inteiro àquela conta (só estreita: id alheio é ignorado). `minhas_contas()` lista todas, ignorando a escolha. "Todas as empresas" deixou de existir para o cliente (decisão do usuário); "Trocar de conta" no topo.
- 0193: Pastas no Portal do Cliente. `portal_pastas` (por conta) e `portal_pasta_demandas` (uma pasta por demanda; gatilho exige mesma conta). Cliente e equipe criam, renomeiam, apagam e movem (policy: `is_staff()` ou conta em `my_client_ids()`); apagar a pasta devolve as demandas para "Sem pasta". Início do portal agrupa as demandas por pasta (`PastasDasDemandas`), com "Nova pasta" e "Mover para" em cada card. Também: `overflow-wrap: break-word` no body — nome sem espaço quebra em vez de vazar.
- 0194: `tasks.interna` (demanda interna: some do portal, `approval_rounds_interna_nao_vai` recusa rodada de cliente, ao marcar as etapas perdem `tipo_aprovacao = cliente`; switch "Entrega ao cliente" nas propriedades) e `tasks.migrada` (selo; 50 tasks marcadas pelo link do ClickUp no briefing). EXCEÇÃO à regra de não citar ferramenta externa, decisão do usuário: o selo diz "Migrada do ClickUp", só no painel, só em `components/shared/selos-da-demanda.tsx` (`salvo` em `check-cores.mjs`).
- 0195: Demanda ligada a campanha mora dentro dela no portal: some do início, aparece na tela da campanha mesmo concluída (`demandas_da_campanha_no_portal`, sem o corte de 14 dias). O cartão da campanha sem peça mostra "X de Y trabalhos concluídos" (`trabalhos_das_campanhas_no_portal`) em vez de "ainda em produção".
- Relatório do mês liga sozinho: `relatorioEmBlocosDoMes()` acha o relatório em blocos da conta cujo período cruza o mês; o mês de social do painel mostra o atalho (com "rascunho" quando não publicado) e o do portal mostra só o publicado.
- 0196: o aviso de aval interno vai SÓ para o responsável pelo atendimento da conta (antes: aprovador configurado ou a gestão inteira). Sem atendimento, ou desligado, ninguém é avisado; a fila continua mostrando.
- 0197: a demanda da campanha acompanha o status dela (finalizada → concluída, cancelada → cancelada, reaberta → volta ao cálculo; `status_manual`). As 5 "Entregas Abril..Agosto" do Itatiba saíram de "Iniciar". No painel, demanda ligada a campanha (`campanha_id`) sai do board/lista (`listarTasks`) e aparece em "Demandas desta campanha" no detalhe da demanda da campanha.

## Biblioteca do portal em pastas (dez/2026)
Sem filtro, a biblioteca mostra pastas: Social por mês (data de publicação), Campanhas por campanha, Demandas por demanda (`?pasta=`). Com busca ou filtro, volta a grade solta. Pedido: o social todo junto ficava bagunçado.

## Arrastar post no calendário (0198)
Pedido da social media: arrastar o post para outro dia muda a data, no painel e no portal do cliente. `remarcar_post` (security definer) aceita equipe ou cliente da conta; componente `components/shared/arrastar-post.tsx` (drag nativo).
Desde a 0199, quando o cliente remarca, avisa o responsável do post e quem programa o mês (etapa pos_entrega).

## Social por vertente (0200)
O mês de social é um por conta, mês e vertente (índice único com `coalesce(vertente_id)`). `abrir_mes_de_social` ganhou `p_vertente_id`; a tela de abrir pede a vertente quando a conta tem. Painel: cartão e `?vertente=`; portal junta as vertentes da competência (`social_tasks_do_portal`); biblioteca: pasta "Social · Mês · Vertente". Vale para toda conta.

## Portal por vertente (0201)
Barra "Vertente" no topo do portal (cookie `fullhub_vertente`, vale para todas as abas; só aparece em conta com vertente). Social: filtra os meses da vertente e, em "Todas", etiqueta a vertente no calendário. `itensDoPortal` (Início, Aprovações, Materiais, Cronograma, Biblioteca) mostra a vertente escolhida + os gerais. Biblioteca usa a barra como recorte padrão.

## Bolinha de pendências por conta (0202)
Quem tem mais de uma conta vê, na escolha de conta e no "Trocar de conta", um número com o que espera aprovação (rodadas de escopo cliente pendentes) nas contas. `pendencias_das_minhas_contas()` (security definer, recortada por client_users).
A coluna Equipe da demanda de campanha soma as pessoas das etapas dos trabalhos ligados à campanha (pedido do usuário).
Briefing: link digitado/colado vira link (`autolink`, `linkOnPaste`), o clique abre em nova aba também editando, e o briefing só em texto (importado) abre com os endereços já como link (`comLinks`/`docDoTexto` em editor-rico).

## Campanha do post (0203)
`posts.campanha_rotulo` (rótulo livre, até 80): a qual campanha o post se refere dentro do mês de social. Campo "Campanha" no editor com sugestões das já usadas; etiqueta colorida (cor pelo nome, `tomDaCampanha`) na lista/calendário do painel e no calendário do portal. Vale para toda conta.

No portal, o cartão de demanda que é mês de social abre `/social-media?mes=AAAA-MM` em vez das Aprovações do projeto (0204, `meses_de_social_das_demandas`).

## Lentidão: laço do ao-vivo (dez/2026)
`realtime.authorize` somava 11,8 milhões de chamadas: `AtualizacaoAoVivo` tinha `situacao` nas dependências do efeito, e o canal que caía se reinscrevia na hora, em laço. Agora liga uma vez e religa com espera crescente (5s→60s); a pausa antes do refresh foi de 1,2s para 3s. 0205 apaga o índice duplicado de `subtasks.prazo`.
O ao-vivo deixou de recarregar sozinho: cada ação recarregava a tela de toda a equipe, e as recargas simultâneas enchiam a fila de conexões (origem ~1s por chamada com SQL de ~1ms). Agora aparece "Há novidades · Atualizar".

## Conteúdo anda junto da Pauta (0206)
Pedido do usuário: redatora e social media trabalham juntas. `social_flow_steps.junto_da_anterior` / `subtasks.social_junto_da_anterior`: a etapa não espera a imediatamente anterior (nem na trava por post, nem na dependência da corrente). Ligado no Conteúdo de todos os fluxos e meses; portões do cliente continuam.

- **0219** — Social Media abre mês de social e post extra: `abre_social()` = `is_atendimento()` + função Social Media; guarda `exigirSocialNaAcao()`.
- **0220** — O pedido de notas é sempre do mês anterior (sem escolha); o banco recusa outro mês.
- **0221** — Financeiro com acesso próprio: lista `financeiro_acesso` (quem tem `sem_senha` entra direto; os outros redigitam a senha e ganham 30 min em `financeiro_desbloqueio`). Fora da lista, a rota dá 404 e o menu some.
- **0222** — Recorrência com mais de uma conta gera UMA task no mês: subtarefa por conta, sub-etapa por dia (conta > dia). Vale para toda regra mensal agrupada com várias contas.
- **0223** — Recorrência sem cliente: a regra pode nascer sem conta; a task vai para a conta da agência (`conta_da_agencia()`, slug `full-connect-key`). Monitoramento virou uma task por dia, sem contas.
- **0224** — `{MES}` e `{DIA_SEMANA}` com acento (Março, Terça, Sábado). Monitoramento voltou a ser uma task por mês ("Monitoramento {MES}") com uma subtarefa por dia útil.
- **0225** — Gestão de Tasks visível para toda a equipe (menu Principal). Abrir task, mês de social, post extra e campanha volta a ser só do Atendimento e da gestão: `abre_social()` = `is_atendimento()`; a Social Media só vê.
- **0226** — Social Media volta a abrir mês de social e post extra; task avulsa segue só do Atendimento (guarda em `criarRascunho`). O Atendimento (e a gestão) decide em nome do cliente no portal, como o sócio desde a 0184.
- **0227** — Pedido de ajuste num post (aval interno ou cliente) cria sozinho a etapa "Ajuste V{n} · {post} — {fase}" na demanda (mês ou post extra), com o responsável da fase que refaz e prazo amanhã. Nasce solta e sem `social_papel` para não virar agrupadora nem entrar nas contas do mês.
- Social: "Substituir a arte N" troca um slide do carrossel no mesmo lugar (`substituirArquivoDaVersao`), gravando uma versão nova com os demais slides iguais.
- 0228: `rodadas_na_fila_de_aprovacao(p_tipo)` devolve só as rodadas de quem está na fila (interna pendente, ou aval na última rodada sem rodada de cliente); a Gestão de Tasks baixava ~800 rodadas de post a cada abertura. O aviso de aval relê a cada 2 min (era 40 s).
- Social: o post extra que recebe o aval interno DEPOIS de os posts daquele mês já terem ido ao cliente segue junto na hora (`enviarExtraComOMes` em `decidirRodadaDePost`). Antes ele só saía se já tivesse aval no instante do envio do mês, e ficava parado.
- 0229: `enviar_mes_ao_cliente` leva só as peças prontas e recusa apenas quando nenhuma pode ir (antes uma peça sem aval segurava o mês inteiro). A tela do envio conta as prontas e avisa que as demais ficam para um próximo envio. Testado em rollback no mês de janeiro.
- 0230: `pode_aprovar_post()` → `is_atendimento()` (o atendimento aprovava na tela e o banco recusava); `enviarAoCliente` e `podeEnviarAoCliente` aceitam o atendimento. A pedido do usuário, Full Dash/Leads/Match (jan/2027) receberam aval em nome do Victor e foram ao cliente.
- Social: `BolaDePostado` (check branco em bola verde) marca o post aprovado e programado no calendário do portal e do painel; 0231 faz o post extra contar como programado quando a última etapa da task dele está concluída.
- Social: o post extra nasce DENTRO do mês de social da conta quando o mês da publicação está aberto (`abrirPost` grava `social_task_id`; a task extra continua sendo aberta); `extrasDoMes` passa a pegar só os avulsos. Os 11 extras existentes com mês aberto foram ligados ao mês, com as caixinhas marcadas conforme as etapas da task extra (2 seguem avulsos, sem mês).
- 0232: `envio_e_do_atendimento` só preenche ao NASCER e só na etapa do mês de social (antes reescrevia em toda gravação e desfazia a troca de responsável). Post extra nasce sem responsável e a task individual dele é criada sempre que há etapas.
- 0233: o post extra deixa de entrar na corrente do mês (`social_task_id`), que reabria as fases e atrasava tarefas. Com o mês aberto, as etapas dele nascem como um GRUPO dentro da demanda do mês (`posts.etapa_extra_id`, datas e pessoas em branco); sem mês, task avulsa. Os 11 extras ligados em 07/12 foram desligados e as fases de dezembro voltaram ao estado delas. O editor nomeia os dois passos do extra (aval interno, depois cliente) e o aval não espera a fase de Layout.
- Fluxo de aprovação (pedido do usuário, vale para post, peça de campanha e etapa de demanda): dar o aval interno já envia ao cliente (`enviarSozinhoAoCliente`, pelas mesmas ações do envio manual, para todos os aprovadores da conta; falha não desfaz o aval). No social: OK numa fase de produção marca todas as peças dela; fechar a última fase antes da entrega (ou dar OK na própria fase de entrega) pede o aval interno das peças do mês.
- 0234: o escopo do contrato se liga à vertente (`client_scope_items.vertente_id`) e a demanda diz em qual item conta (`tasks.escopo_item_id`, campo só para atendimento/gestão em Propriedades, sem leitura na task). O usado do mês = lançado à mão + demandas publicadas no mês (`pedidos_do_escopo()`, security definer porque o cliente não lê tasks). Aparece no portal (Início) e na ficha da conta, com a vertente.
- 0235: o aval interno vem SEMPRE antes da entrega (flags `aprovacao_interna`/`social_aval_interno` religadas e travadas por gatilho; a chave saiu do editor de fluxos) e qualquer pessoa da equipe pede o aval de um post (antes só o responsável dele). Na tela do post, a fase de entrega ganhou a caixinha de OK, que pede o aval interno.
- 0236: quem faz a fase de entrega (em vários fluxos, o Layout) consegue encerrá-la à mão; enviar uma peça não a reabre. Encerrar pede o aval das peças do mês.
- Rodada de post: o número passa a ser a versão ou o seguinte ao último usado no escopo (`numeroDaRodada`), o que for maior — reenviar na mesma versão dava "duplicate key ... approval_rounds_conteudo_rodada_key".

### Social: um quadrado por mês e vertente (09/12/2026)
Pedido do usuário. No índice do Social cada vertente com mês aberto tem o seu
quadrado (bullet colorido + nome, contagem própria, link já na vertente);
`porContaEAno` não soma mais as vertentes. Dentro do mês saiu "Todas as
vertentes": lista, sem data e calendário mostram uma vertente por vez, e sem
escolha entra na primeira. Conta sem vertente não muda.

### A fase iniciada não volta sozinha (0237, 09/12/2026)
`fase_acompanha_as_caixinhas` devolvia a fase em andamento para "não iniciada"
a cada mexida em caixinha sem peça marcada (bastava entrar um post no mês), e
parecia que "Iniciar" não mudava o status. O ramo saiu: iniciada fica iniciada.

### Ajuste interno com área, "Em ajuste" à mão, início na linha (0238/0239, 10/12/2026)
- 0238: no aval interno de POST, quem pede ajuste escolhe a área (conteúdo,
  layout ou os dois); `marcar_escopo_do_ajuste` aceita a rodada interna e a
  0227 abre a etapa de ajuste para a fase certa. Peça de campanha e etapa
  comum seguem sem a escolha.
- 0239: a etapa vai para "Em ajuste" sem rodada que o peça (pedido feito por
  fora do hub). Dependência aberta continua barrando.
- A linha da etapa mostra "início → prazo" quando são dias diferentes.
- Conta com vertente: o post extra (sem mês) aparece em todas as vertentes.

### Desdobrar a etapa não some com o trabalho de quem a fazia (10/12/2026)
A etapa que ganha a primeira sub-etapa vira grupo e sai do calendário e das
tasks do responsável. `criarSubtarefa` agora, nesse caso (mãe com dono, não
concluída, fora do social, e a sub-etapa nova é de outra pessoa), cria também
uma sub-etapa com o título, o dono e as datas da mãe. Três etapas da SRS que
já estavam assim ganharam a sub-etapa à mão.

### "Esperando o seu aval" conta só o da pessoa (0240, 10/12/2026)
A Início contava para a gestão todas as rodadas internas pendentes. Agora é a
regra de `avais_esperando_por_mim()`: contas em que a pessoa é o Atendimento
responsável; conta sem Atendimento cadastrado aparece para a gestão.

### Ajuste de layout acha o Layout; sub-etapa em etapa que espera outra (0241, 10/12/2026)
- 0241: `ajuste_do_post_vira_etapa`, sem fase de arte em `producao`, usa a de
  título Layout/Arte/Design ou a de entrega: o ajuste nasce junto dela, com o
  dono dela (antes ia para o topo, sem responsável).
- `criarSubtarefa`: a mãe que espera outra etapa não podia virar grupo; agora
  a espera sai da mãe e vai para as sub-etapas criadas.

### Concluídas da mais recente; demanda de campanha ativa aparece sozinha (11/12/2026)
- Gestão de Tasks e Minhas Tasks: o grupo/coluna de concluídas ordena por
  `concluida_em` decrescente.
- `listarTasks`: a demanda ligada a campanha só sai do board/lista/calendário
  quando a campanha está `finalizada` (antes saía sempre, 0166).

### Resposta às sugestões como "Full Hub" (0242) e a etapa vale no intervalo (0243) — 11/12/2026
- 0242: `sugestoes.resposta/respondida_em/respondida_por`; a gestão responde e
  a tela assina "Full Hub" (quem escreveu não vai para a tela). Quem sugeriu
  vê as próprias sugestões com a resposta e recebe notificação.
- 0243 + `situacaoDoPrazo(…, inicio)`: a etapa com início ≤ hoje e prazo
  adiante é "hoje" em todos os dias do intervalo (Início e Minhas Tasks), e
  board/lista de Minhas Tasks mostram "início → prazo".

### Post "Aguardando material" não trava o mês (0244, 11/12/2026)
`posts.aguardando_material`: botão no painel do post, para qualquer pessoa da
equipe. O post marcado sai de `progresso_da_etapa`, então as fases de produção
fecham sem ele (o trigger `posts_aguardando_fecha_as_fases` fecha na hora a
que só esperava por ele) e o envio do mês leva o resto. Desmarcar devolve o
post à conta; a fase já concluída não reabre sozinha nesse instante.

### O intervalo da etapa em palavras (11/12/2026)
`DateBadge` ganhou `inicio` e `textoDoIntervalo()`: dois dias viram "hoje e
amanhã"; mais dias, "de hoje até quarta" (dia da semana nos próximos seis
dias, data depois disso). Início já passado vale como hoje. Vale na demanda,
no board/lista da Gestão (etapa do próximo prazo), em Minhas Tasks e no Meu dia.

### HTML nos envios (0245) e "Programado" no post extra — 14/12/2026
- 0245: `text/html` entra nos tipos aceitos de `task-arquivos`,
  `campanhas-arquivos` e `posts-artes` (a tela já aceitava pela família
  `outro`; quem recusava era o bucket).
- Painel do Social: o selo "Programado" do post extra vem de
  `pecas_programadas()`, porque ele não tem caixinha do mês.

### Foto da conta no portal sem zoom (14/12/2026)
`FotoNoCirculo` deixou de medir a margem e ampliar: a imagem quadrada preenche
o círculo como foi enviada; a larga ou alta aparece inteira.
- **0246** — Desempenho: as policies restritivas de rascunho alheio deixam de chamar `rascunho_alheio()` por linha; a lista sai uma vez por consulta (`rascunhos_alheios()`, `etapas_de_rascunho_alheio()`). A escrita de `subtask_responsaveis` vira insert/update/delete (antes `for all` pesava na leitura). Leitura de responsáveis: 130 ms → 9 ms.

### Cronograma do portal diz de qual campanha é a entrega (14/12/2026)
O chip do calendário mostra, abaixo do nome da peça, a campanha (ou o pedido)
a que ela pertence. O post do social segue só com o tema.
- **0247** — Post "Aguardando material" não recebe pedido de aval interno (gatilho em `approval_rounds`); marcar o post tira da fila o pedido interno pendente.
- **0248–0251** — Auditoria: 135 funções `security definer` fechadas para visitante (as usadas em policy ficam abertas) e `check:funcoes` barra função nova aberta; índice em toda FK (0249); policies `for all` divididas em insert/update/delete para não pesar na leitura (0250); `task_status` `concluido` → `concluida`, igual à etapa (0251). Resumo da Início guardado por 20 s por pessoa.
- **0255** — Quedas diárias: `home_summary()` vira `security definer`, troca a função "é agrupadora?" por `not exists` e só calcula comentários e pulso para quem os vê (mesmos números; de segundos para ~185 ms no pico). Policy do canal ao vivo com `(select is_staff())`. Login conferido UMA vez por requisição com `getClaims()` (token ES256 validado localmente) em vez de `getUser()` em toda página e em mais 6 leituras.
- **0253** — Ajuste do post nasce como sub-etapa da fase que refaz (`parent_id`); a fase-mãe concluída não reabre quando o que está aberto dentro dela são só ajustes (`tocar_status_da_mae`); decisão do cliente em post ou etapa avisa o Atendimento da conta (`cliente_decidiu_avisa_o_atendimento`), como já fazia a peça de campanha.
- **0254** — Peça de campanha e etapa da task apagam juntas: FK `deliverables.subtask_id` com `on delete cascade` e gatilho que apaga a etapa quando a peça sai. Botão "Apagar peça" na visualização da campanha (`apagarEntregavel`, Atendimento e gestão).
- **0256** — Ajuste ("Ajuste V…") não faz a fase virar agrupadora: `subtask_eh_agrupadora()`, `agrupadoras()` (TS), o resumo da Início e `tocar_status_da_mae` ignoram filhas de ajuste. A fase segue na lista, na pauta e nas somas de quem a fez, com o status próprio; o ajuste fica dentro dela.

### O KV vira a capa da campanha (14/12/2026)
`gravarArquivosDaPeca` (envio pela campanha e pela entrega da demanda): imagem
subida numa peça cujo nome, tipo ou peça de cima diz "KV"/"Key Visual" passa a
ser `campaigns.capa_url`. Falha aqui não derruba o envio.

### Carrossel com vídeo: a faixa e o portal também desenham (15/12/2026)
O envio já aceitava vídeo no carrossel (5f8fa30). Faltava a faixa de slides
(`FaixaDaComposicao`, no editor e no portal) e a tela grande do portal, que
desenhavam o slide de vídeo como imagem quebrada; agora usam `<video>`
(`enderecoEDeVideo`). Substituir um slide do carrossel também aceita vídeo.

### Social: capa de carrossel que começa por vídeo, play no editor, "Post extra" (15/12/2026)
- A miniatura da lista desenhava a capa-vídeo como imagem (quebrada): agora é
  o quadro inicial do primeiro slide, imagem ou vídeo.
- No painel do post, o slide de vídeo em foco toca num player acima da faixa.
- Com o mês aberto, o botão "Novo post" passa a se chamar "Post extra", para
  não se confundir com "Adicionar post ao mês".
- LocTok dez/2026 aberto e registrado como já publicado pelo banco
  (`abrir_mes_de_social` + `registrar_mes_por_fora`); as artes não subiram.

### Aba "Tarefas" em Minhas Tasks (0252, 15/12/2026)
`tarefas_registradas`: qualquer pessoa da equipe registra o que fez sem task
oficial (título, cliente opcional, dia, tempo, detalhes). O Atendimento e a
gestão veem as de todos e decidem: "Fica só como registro" ou "Virar task",
que abre um RASCUNHO de demanda com o título e a conta e leva para ele. O
registro não se reescreve (gatilho); só a avaliação muda.
- 0258 (dez/2026): pauta do social pode ser ocultada (`posts.oculto`, filtro "Ocultos") e qualquer pessoa da equipe apaga post, sempre com confirmação.
- 0259 (dez/2026): no social, cada peça anda sozinha nas etapas de produção (padrão `avanca_em_paralelo = true`); só o envio ao cliente é do mês inteiro.
- 0261 (dez/2026): mês de social novo abre Programar com sub-etapas 1ª e 2ª quinzena; Programar não espera aprovação do post nem a etapa anterior.
