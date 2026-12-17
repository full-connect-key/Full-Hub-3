-- ---------------------------------------------------------------------------
-- EM QUE MIGRATION ESTE BANCO ESTA
--
-- Cole no SQL Editor do Supabase e rode. Nao muda nada -- so olha.
--
-- Uma linha por migration, com a coisa que ela cria. A primeira que disser
-- FALTA e por onde continuar.
--
-- ESTE E O CURTO, DE PROPOSITO. O `conferir-migrations.sql` confere item por
-- item (54 linhas de resultado) e serve para quando alguma coisa parece
-- errada; este responde a pergunta que se faz antes de aplicar, e cabe numa
-- colagem sem risco de vir cortado pela metade -- que foi o que aconteceu com
-- o outro.
--
-- ANTES DE APLICAR A 0034: ela apaga o Resumo Semanal e o Financeiro Pessoal,
-- que eram privados de cada pessoa. Rode `scripts/exportar-antes-da-0034.sql`
-- primeiro e entregue o conteudo a quem escreveu. Nao tem volta.
--
-- ANTES DA 0043: ela apaga a autoavaliacao e as observacoes de skill.
-- `scripts/exportar-antes-da-0043.sql` e CONVENIENCIA e nao condicao -- ao
-- contrario do da 0034, estas tabelas a gestao ja lia.
-- ---------------------------------------------------------------------------
select
  migration,
  case when ok then 'ok' else 'FALTA' end as situacao,
  item
from (
  select v.migration, v.item,
    case v.tipo
      when 'tabela' then exists (
        select 1 from information_schema.tables t
         where t.table_schema = 'public' and t.table_name = v.nome)
      when 'sem_tabela' then not exists (
        select 1 from information_schema.tables t
         where t.table_schema = 'public' and t.table_name = v.nome)
      when 'coluna' then exists (
        select 1 from information_schema.columns c
         where c.table_schema = 'public'
           and c.table_name = split_part(v.nome, '.', 1)
           and c.column_name = split_part(v.nome, '.', 2))
      when 'sem_coluna' then not exists (
        select 1 from information_schema.columns c
         where c.table_schema = 'public'
           and c.table_name = split_part(v.nome, '.', 1)
           and c.column_name = split_part(v.nome, '.', 2))
      when 'funcao' then exists (
        select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = v.nome)
      when 'trigger' then exists (
        select 1 from pg_trigger g where g.tgname = v.nome)
      -- CONSTRAINT QUE NASCEU, e nao coluna que sumiu: a 0095 apaga
      -- `finance_categories.tipo` e troca a unicidade `(nome, tipo)` pela de
      -- `(nome)`. `sem_coluna` responderia a mesma coisa e e marcador por
      -- AUSENCIA, que a 0090 mostrou envelhecer mal; a constraint nova nao
      -- existe em banco nenhum antes desta migration. `tabela|nome`.
      when 'constraint' then exists (
        select 1 from pg_constraint k
         where k.conrelid = ('public.' || split_part(v.nome, '|', 1))::regclass
           and k.conname = split_part(v.nome, '|', 2))
      -- GRANT QUE FOI TIRADO, e nao objeto que nasceu: a 0071 nao cria nada --
      -- ela REVOGA `execute`. Sem este tipo a unica pergunta possivel seria
      -- "a funcao existe?", e ela existe desde a 0028. `papel|assinatura`.
      --
      -- `has_function_privilege` respeita heranca de papel, que e exatamente a
      -- pergunta: `service_role` nao e membro de `authenticated` no Supabase,
      -- e foi por isso que o grant da 0040 nao alcancava o cron.
      --
      -- O `to_regrole` e a guarda: num Postgres sem os papeis do Supabase a
      -- funcao ESTOURA, e um erro aqui derrubaria a consulta inteira -- as
      -- trinta e duas linhas de um script cujo trabalho e responder uma.
      when 'sem_execute' then
        to_regrole(split_part(v.nome, '|', 1)) is null
        or not has_function_privilege(
             split_part(v.nome, '|', 1), split_part(v.nome, '|', 2), 'execute')
      when 'feriado' then exists (
        select 1 from public.holidays h where h.data = v.nome::date)
      -- COMENTARIO DE COLUNA, e a 0136 e a primeira migration do produto que
      -- nao cria NADA: ela move conteudo entre duas colunas que ja existem e
      -- carimba sete como mortas. Nenhum dos tipos acima responde por ela --
      -- nao nasce tabela, coluna, funcao, trigger, policy nem valor de enum,
      -- e o `update` da conversao depende de haver campanha com briefing
      -- escrito, entao um marcador nele responderia FALTA para sempre num
      -- banco limpo. `tabela|coluna|trecho`.
      --
      -- A 0109 recusa marcador por PROSA, e a objecao e boa: comentario e
      -- texto, e a proxima reescrita o apaga. Aqui ela e aceita porque o
      -- unico jeito de apaga-lo e recolar a 0125 DEPOIS da 0136 -- colagem
      -- fora de ordem, que este produto ja viu --, e o estrago disso e barato
      -- e se conserta sozinho: o marcador diz FALTA, alguem recola a 0136, e
      -- ela e idempotente.
      when 'comentario' then exists (
        select 1 from pg_description d
          join pg_class k on k.oid = d.objoid
          join pg_namespace n on n.oid = k.relnamespace
          join pg_attribute a on a.attrelid = k.oid and a.attnum = d.objsubid
         where n.nspname = 'public'
           and k.relname = split_part(v.nome, '|', 1)
           and a.attname = split_part(v.nome, '|', 2)
           and d.description like '%' || split_part(v.nome, '|', 3) || '%')
      -- VALOR DE ENUM, e a 0109 e a primeira migration do produto que cria
      -- UM e mais nada. Nenhum dos tipos acima responde por ela: nao nasce
      -- tabela, coluna, funcao nem trigger -- e o `comment on type` que ela
      -- reescreve seria marcador por prosa, que ninguem le e que a proxima
      -- reescrita apaga. `tipo|valor`.
      when 'valor_de_enum' then exists (
        select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
          join pg_namespace n on n.oid = t.typnamespace
         where n.nspname = 'public'
           and t.typname = split_part(v.nome, '|', 1)
           and e.enumlabel = split_part(v.nome, '|', 2))
      -- ROTEIRO DE PEDIDO, e a 0148 e a primeira migration que mexe no
      -- CONTEUDO de um catalogo que a gestao edita na tela. Nenhum dos tipos
      -- acima responde por ela: as duas colunas dela nascem no PASSO 1 e no
      -- PASSO 2, e o que a colagem inteira produz e um `campos_json` com a
      -- opcao nova dentro -- entao o marcador do fim pergunta ao proprio
      -- catalogo. `nome|trecho`, e e PRESENCA e nao ausencia, que e a licao
      -- das cinco linhas quebradas do pacote da 3K.
      when 'roteiro' then exists (
        select 1 from public.request_types t
         where t.nome = split_part(v.nome, '|', 1)
           and t.campos_json::text like '%' || split_part(v.nome, '|', 2) || '%')
      -- Corpo de funcao, e nao ausencia de objeto: a 0029 nao cria nada, ela
      -- TIRA a pergunta de dentro de `pode_aprovar_subtarefa()`. Procurar um
      -- objeto que sumiu diria "ok" tambem para um banco que nunca teve a
      -- 0026 -- o trecho no corpo distingue os tres estados.
      -- O ESPELHO DO `sem_no_corpo`: a migration que ACRESCENTA um trecho a
      -- uma funcao que ja existia. Sem ele, a unica pergunta possivel seria
      -- "a funcao existe?" -- e ela existe desde muito antes.
      when 'no_corpo' then exists (
        select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.proname = split_part(v.nome, '|', 1)
           and p.prosrc like '%' || split_part(v.nome, '|', 2) || '%')
      -- POLICY QUE MUDOU DE REGRA, e nao policy que nasceu: a `campaigns_insert`
      -- existe desde a 0033 com outra pergunta dentro. O que se confere e o
      -- CORPO dela -- `tabela|policy|trecho`.
      when 'policy' then exists (
        select 1 from pg_policies pl
         where pl.schemaname = 'public'
           and pl.tablename = split_part(v.nome, '|', 1)
           and pl.policyname = split_part(v.nome, '|', 2)
           and coalesce(pl.with_check, pl.qual) like '%' || split_part(v.nome, '|', 3) || '%')
      -- POLICY FORA DO SCHEMA `public`. A 0057 escreve em
      -- `realtime.messages`, que e do Supabase -- o `policy` acima fecha em
      -- `schemaname = 'public'` e responderia FALTA para sempre.
      -- `schema|tabela|policy`.
      when 'policy_fora' then exists (
        select 1 from pg_policies pl
         where pl.schemaname = split_part(v.nome, '|', 1)
           and pl.tablename  = split_part(v.nome, '|', 2)
           and pl.policyname = split_part(v.nome, '|', 3))
      -- FUNCAO QUE FOI APAGADA. A 0116 nao cria objeto nenhum: ela tira uma
      -- trava, encolhe um `returns table` e apaga `parcelas_concedidas()`.
      -- Nenhum dos tipos de presenca responde por ela, e `sem_no_corpo` num
      -- dos passos do meio diria `ok` sobre uma colagem que morreu antes do
      -- fim -- o `drop` e a ULTIMA coisa que o arquivo faz.
      --
      -- Marcador por ausencia envelhece quando alguem ACRESCENTA, que e a
      -- armadilha que a linha da 0060 pagou; aqui o risco e o menor da
      -- familia, porque o que teria de voltar e uma funcao com este nome
      -- exato, e devolve-la seria desfazer esta migration de proposito.
      -- `funcao`.
      when 'sem_funcao' then not exists (
        select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = v.nome)
      when 'sem_no_corpo' then not exists (
        select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.proname = split_part(v.nome, '|', 1)
           and p.prosrc like '%' || split_part(v.nome, '|', 2) || '%')
      -- TRECHO QUE SAIU DO CORPO DE UMA VIEW. A 0077 nao cria objeto nenhum --
      -- ela REESCREVE a `calendar_events` com duas origens a menos. Perguntar
      -- "a view existe?" responderia ok desde a 0055; o que distingue os dois
      -- estados e o texto dela nao citar mais a tabela que saiu.
      -- `view|trecho`.
      when 'sem_na_view' then not exists (
        select 1 from pg_views w
         where w.schemaname = 'public'
           and w.viewname = split_part(v.nome, '|', 1)
           and w.definition like '%' || split_part(v.nome, '|', 2) || '%')
    end as ok
  from (values
    -- SEM LINHA: 0026 - ela nao deixa rastro. A 0026 reescreveu
    -- `pode_aprovar_subtarefa()` para fazer tres perguntas, e a 0029
    -- reescreveu de novo tirando as tres. Num banco em dia nao sobra objeto
    -- nem trecho de corpo que diga se a 0026 passou por aqui, e a linha da
    -- 0029 logo abaixo ja cobre o estado final. Inventar uma checagem que
    -- responde "ok" sempre seria pior que a ausencia: ela afirmaria sem
    -- conferir. Quem estiver parado na 0025 le a 0027 dizendo FALTA e aplica
    -- da 0026 em diante, que e a ordem certa de qualquer jeito.
    ('0022', 'subtasks.parent_id',              'coluna',       'subtasks.parent_id'),
    ('0023', 'exigencia_aprovacao apagada',     'sem_coluna',   'tasks.exigencia_aprovacao'),
    ('0024', 'dias_do_pedido()',                'funcao',       'dias_do_pedido'),
    ('0025', 'tasks_volta_a_calcular',          'trigger',      'tasks_volta_a_calcular'),
    ('0027', 'subtasks.data_inicio',            'coluna',       'subtasks.data_inicio'),
    ('0028', 'tasks.publicada_em',              'coluna',       'tasks.publicada_em'),
    ('0029', 'trava de autoaprovacao fora',     'sem_no_corpo', 'pode_aprovar_subtarefa|responsavel_id'),
    ('0030', 'approval_rounds.content_id',      'coluna',       'approval_rounds.content_id'),
    ('0031', 'client_access_log',               'tabela',       'client_access_log'),
    ('0032', 'posts',                           'tabela',       'posts'),
    ('0033', 'campaigns',                       'tabela',       'campaigns'),
    ('0034', 'weekly_entries APAGADA',          'sem_tabela',   'weekly_entries'),
    ('0035', 'carga_do_dia()',                  'funcao',       'carga_do_dia'),
    ('0036', 'demandas_do_workflow()',          'funcao',       'demandas_do_workflow'),
    ('0037', 'hr_requests.origem',              'coluna',       'hr_requests.origem'),
    ('0038', 'Natal de 2030 na tabela',         'feriado',      '2030-12-25'),
    ('0039', 'ciclos_de_descanso()',            'funcao',       'ciclos_de_descanso'),
    ('0040', 'task_recurrences',                'tabela',       'task_recurrences'),
    ('0041', 'responsavel padrao da regra',     'no_corpo',     'gerar_ocorrencia|responsavel_padrao'),
    ('0042', 'posts.midia',                     'coluna',       'posts.midia'),
    ('0043', 'user_skills APAGADA',             'sem_tabela',   'user_skills'),
    ('0044', 'abrir_mes_de_social()',           'funcao',       'abrir_mes_de_social'),
    -- SEM LINHA: 0045 - a tabela que ela cria nao existe mais. A 0045 criou
    -- `post_etapas`, a corrente de cada post, e a 0088 a APAGOU ao colapsar a
    -- corrente para uma fase por mes. Num banco em dia nao sobra objeto que
    -- diga se a 0045 passou por aqui.
    --
    -- Quem responde por ela e a 0088: um banco que tem `post_etapa_progresso`
    -- passou pela 0045 no caminho -- as migrations se aplicam em ordem, e a
    -- 0088 nao roda sem a tabela que ela apaga.
    ('0046', 'post_referencias',                'tabela',       'post_referencias'),
    ('0047', 'tenho_etapa_no_post()',           'funcao',       'tenho_etapa_no_post'),
    ('0048', 'post_versions.removeu_arquivos',  'coluna',       'post_versions.removeu_arquivos'),
    ('0049', 'home_summary()',                  'funcao',       'home_summary'),
    ('0050', 'campaigns.capa_url',              'coluna',       'campaigns.capa_url'),
    ('0051', 'abrir_campanha()',                'funcao',       'abrir_campanha'),
    -- A 0052 e a unica das seis que nao cria objeto: ela devolve o bloco de
    -- carimbos que a 0030 perdeu. Procurar uma funcao diria "ok" para um banco
    -- que nunca a aplicou -- o trecho no corpo e o que distingue.
    ('0052', 'carimbos de data de volta',       'no_corpo',     'validar_transicao_de_subtarefa|concluida_em'),
    ('0053', 'deliverable_versions.arquivos',   'coluna',       'deliverable_versions.arquivos'),
    ('0054', 'campaigns_insert e atendimento',  'policy',       'campaigns|campaigns_insert|is_atendimento'),
    -- A 0055 e a que faltava nesta lista, e a falta apareceu do pior jeito:
    -- o /painel/calendario devolvia erro de servidor e ESTE script respondia
    -- "ok" em todas as linhas, porque a ultima que ele conhecia era a 0054.
    -- Um script cujo trabalho inteiro e dizer qual migration falta nao pode
    -- ficar para tras da pasta em silencio: quem o rodasse concluiria que o
    -- banco estava em dia e iria procurar o problema no codigo.
    -- Hoje quem confere a lista e o `npm run check:migrations`, no CI.
    ('0055', 'view calendar_events',            'tabela',       'calendar_events'),
    ('0056', 'rate_limits',                     'tabela',       'rate_limits'),
    ('0057', 'equipe_ouve_o_canal',            'policy_fora',  'realtime|messages|equipe_ouve_o_canal'),
    ('0058', 'audit_log',                       'tabela',       'audit_log'),
    -- SEM LINHA: 0059 - as DUAS coisas que ela deixa foram desfeitas depois.
    -- Ela criou `post_etapas.prazo_offset_dias` (a 0083 apagou a coluna) e a
    -- oitava origem da `calendar_events` (a 0088 tirou). A linha antiga
    -- procurava a coluna e dizia FALTA para sempre.
    --
    -- Quem responde por ela e a 0083, logo abaixo, que confere a AUSENCIA do
    -- offset -- e um banco so chega la depois de passar pela 0059.
    -- A 0060 TIRA UMA TRAVA, entao a checagem e pela AUSENCIA -- a mesma
    -- forma da 0029, que tambem desfez uma. Um banco parado na 0059 ainda tem
    -- a frase no corpo de `validar_nova_rodada` e diz FALTA; depois de
    -- aplicada, nao tem.
    -- SEM LINHA: 0060 - o corpo que ela deixou foi reescrito pela 0090, e a
    -- frase VOLTOU com outra razao. A 0060 tirou "ninguem envia ao cliente a
    -- propria entrega" porque `is_gestor()` acima ja barrava todo colaborador
    -- -- ela nao alcancava ninguem. A 0090 abriu o envio para o Atendimento, e
    -- com isso a pergunta passou a alcancar exatamente uma pessoa: o
    -- colaborador do Atendimento que produziu a peca. A regra do usuario
    -- continua inteira; o marcador e que deixou de marcar.
    --
    -- E ESTE FOI O ACHADO MAIS CARO DOS CINCO. As outras quatro linhas
    -- quebradas apontavam para objeto apagado -- erro obvio quando se olha.
    -- Esta apontava para a AUSENCIA de um texto, e o texto voltou: o script
    -- dizia FALTA num banco em dia, e quem o consultasse concluiria que a
    -- 0060 nao foi aplicada e a recolaria.
    ('0061', 'tasks.social_do_mes',             'coluna',       'tasks.social_do_mes'),
    -- A 0062 ACRESCENTA UMA GUARDA dentro de uma funcao que ja existia desde a
    -- 0011, entao nao ha objeto novo a procurar: a checagem e pelo TRECHO no
    -- corpo. Um banco parado na 0061 tem a funcao e nao tem a linha -- e a
    -- consequencia de nao ter e o cliente sem conseguir aprovar nada nas
    -- empresas sem responsavel de atendimento.
    ('0062', 'notificar sem ninguem a avisar',  'no_corpo',     'notificar|p_user_id is null'),
    ('0063', 'clients.capa_url',                'coluna',       'clients.capa_url'),
    -- A 0064 CRIA DUAS TABELAS, e a que se confere e a das FUNCOES: a outra
    -- (`client_flow_defaults`) guarda tres colunas, e um banco pode ter a
    -- primeira sem a segunda se alguem aplicar o arquivo pela metade. A de
    -- funcoes e a que faz o workflow global servir todos os clientes, entao e
    -- ela que responde "o resolvedor esta de pe?".
    ('0064', 'client_function_defaults',        'tabela',       'client_function_defaults'),
    ('0065', 'team_invoices',                 'tabela',       'team_invoices'),
    ('0066', 'invoice_requests',              'tabela',       'invoice_requests'),
    -- A 0067 NAO CRIA TABELA, COLUNA NEM FUNCAO: ela cria um bucket e tres
    -- policies em `storage.objects`, que e schema do Supabase. `policy_fora`
    -- existe desde a 0057 exatamente para este caso -- o `policy` normal fecha
    -- em `schemaname = 'public'` e responderia FALTA para sempre.
    ('0067', 'bucket das capas do feed',      'policy_fora',  'storage|objects|capas: a equipe le'),
    -- A 0068 cria quatro tabelas; a que responde por ela e a do PEDIDO, e
    -- nao `request_types`: aquela tem `create table if not exists` e sobrevive
    -- a uma aplicacao pela metade, enquanto `client_requests` e a que as
    -- outras tres referenciam -- sem ela, nada do modulo esta de pe.
    ('0068', 'client_requests',               'tabela',       'client_requests'),
    -- A 0069 cria quatro tabelas, e quem responde por ela e `asset_loans`, nao
    -- `assets`: o catalogo sozinho e um cadastro sem uso, e o emprestimo e o
    -- que faz o modulo existir. Toda funcao e todo trigger da migration passam
    -- por ele.
    ('0069', 'asset_loans',                   'tabela',       'asset_loans'),
    -- A 0070 acrescenta quatro colunas a `assets`, e a que responde por ela e
    -- `placa_de_video`: as outras tres tem nome que alguem pode ter criado a
    -- mao num banco antigo, e esta e a unica que so existe por causa desta
    -- migration.
    ('0070', 'assets.placa_de_video',        'coluna',       'assets.placa_de_video'),
    -- A 0071 NAO CRIA NADA. O que ela faz e tirar de `anon` o `execute` de uma
    -- funcao `security definer` que APAGA rascunho -- o furo que a 0028 deixou
    -- aberto sem querer. E essa a linha que se confere, e nao o grant do cron:
    -- sem o grant a rotina falha com barulho, no log do Actions; sem o revoke
    -- nada falha nunca, e e por isso que ele durou.
    ('0071', 'anon sem execute em limpar_rascunhos_abandonados', 'sem_execute',
             'anon|public.limpar_rascunhos_abandonados()'),
    -- A 0072 cria UMA funcao, e e ela que as duas faixas do produto consultam
    -- para dizer se a geracao roda de madrugada. `funcao` e nao `sem_execute`:
    -- aqui o que nasce e o objeto, e a 0071 ja cobre o lado do revoke.
    ('0072', 'rotinas_agendadas()',        'funcao',       'rotinas_agendadas'),
    -- A 0073 cria DUAS funcoes, e a linha aponta para `busca_global` e nao para
    -- `sem_acento`: a segunda e o ajudante da primeira, e um banco que tem uma
    -- sem a outra nao existe -- as duas nascem no mesmo arquivo. Apontar para a
    -- que a tela chama e o que faz a resposta ser util: sem ela, a topbar
    -- devolve "Could not find the function".
    ('0073', 'busca_global()',             'funcao',       'busca_global'),
    -- A 0074 reescreve tres funcoes que ja existiam e cria UMA, e a linha
    -- aponta para a nova. As reescritas nao servem: `ciclos_de_descanso` existe
    -- desde a 0039 com o `+ 1` dentro, entao um banco parado la responderia
    -- "ok" com a regra antiga valendo -- que e exatamente o modo de falha que o
    -- cabecalho deste arquivo descreve. `proximo_descanso_em` so a 0074 cria.
    ('0074', 'proximo_descanso_em()',      'funcao',       'proximo_descanso_em'),
    -- A 0075 cria quatro tabelas e cinco funcoes, e a linha aponta para a
    -- tabela do relatorio: ela e a unica coisa do modulo que nao existe de
    -- forma nenhuma antes dele. `feedback_metricas` serviria igual; a tabela e
    -- mais barata de conferir e e o que a tela le.
    ('0075', 'feedback_reports',           'tabela',       'feedback_reports'),
    -- A 0076 acrescenta DUAS colunas e cria UMA funcao, e a linha aponta para
    -- a funcao: as duas colunas tem `default`, entao um banco parado antes
    -- dela responde as consultas antigas sem erro nenhum -- e a corrente
    -- continuaria com um portao so, calada. `porta_do_cliente_no_post` e o que
    -- `posts_corrente_do_cliente` passou a chamar: sem ela a decisao do
    -- cliente estoura com "function does not exist", que e o sintoma que se
    -- vai investigar.
    ('0076', 'porta_do_cliente_no_post()', 'funcao',       'porta_do_cliente_no_post'),
    -- A 0077 nao cria nada: ela tira DUAS origens da `calendar_events`.
    --
    -- O MARCADOR ERA `subtasks` NO TEXTO DA VIEW, e ele virou mentira na 0090:
    -- aquela migration devolveu a fase do mes de social como origem, e a fase
    -- E uma subtarefa -- entao a view voltou a citar a tabela e esta linha
    -- passou a dizer FALTA num banco em dia. Foi o `aplicar-no-supabase.sql`
    -- do Sprint 3K que mostrou, rodando contra um banco parado na 0080 e
    -- terminando com duas linhas vermelhas.
    --
    -- Hoje o marcador e o TIPO da origem que saiu: `'demanda'` nao aparece no
    -- texto de nenhuma das seis, e nenhuma migration posterior tem motivo para
    -- devolve-lo -- a decisao do usuario foi que a demanda vive so em Minhas
    -- Tasks.
    ('0077', 'demanda fora do calendario', 'sem_na_view',
             'calendar_events|''demanda'''),
    -- A 0078 cria DOIS triggers em `campaigns`, e a linha aponta para o que
    -- protege as colunas: sem ele a tela de editar campanha existe e qualquer
    -- colaborador troca o periodo combinado com o cliente -- que e o pior dos
    -- dois estados, porque a tela passa a oferecer o que o banco aceita.
    ('0078', 'campaigns_protege_colunas',  'trigger',      'campaigns_protege_colunas'),
    -- A 0079 cria DOIS objetos, e a linha aponta para o trigger e nao para a
    -- funcao `avisa_aprovador_da_conta()`, que existe desde a 0064 e
    -- responderia ok num banco parado la.
    ('0079', 'approval_rounds_devolve_o_entregavel', 'trigger',
             'approval_rounds_devolve_o_entregavel'),
    -- A 0080 aponta para o espelho, e nao para `campanha_da_task()`: sem o
    -- trigger a etapa acrescentada na demanda nao vira peca, que e o estado
    -- em que a campanha perde item em silencio.
    ('0080', 'subtasks_espelha_no_entregavel', 'trigger',
             'subtasks_espelha_no_entregavel'),
    -- A 0081 reescreve `carga_do_dia()` e cria `disponibilidade()`. A linha
    -- aponta para a NOVA: `carga_do_dia` existe desde a 0035 e responderia ok
    -- num banco parado la, com a conta antiga.
    ('0081', 'disponibilidade()', 'funcao', 'disponibilidade'),
    -- A 0082 aponta para a coluna NOVA e nao para a ausencia da antiga:
    -- `sem_coluna posts.plataforma` responderia ok num banco que nunca teve a
    -- tabela, e a pergunta aqui e se a lista de redes ja existe.
    ('0082', 'posts.plataformas',          'coluna',       'posts.plataformas'),
    -- A 0083 aponta para a AUSENCIA do offset, porque e isso que ela faz: a
    -- coluna `prazo` existe desde a 0045 e responderia ok num banco parado la,
    -- com a corrente ainda andando atras da data de cada post.
    ('0083', 'post_etapas sem prazo_offset_dias', 'sem_coluna',
             'post_etapas.prazo_offset_dias'),
    -- SEM LINHA: 0084 - a tabela que ela alterou nao existe mais. A 0084
    -- acrescentou `data_inicio` a `post_etapas`, e a 0088 APAGOU a tabela
    -- inteira ao colapsar a corrente para uma fase por mes. Num banco em dia
    -- nao sobra coluna nem objeto que diga se a 0084 passou por aqui, e a
    -- linha antiga (`coluna post_etapas.data_inicio`) dizia FALTA para
    -- sempre -- exatamente o erro que esta lista existe para nao cometer.
    --
    -- Quem responde por ela e a 0088, logo abaixo: um banco que tem
    -- `post_etapa_progresso` passou pela 0084 no caminho.
    --
    -- E ela e a segunda isencao do arquivo, ao lado da 0026. As duas tem a
    -- mesma forma -- uma migration desfeita por outra depois --, e as duas
    -- sao DECLARADAS aqui: esquecer nao e decisao.
    -- A 0085 reescreve `saldo_de_ferias()` e cria `descanso_usado_no_ciclo()`.
    -- A linha NAO pode apontar para o saldo: ele existe desde a 0011 e
    -- responderia ok num banco parado la, com a conta acumulativa.
    --
    -- E ELA APONTAVA PARA `descanso_usado_no_ciclo`, QUE A 0085 CRIA NO PASSO
    -- 1 -- e esse marcador mentiu, do jeito mais caro que um marcador deste
    -- arquivo pode mentir. O que a tela do saldo chama e
    -- `descanso_do_ciclo()`, que a 0085 recria no PASSO 6, depois de um `drop
    -- function if exists`. Uma colagem que morre entre os dois passos deixa o
    -- banco com a funcao do PASSO 1 de pe e **sem `descanso_do_ciclo` nenhuma**
    -- -- e o marcador dizia `ok`.
    --
    -- O custo foi um relato do usuario: a faixa do Day Off dizia *"voce tem 15
    -- de 15 dias disponiveis"* para quem tinha day off aprovado. A RPC
    -- recusava, `descansoDoCiclo` devolvia nulo, e a tela preenchia um ciclo
    -- cheio -- os dois lados consertados no mesmo commit. O marcador e a
    -- terceira metade: sem ele, quem fosse procurar a causa leria `ok` aqui.
    --
    -- Entao ele aponta para a ULTIMA coisa que a migration cria, e por
    -- PRESENCA e nao por ausencia (a licao da 0090): o corpo de
    -- `descanso_do_ciclo` chamando `descanso_usado_no_ciclo`. A versao da 0074
    -- nao tem como citar uma funcao que ainda nao existia, e um banco sem a
    -- funcao responde FALTA em vez de estourar.
    ('0085', 'descanso_do_ciclo() ja le o usado do ciclo', 'no_corpo',
             'descanso_do_ciclo|descanso_usado_no_ciclo'),
    -- A 0086 liga o mes de social a demanda dele nos dois sentidos. A linha
    -- aponta para a funcao que apaga os dois juntos: `arquivada_em` tambem
    -- serviria, mas uma coluna nao prova que o TRIGGER esta de pe, e e ele a
    -- trava.
    ('0086', 'apagar_mes_de_social()', 'funcao', 'apagar_mes_de_social'),
    -- A 0087 torna a corrente do social editavel. A linha aponta para a
    -- TABELA dos elos e nao para `social_flows`: o fluxo sem corrente nao
    -- abre mes nenhum, e e `social_flow_steps` que o PASSO 7 le em
    -- `montar_etapas_do_post`.
    ('0087', 'social_flow_steps',        'tabela',       'social_flow_steps'),
    -- A 0088 colapsa a corrente do social: uma etapa por MES em vez de uma
    -- corrente por post. A linha aponta para `post_etapa_progresso` e nao
    -- para `subtasks.social_papel`: a coluna nasce facil e a tabela e o que
    -- prova que o modelo novo esta de pe -- um banco com a coluna e sem a
    -- tabela nao tem onde guardar o "12 de 18".
    ('0088', 'post_etapa_progresso',     'tabela',       'post_etapa_progresso'),
    -- A 0089 tira as duas pontas de data do FLUXO: ele e a sequencia de acoes,
    -- e a data e do mes. A linha e `sem_coluna` porque esta migration nao cria
    -- objeto nenhum -- ela APAGA, e reescreve tres funcoes. A coluna que sumiu
    -- e a pergunta certa: `etapas_do_fluxo()` existe desde a 0087 e responderia
    -- ok num banco parado la.
    ('0089', 'social_flow_steps.comeca_dias_antes saiu', 'sem_coluna',
             'social_flow_steps.comeca_dias_antes'),
    ('0090', 'social_lotes (o envio e do mes)', 'tabela', 'social_lotes'),
    ('0091', 'mes_de_social_do_portal()', 'funcao', 'mes_de_social_do_portal'),
    -- A 0092 da UM NOME a cada acao do fluxo de aprovacao, e ela nao cria
    -- objeto nenhum: reescreve `validar_transicao_de_subtarefa` com as duas
    -- DICAS nomeando "Pedir aval interno". Entao a linha e `no_corpo` -- a
    -- funcao existe desde a 0007 e responderia ok num banco parado la, que e
    -- exatamente o estado que esta linha tem que acusar.
    ('0092', 'a dica nomeia Pedir aval interno', 'no_corpo',
             'validar_transicao_de_subtarefa|Pedir aval interno'),
    -- A 0093 faz a caixinha fechar a fase do mes de social, e a fase nao se
    -- fechar por fora. A linha aponta para a funcao do PASSO 1 e nao para a
    -- do PASSO 2: as duas nascem juntas, e esta e a que tem o nome que nao
    -- existia antes -- `post_etapa_progresso_reabre`, que ela substitui, some
    -- na mesma migration.
    ('0093', 'fase_acompanha_as_caixinhas()', 'funcao', 'fase_acompanha_as_caixinhas'),
    -- A 0094 TIRA a recusa do mes de social com peca ja no cliente, das tres
    -- portas. Ela nao cria objeto nenhum, e a linha PODIA ser por ausencia
    -- (`sem_no_corpo` com a frase da recusa) -- e marcador por ausencia e
    -- justamente o que a 0090 mostrou envelhecer mal: a linha da 0060 passou
    -- a dizer FALTA num banco em dia porque outra migration devolveu a frase
    -- com outra razao.
    --
    -- Entao ela aponta para o que NASCEU: o `raise notice` que substituiu a
    -- recusa. Num banco parado na 0093 a funcao existe e nao tem essa frase,
    -- que e exatamente o estado que esta linha precisa acusar.
    ('0094', 'o mes de social se apaga mesmo com peca no cliente', 'no_corpo',
             'tasks_apaga_o_social|Mês de social apagado com'),
    -- A 0095 TIRA a receita do Financeiro: `contracts`, `finance_entries.tipo`,
    -- `finance_categories.tipo`, os dois enums e `rentabilidade_do_periodo()`.
    --
    -- A linha podia ser por AUSENCIA (`sem_coluna`), e marcador por ausencia e
    -- justamente o que a 0090 mostrou envelhecer mal. Entao ela aponta para o
    -- que NASCEU: a constraint `finance_categories_nome_key`, que substituiu a
    -- `(nome, tipo)` e nao existe em banco nenhum antes desta migration.
    --
    -- E ela NAO aponta para `nota_paga_vira_despesa()`, que a 0095 reescreve:
    -- aquela funcao existe desde a 0065 e responderia ok num banco parado la,
    -- que e exatamente o estado que esta linha tem que acusar.
    ('0095', 'finance_categories_nome_key (a receita saiu)', 'constraint',
             'finance_categories|finance_categories_nome_key'),
    -- A 0096 refaz o Full Academy em playbook, e-book e curso. A linha aponta
    -- para `academy_anotacoes`, que e a tabela que NASCE -- e nao para
    -- `academy_items`, que tambem nasce: num banco onde alguem tenha aplicado
    -- so metade do arquivo, a anotacao e a ultima coisa que entra antes da
    -- conversao do modelo antigo, entao ela e a que distingue "aplicou" de
    -- "aplicou pela metade".
    ('0096', 'academy_anotacoes (a anotacao fora do progresso)', 'tabela',
             'academy_anotacoes'),
    ('0096', 'academy_tracks saiu (o modelo antigo foi convertido)', 'sem_tabela',
             'academy_tracks'),
    -- A 0097 conserta as DUAS funcoes que a 0096 deixou lendo tabela apagada.
    -- As linhas sao `no_corpo` e nao `sem_no_corpo`: marcador por AUSENCIA e o
    -- que a 0090 mostrou envelhecer mal, e aqui a ausencia seria frageil de um
    -- jeito a mais -- o corpo novo CITA `academy_tracks` num comentario, para
    -- explicar o conserto, entao um marcador por ausencia responderia FALTA
    -- num banco em dia.
    ('0097', 'busca_global le academy_items (a 0096 quebrou a busca inteira)',
             'no_corpo', 'busca_global|public.academy_items'),
    ('0097', 'feedback_metricas le academy_progresso', 'no_corpo',
             'feedback_metricas|public.academy_progresso'),
    -- AS DUAS METADES ESTAVAM TROCADAS AQUI, e a linha dizia `ok` em todo
    -- banco: `sem_execute` le `papel|funcao`, e `to_regrole('academy_vencidos')`
    -- devolve null -- o `or` da guarda curto-circuita e a condicao vira
    -- verdadeira. Quer dizer que o PASSO 3 da 0097, que e o revoke que tirou
    -- aquela funcao do alcance da chave anon, nunca foi conferido por este
    -- script. Medido contra um Postgres de verdade, e e a 0134 e a 0143 pela
    -- terceira vez: `check:migrations` confere que a linha EXISTE, nunca que
    -- ela responde alguma coisa.
    ('0097', 'academy_vencidos fora do alcance de authenticated', 'sem_execute',
             'authenticated|public.academy_vencidos()'),
    -- A 0098 liga o sino nos dois lados: quatro gatilhos, nenhuma tabela e
    -- nenhuma coluna nova. A linha aponta para a funcao do PRIMEIRO deles --
    -- o aviso ao cliente --, e nao para a do comentario, que e o ultimo: num
    -- banco onde alguem tenha colado so metade do arquivo, a resposta certa e
    -- FALTA, e a primeira funcao e a unica que nao distingue "aplicou" de
    -- "aplicou pela metade" para o lado errado.
    ('0098', 'approval_rounds_avisa_o_cliente()', 'funcao',
             'approval_rounds_avisa_o_cliente'),
    -- A 0099 faz a caixinha da entrega fechar no ENVIO. A linha aponta para
    -- `entrega_fecha_no_envio()`, que e a funcao que NASCE -- e nao para o
    -- corpo das duas que ela reescreve (`posts_corrente_do_cliente` e
    -- `post_etapa_progresso_regras`), que existem desde a 0045 e a 0088 e
    -- responderiam ok num banco parado la.
    ('0099', 'entrega_fecha_no_envio()', 'funcao', 'entrega_fecha_no_envio'),
    -- A 0100 reshapeia `meses_de_social_do_portal()` para o bloco da tela
    -- inicial do portal. A linha e `no_corpo` e aponta para `esperando`, que e
    -- a coluna que NASCE: a funcao existe desde a 0091, entao um marcador
    -- `funcao` responderia ok num banco parado la -- que e exatamente o estado
    -- que esta linha tem de acusar.
    ('0100', 'meses_de_social_do_portal devolve a demanda e o que espera',
             'no_corpo', 'meses_de_social_do_portal|filter ('),
    -- A 0101 cria o tour de primeiro acesso: o enum, `tour_progresso`, o
    -- trigger das duas datas, as tres policies e o acompanhamento da gestao.
    --
    -- A linha aponta para `tour_acompanhamento()`, que e a ULTIMA coisa que o
    -- arquivo cria, e nao para a tabela, que e a segunda: num banco onde
    -- alguem tenha colado so o comeco, a resposta certa e FALTA -- e um
    -- marcador na tabela responderia ok sobre um banco sem trigger, sem RLS e
    -- sem a funcao que a tela de gestao chama.
    ('0101', 'tour_acompanhamento()', 'funcao', 'tour_acompanhamento'),
    -- A 0102 traz o e-book interativo: o enum do formato, as quatro colunas de
    -- versao em `academy_arquivos`, os capitulos, o progresso por capitulo e os
    -- checklists.
    --
    -- A linha aponta para `academy_ebook_checklists`, que e a ULTIMA tabela que
    -- o arquivo cria -- e nao para `academy_ebook_capitulos`, que e a segunda:
    -- num banco onde alguem colou so o comeco, a resposta certa e FALTA, e um
    -- marcador nos capitulos responderia ok sobre um banco sem o progresso por
    -- capitulo e sem os indices que o protegem.
    ('0102', 'academy_ebook_checklists', 'tabela', 'academy_ebook_checklists'),
    -- A 0103 faz todo o Atendimento ser avisado de um pedido novo, com a
    -- gestao ativa como fallback quando a agencia nao tem ninguem no
    -- Atendimento.
    --
    -- A linha aponta para `quem_atende()`, que e a funcao que NASCE -- e nao
    -- para o corpo das duas que ela reescreve
    -- (`client_requests_avisa_atendimento` e `request_messages_avisa`), que
    -- existem desde a 0068 e responderiam ok num banco parado la, que e
    -- exatamente o estado que esta linha tem de acusar.
    ('0103', 'quem_atende()', 'funcao', 'quem_atende'),
    -- A 0104 troca os indices unicos PARCIAIS do progresso e da anotacao do
    -- Academy por constraints `unique nulls not distinct`, que e o que o
    -- `on_conflict` do PostgREST tem como inferir: sem ela as seis actions que
    -- fazem `upsert` morrem com "there is no unique or exclusion constraint
    -- matching the ON CONFLICT specification", que foi o relato do usuario.
    --
    -- A linha aponta para a constraint de `academy_anotacoes`, que e a ULTIMA
    -- que o arquivo cria, e nao para a de `academy_progresso`, que e a
    -- primeira: num banco onde alguem colou so o PASSO 1, a resposta certa e
    -- FALTA -- e um marcador no progresso responderia ok sobre um banco em que
    -- salvar anotacao continua recusado.
    ('0104', 'academy_anotacoes_alvo_unico', 'constraint',
             'academy_anotacoes|academy_anotacoes_alvo_unico'),
    -- A 0105 nao cria nada: ela deixa a `calendar_events` com UMA origem, o
    -- evento. E o mesmo caso da 0077, com o mesmo tipo de marcador -- perguntar
    -- "a view existe?" responderia ok desde a 0055.
    --
    -- O TRECHO E `'ausencia'`, que e o `tipo` que a camada do Full Days
    -- escrevia, e a escolha e a da 0077 letra por letra: ela aponta para o
    -- literal da origem, e nao para o nome da TABELA. `hr_requests` serviria
    -- hoje e e o marcador que envelhece -- a 0077 apontava para `subtasks` e
    -- virou mentira na 0090, quando a fase do mes voltou e a view passou a ler
    -- aquela tabela de novo.
    --
    -- Nenhuma migration posterior tem motivo para devolver este literal: a
    -- decisao do usuario foi que a ausencia e lancada e lida no Full Days.
    ('0105', 'ausencia fora do calendario', 'sem_na_view',
             'calendar_events|''ausencia'''),
    -- A LINHA NAO APONTA PARA A COLUNA, e e de proposito. A 0106 acrescenta
    -- `hr_requests.motivo_cancelamento` no PASSO 1 e reescreve
    -- `cancelar_solicitacao` no PASSO 2 -- um marcador na coluna responderia
    -- ok num banco onde alguem colou so o primeiro, e e justamente o segundo
    -- que o produto precisa: sem ele o botao novo leva
    -- "function public.cancelar_solicitacao(p_request_id, p_motivo) does not
    -- exist", que foi a classe de erro que a 0039 custou ao usuario.
    --
    -- E `no_corpo` e nao `funcao`: a de UM argumento existe desde a 0011, e
    -- perguntar pelo nome responderia ok desde entao. O trecho e a limpeza da
    -- matriz, que a versao antiga nao fazia -- ele distingue os tres estados
    -- (a antiga de pe, a nova aplicada, nenhuma).
    ('0106', 'cancelar_solicitacao apaga a matriz', 'no_corpo',
             'cancelar_solicitacao|delete from public.team_presence'),
    -- O MARCADOR APONTA PARA O TITULO DO SINO, que esta no PASSO 3 -- o
    -- ULTIMO dos quatro. Um marcador numa das seis recusas do PASSO 1
    -- responderia ok num banco onde alguem colou so o comeco, e o que fica
    -- para tras ali e o que a pessoa ve mais: o sino chega a cada periodo
    -- combinado. E ele e por PRESENCA e nao por ausencia da frase antiga: um
    -- marcador por ausencia quebra no dia em que alguem acrescenta uma frase
    -- nova com a palavra velha dentro, que foi o que a linha da 0060 custou.
    ('0107', 'o sino diz "Day off combinado"', 'no_corpo',
             'decidir_solicitacao|then ''Day off'''),
    -- A 0108 aponta para o PASSO 3, que e o ultimo: num banco onde alguem
    -- colou so a coluna e os gatilhos, a resposta certa e FALTA. E ela e por
    -- PRESENCA e nao por ausencia -- marcador por ausencia envelhece quando
    -- alguem ACRESCENTA, e acrescentar e o que as migrations fazem (foi assim
    -- que a linha da 0060 passou a mentir quando a 0090 devolveu a frase).
    ('0108', 'a resolucao do workflow devolve parent_ordem', 'no_corpo',
             'etapas_resolvidas_do_workflow|parent_ordem'),
    -- A 0109 cria UM valor de enum e mais nada: "Eventos Fullers" no
    -- calendario. Sem ela o seletor de tipo oferece a categoria e o `insert`
    -- recusa com um erro sobre enum -- a tela prometendo o que o banco nao
    -- aceita, que e o par que `check:tipos` existe para pegar um andar acima.
    ('0109', 'o tipo de evento "Eventos Fullers"', 'valor_de_enum',
             'evento_tipo|evento_fullers'),
    -- A 0110 estreita a LEITURA das solicitacoes para `is_atendimento()`, e o
    -- marcador mede o CORPO da policy: ela existe desde a 0068 com
    -- `is_staff()` dentro, entao perguntar "a policy existe?" responderia ok
    -- num banco que nunca viu esta migration. Ela e a ULTIMA coisa que o
    -- arquivo muda -- o bucket vem antes de proposito, porque aquele passo e
    -- pulado inteiro onde `storage.objects` nao existe, e marcador num passo
    -- que metade dos ambientes nao executa e marcador que mente.
    ('0110', 'a leitura das solicitacoes e do atendimento', 'policy',
             'client_requests|client_requests_select|is_atendimento'),
    -- A 0111 cria UMA funcao e mais nada: `pecas_programadas()`, que e como o
    -- cliente passa a saber que a peca foi agendada na rede. Sem ela a tela
    -- do portal nao mostra o selo e NAO QUEBRA -- a leitura trata o erro na
    -- mao, porque derrubar o mes do cliente por causa de um selo seria trocar
    -- uma informacao a menos por uma falha total. E por isso que a falta dela
    -- nao aparece como erro em lugar nenhum, e e por isso que ela tem linha
    -- aqui.
    --
    -- O marcador e `funcao` e nao `sem_execute`: aquele tipo chama
    -- `has_function_privilege`, que ESTOURA quando a funcao nao existe -- e um
    -- erro aqui derrubaria a consulta inteira, que e o trabalho que o
    -- `to_regrole` da 0071 ja protege para uma funcao que ja existia. *O vao
    -- que sobra, e ele fica dito:* uma colagem que morreu entre o `create` e o
    -- `revoke` responde ok com `anon` ainda alcancando a funcao. Quem fecha
    -- isso e o `select` de conferencia no fim da migration.
    ('0111', 'pecas_programadas() para o portal', 'funcao',
             'pecas_programadas')
,
    -- O MARCADOR E O TRIGGER E NAO A COLUNA, e a razao e a mesma da 0107: ele
    -- e a ULTIMA coisa que a migration cria. Uma colagem que morre entre o
    -- `alter table` e o `create trigger` deixa a coluna de pe e a trava fora,
    -- e um marcador na coluna responderia `ok` sobre um banco em que o cliente
    -- pendura o pedido dele na campanha de outra empresa.
    ('0112', 'client_requests_campanha_coerente', 'trigger',
             'client_requests_campanha_coerente'),
    -- A 0113 APONTA PARA O CORPO DE `gerar_ocorrencia`, que e o PASSO 5 e o
    -- ultimo. Um marcador na tabela de vinculo (PASSO 1) diria `ok` sobre o
    -- banco mais perigoso que esta migration cria: a tabela de pe, as chaves
    -- de `recurrence_runs` JA reescritas com a conta pelo PASSO 2, e a funcao
    -- ainda procurando a chave antiga -- a rotina da madrugada seguinte
    -- geraria de novo toda ocorrencia que ja aconteceu.
    --
    -- E ele e por PRESENCA, pela razao da 0108: marcador por ausencia
    -- envelhece no dia em que alguem ACRESCENTA, que e o que as migrations
    -- fazem -- foi assim que a linha da 0060 passou a mentir quando a 0090
    -- devolveu a frase que ela procurava.
    ('0113', 'gerar_ocorrencia gera por conta', 'no_corpo',
             'gerar_ocorrencia|contas_da_recorrencia'),
    -- A 0114 APONTA PARA O CORPO DE `disponibilidade_bruta`, que e o PASSO 4.
    -- Um marcador na tabela (PASSO 1) diria `ok` sobre o banco em que ela
    -- existe, ja convertida pelo PASSO 2, e a CARGA continua lendo a coluna --
    -- entao a segunda pessoa de uma etapa aparece na tela e nao ocupa dia
    -- nenhum. O numero sai baixo, plausivel, e errado.
    --
    -- O PASSO 5 vem depois, e um marcador nele seria mais estrito; ele nao foi
    -- escolhido porque `responsaveis_da_subtarefa` e lida pela TELA, e uma
    -- tela que nao carrega e um problema que se ve. A carga errada nao.
    ('0114', 'a carga le os dois responsaveis', 'no_corpo',
             'disponibilidade_bruta|subtask_responsaveis'),
    -- A 0115 cria UM valor de enum e mais nada, como a 0109: `link` em
    -- `academy_ebook_formato`. Sem ela a tela do montar oferece "Usar um
    -- link", a pessoa cola o endereco do Google Doc, e o `insert` recusa com
    -- um erro sobre enum -- a tela prometendo o que o banco nao aceita, que e
    -- exatamente o par do "Eventos Fullers" um modulo ao lado.
    ('0115', 'o formato de arquivo "link"', 'valor_de_enum',
             'academy_ebook_formato|link'),
    -- A 0116 tira a trava de parcelas do day off. `parcelas_concedidas()` e
    -- o ULTIMO passo do arquivo -- a trava sai no PASSO 1 e o `returns table`
    -- encolhe no PASSO 2 --, entao um marcador neles diria `ok` sobre um
    -- banco em que a tela ja nao recusa e a funcao do saldo ainda devolve
    -- oito colunas: o `select` da tela pede seis e leva um erro de forma.
    ('0116', 'parcelas_concedidas() APAGADA', 'sem_funcao',
             'parcelas_concedidas'),
    -- A 0117 muda UMA policy e mais nada, entao o marcador e o CORPO dela:
    -- `team_invoices_delete` existe desde a 0065, com `status = 'enviada'`
    -- dentro. Perguntar "a policy existe?" responderia ok num banco que
    -- nunca viu esta migration -- e o sintoma de um banco parado e o mesmo
    -- de sempre: a tela oferece apagar a nota aprovada, a pessoa clica, e o
    -- banco recusa sem dizer por que.
    ('0117', 'a nota se apaga ate ser paga', 'policy',
             'team_invoices|team_invoices_delete|paga'),
    -- A 0118 APONTA PARA O GATILHO, que e o PASSO 4 e a ultima coisa que o
    -- arquivo cria. A tabela (PASSO 1) e a coluna (PASSO 3) diriam `ok` sobre
    -- um banco onde a colagem morreu no meio -- e esse banco e pior que um
    -- banco sem a migration: a tela ja oferece o seletor de vertente, o
    -- `insert` passa, e a demanda de uma conta aceita a vertente de outra.
    -- O relatorio por vertente sairia contando a entrega da conta errada, que
    -- e um numero plausivel.
    ('0118', 'a vertente e da conta da demanda', 'funcao',
             'tasks_vertente_da_conta'),
    -- A 0119 CRIA UMA FUNCAO E NADA MAIS, e e ela o marcador: nao nasce
    -- tabela, coluna nem gatilho. Um banco sem ela abre a Biblioteca com todo
    -- material em "Sem vertente" e os chips filtrando para o vazio -- e nada
    -- na tela diz por que, porque `ouFalha` nao dispara: o erro e da RPC, e a
    -- leitura dela trata a falha na mao de proposito.
    ('0119', 'a vertente de cada material do portal', 'funcao',
             'vertente_dos_materiais'),
    -- A 0120 TEM SETE PASSOS, E O MARCADOR APONTA PARA O ULTIMO. `funcao` em
    -- `post_tem_video` (PASSO 3) diria `ok` sobre uma colagem que morreu
    -- antes de a trava do envio e a lista do portao aprenderem a chama-la --
    -- e nesse banco o video continua precisando do LINK, com a tela ja
    -- oferecendo o upload. E a armadilha que a linha da 0055 pagou e que a
    -- 0110 escreveu por extenso.
    --
    -- `no_corpo` e nao `funcao`: `o_que_falta_no_portao` existe desde a 0090,
    -- com a condicao antiga dentro. O que distingue os dois estados e o
    -- trecho.
    ('0120', 'o upload aceita video e arquivo de criacao', 'no_corpo',
             'o_que_falta_no_portao|post_tem_video'),

    -- O GATILHO DA EXCLUSAO, e nao `faz_a_subtarefa` nem o do carimbo: ele e
    -- a ULTIMA coisa que a 0121 cria. Uma colagem que morra no PASSO 2 deixa
    -- a funcao e o carimbo de pe, e um marcador neles diria `ok` sobre um
    -- banco onde a trava da exclusao nao existe -- que e a armadilha que a
    -- 0085 ja pagou ao apontar para o PASSO 1.
    ('0121', 'o arquivo da entrega, e a rodada que o carrega', 'trigger',
             'subtask_entregas_nao_apaga_enviada'),

    -- A LEITURA, que e a ULTIMA coisa que a 0122 cria. Apontar para o enum ou
    -- para a coluna diria `ok` sobre um banco onde a colagem morreu antes de
    -- `abrir_campanha` aprender a gravar o tipo -- e e justamente ela que a
    -- tela nova chama. Pelo mesmo motivo nao e `campaign_composicao`: a
    -- tabela nasce tres passos antes da funcao que a le.
    ('0122', 'a composicao da campanha por tipo de material', 'funcao',
             'composicao_da_campanha'),

    -- O FILTRO DENTRO DO INDICADOR, que e a ULTIMA coisa que a 0123 cria.
    -- As duas colunas nascem tres passos antes, e apontar para uma delas
    -- diria `ok` sobre uma colagem que morreu no PASSO 3 -- o passo que
    -- ensina a rotina a COPIAR a regra. E aquele e o pior lugar para morrer:
    -- as colunas de pe e a copia faltando e exatamente "nao retroativo"
    -- deixando de valer, sem erro em lugar nenhum. E a armadilha que a 0085
    -- pagou apontando para o PASSO 1.
    --
    -- `t.conta_no_resumo` e nao `conta_no_resumo`: o nome cru aparece
    -- tambem em `gerar_ocorrencia`, e o `no_corpo` casa por funcao -- mas o
    -- prefixo e o que distingue o filtro do indicador de uma mencao
    -- qualquer no dia em que alguem acrescentar a coluna a outra consulta
    -- dentro dela.
    ('0123', 'contabilizar no resumo da agencia', 'no_corpo',
             'producao_do_periodo|t.conta_no_resumo'),

    -- O GATILHO, que e a ULTIMA coisa que a 0124 cria -- e a unica das
    -- quatro que ESTABELECE a regra. O enum, as duas colunas e o indice
    -- nascem antes dele, e apontar para qualquer um deles diria `ok` sobre
    -- uma colagem que morreu no PASSO 3: as colunas de pe sem o gatilho sao
    -- a classificacao OPCIONAL -- o pedido nasce sem ela, o relatorio soma
    -- menos do que existe, e nada na tela diz por que. E a armadilha que a
    -- 0085 pagou apontando para o PASSO 1.
    --
    -- E e `trigger` e nao `funcao`: a funcao pode estar criada e o
    -- `create trigger` ter ficado para tras, e aquele e o estado em que a
    -- regra existe escrita e nao vale para nada.
    ('0124', 'a solicitacao diz de que frente e', 'trigger',
             'client_requests_classificacao'),

    -- O CORPO DO TRIGGER, que e a ULTIMA coisa que a 0125 cria. As nove
    -- colunas nascem nos dois primeiros passos, e um marcador numa delas
    -- diria `ok` sobre uma colagem que morreu no PASSO 3 -- que e o pior
    -- lugar para morrer, porque as colunas de pe SEM a protecao sao
    -- justamente o briefing combinado com o cliente ao alcance de quem
    -- produz, com `campaigns_update` sendo is_staff() desde a 0033. E a
    -- armadilha que a 0085 pagou apontando para o PASSO 1.
    --
    -- E e `no_corpo` e nao `trigger`: o trigger existe desde a 0078 e
    -- continua de pe com a funcao antiga dentro -- o que esta migration
    -- acrescenta e a recusa, e e ela que precisa ser procurada.
    ('0125', 'o briefing completo da campanha', 'no_corpo',
             'proteger_colunas_da_campanha|O briefing da campanha'),

    -- A HERANCA DENTRO DO TRIGGER DE UM NIVEL, que e a ULTIMA coisa que a
    -- 0126 cria. As duas colunas e os tres checks nascem nos passos 1 e 2, e
    -- um marcador numa delas diria `ok` sobre uma colagem que morreu no
    -- PASSO 4 -- que e o pior lugar para morrer: com as colunas de pe e sem a
    -- heranca, uma resposta a um pedido do card 3 chega com `card_indice`
    -- nulo e cai na thread da PECA, respondendo uma pergunta numa thread que
    -- nao mostra a pergunta. E a armadilha que a 0085 pagou apontando para o
    -- PASSO 1, e que a 0125 ja evitou do mesmo jeito.
    --
    -- E e `no_corpo` e nao `trigger`: `comments_um_nivel` existe desde a 0032
    -- e continua de pe com a funcao antiga dentro -- o que esta migration
    -- acrescenta e a heranca, e e ela que precisa ser procurada.
    ('0126', 'comentario por card do carrossel', 'no_corpo',
             'comentario_de_um_nivel|new.card_indice := v_card_pai'),

    -- O MARCADOR APONTA PARA O PASSO 2, que e a ultima coisa que a 0127 cria.
    -- O PASSO 1 e o `check`, e apontar para ele diria `ok` sobre uma colagem
    -- que morreu antes do PASSO 2 -- deixando o piso de pe e a FRASE faltando,
    -- que e justamente a metade que ensina. A recusa de um check chega como
    -- "violates check constraint approval_rounds_desfecho_negativo_com_motivo",
    -- e e esse texto que `atualizarTask` poria na tela.
    --
    -- E e `no_corpo` e nao `trigger`: `approval_rounds_protege_fechada` existe
    -- desde a 0032 e continua de pe com a funcao antiga dentro -- o que esta
    -- migration acrescenta e o ramo da RECUSA, e e ele que precisa ser
    -- procurado.
    ('0127', 'a recusa exige motivo', 'no_corpo',
             'proteger_rodada_fechada|new.status = ''rejeitada'''),

    -- O MARCADOR APONTA PARA O PASSO 5, a ULTIMA coisa que a 0128 reescreve, e
    -- nao para as duas colunas do PASSO 1 -- porque o PASSO 3 e o pior lugar
    -- para a colagem morrer: com a trava de pe e `enviar_mes_ao_cliente` ainda
    -- com tres parametros, TODO envio de mes e recusado com "Escolha quem vai
    -- aprovar" e a tela nao tem como satisfazer a recusa, porque o parametro
    -- nao existe para ela informar. Apontar para o PASSO 1 diria `ok` sobre
    -- exatamente esse banco.
    --
    -- E e `no_corpo` e nao `trigger`: `approval_rounds_avisa_o_cliente` existe
    -- desde a 0098 e continua de pe com a funcao antiga dentro -- o que a 0128
    -- acrescenta e o aviso ser do APROVADOR, e e ele que precisa ser procurado.
    ('0128', 'o responsavel pela aprovacao do cliente', 'no_corpo',
             'approval_rounds_avisa_o_cliente|new.aprovador_id'),

    -- O MARCADOR APONTA PARA O PASSO 8, que e a ULTIMA coisa que a 0129
    -- reescreve, e nao para a tabela do PASSO 1. A razao e a mesma da 0128: o
    -- PASSO 8 e o que fecha o furo, e uma colagem que morre antes dele deixa a
    -- tabela de vinculo e as quatro funcoes de pe com a rodada fechada ainda
    -- reescrivel -- que e exatamente o banco em que esta migration nasceu, e o
    -- que um marcador no PASSO 1 chamaria de `ok`.
    --
    -- E e `no_corpo` e nao `trigger`: `approval_rounds_protege_fechada` existe
    -- desde a 0032 e continua de pe com a funcao de antes dentro. O que a 0129
    -- acrescenta e o ramo que CONGELA, e e ele que precisa ser procurado.
    -- E O TRECHO PROCURADO E SEM ACENTO DE PROPOSITO: este arquivo e ASCII, e
    -- a frase da recusa ("ja decidida nao se reescreve") tem acento no corpo
    -- da funcao -- um marcador com acento aqui nunca casaria, e a linha diria
    -- FALTA num banco em dia. O que se procura e a condicao, que e codigo.
    ('0129', 'varios aprovadores e a rodada congelada', 'no_corpo',
             'proteger_rodada_fechada|new.aprovador_id is distinct from old.aprovador_id')
,

    -- O MARCADOR APONTA PARA A FUNCAO DO PASSO 2, e nao para a coluna do
    -- PASSO 1. Uma colagem que morre no meio deixa `data_nascimento` de pe na
    -- ficha -- a gestao digita a data, e ela nao aparece em calendario nenhum,
    -- sem erro em lugar nenhum. Um marcador na coluna chamaria esse banco de
    -- `ok`, que e o pior lugar para mentir: o PASSO 2 e o que faz a entrega
    -- existir.
    ('0130', 'o aniversario da equipe no calendario', 'funcao',
             'aniversarios_do_periodo'),

    -- O MARCADOR APONTA PARA A ULTIMA POLICY, e nao para a tabela do PASSO 1.
    -- O `enable row level security` esta no PASSO 2: uma colagem que morre
    -- entre os dois deixa a tabela de pe SEM RLS, legivel por quem tiver a
    -- chave anon -- e e o pior lugar para morrer. Um marcador na tabela
    -- chamaria esse banco de `ok`.
    ('0131', 'ticar o primeiro passo que ja sei', 'policy',
             'primeiros_passos_dispensados|primeiros_passos_dispensados_delete|auth.uid'),

    -- O MARCADOR MEDE O CORPO E NAO A EXISTENCIA, que e a licao da 0110:
    -- `profiles` ja tinha duas policies de SELECT antes desta, entao procurar
    -- "uma policy de select em profiles" diria `ok` num banco parado na 0131.
    -- O trecho e o que SO a 0132 escreve: o recorte por linha que deixa o
    -- contato de cliente de fora.
    ('0132', 'a equipe enxerga a equipe', 'policy',
             'profiles|profiles_select_equipe|cliente'),

    -- O MARCADOR MEDE O CORPO, pela mesma razao da 0132: a policy de INSERT de
    -- `client_portal_views` existe desde a 0009, entao procurar "uma policy de
    -- insert" diria `ok` num banco parado na 0132. O trecho e o que SO a 0133
    -- escreve: `is_staff` no lugar de `is_gestor`. E ele nao e `is_staff`
    -- sozinho -- `is_gestor()` tambem contem `staff`, pelo `staff_user_id` que
    -- a condicao ao lado carrega.
    ('0133', 'o portal do cliente e de toda a equipe', 'policy',
             'client_portal_views|client_portal_views_insert|is_staff()'),

    -- O MARCADOR APONTA PARA O GATILHO, que e a ULTIMA coisa que a 0134 cria.
    -- A coluna nasce no PASSO 1 e a policy no PASSO 2: apontar para qualquer
    -- um dos dois diria `ok` sobre uma colagem que morreu antes do fim -- e o
    -- PASSO 3 e justamente o que impede a policy nova de virar a porta para
    -- trocar o arquivo de uma entrega ja carimbada.
    -- O MARCADOR E O NOME DO GATILHO E NADA MAIS, e a forma `tabela|gatilho`
    -- que estava aqui dizia FALTA num banco com a 0134 inteira aplicada: o
    -- ramo `trigger` compara `tgname` com o nome EXATO, sem partir no `|`.
    -- Quem a encontrou foi a conferencia dos oito marcadores depois de o
    -- usuario colar a 0133 a 0140 -- a 0134 foi a unica a responder FALTA, e
    -- o gatilho estava de pe. E uma linha que manda recolar uma migration que
    -- JA esta aplicada, que e o custo que o CLAUDE.md escreve para as cinco
    -- linhas quebradas do pacote da 3K: `check:migrations` confere que a
    -- linha EXISTE, nunca que ela diz a verdade.
    ('0134', 'a observacao da entrega', 'trigger',
             'subtask_entregas_so_a_observacao'),

    -- A FUNCAO NASCE NA 0135 e nao existia antes, entao `funcao` basta -- nao
    -- e o caso da 0132 nem da 0133, onde o objeto ja existia com outra regra
    -- dentro. E ela e a UNICA coisa que o arquivo cria: um banco onde ela
    -- existe e um banco onde a colagem chegou ao fim.
    ('0135', 'a busca da auditoria', 'funcao', 'trilha_de_auditoria'),

    -- A 0136 NAO CRIA NADA, e e a primeira assim: ela move o briefing das
    -- sete colunas da 0125 para a prosa da demanda e carimba as sete como
    -- mortas. O marcador e o COMENTARIO de `objetivo`, que e a primeira das
    -- sete a receber o carimbo -- e aponta para ela e nao para `restricoes`,
    -- a ultima, de proposito: os sete `comment on` sao uma instrucao cada,
    -- sem transacao em volta, e um banco onde o primeiro passou e o setimo
    -- nao e um banco onde a CONVERSAO (o PASSO 1, que vem antes de todos)
    -- ja aconteceu -- que e a unica coisa desta migration que nao se repete
    -- de graca. Marcar o ultimo mandaria recolar o arquivo inteiro por causa
    -- de um comentario que falta.
    ('0136', 'o briefing volta a ser prosa', 'comentario',
             'campaigns|objetivo|MORTA desde a 0136'),

    -- A 0137 TAMBEM NAO CRIA NADA: ela tira UM dos quatro ramos de
    -- `client_requests_classificacao` -- o que exigia a frente na abertura --
    -- e carimba duas colunas. O marcador e o comentario de
    -- `client_requests.frente`, que e a ULTIMA coisa que o arquivo faz, e e
    -- marcador por PRESENCA de proposito: `sem_no_corpo` com a frase da
    -- recusa envelhece quando alguem ACRESCENTA, que e a armadilha que a
    -- linha da 0060 pagou duas migrations depois.
    ('0137', 'a classificacao deixa de ser obrigatoria', 'comentario',
             'client_requests|frente|OPCIONAL desde a 0137'),

    -- A 0138 CRIA TRES COLUNAS e reescreve DOIS gatilhos, e o marcador e o
    -- gatilho do espelho -- a ULTIMA coisa que o arquivo faz. As colunas
    -- nascem no PASSO 1, e apontar para uma delas diria `ok` sobre um banco
    -- onde o cliente consegue pedir a campanha e o pedido dele fica parado em
    -- "Em analise" para sempre, porque a demanda de campanha nasce publicada
    -- e o vinculo e escrito depois.
    -- SAO DUAS LINHAS PARA A 0138, e e a unica do arquivo cuja razao e um
    -- estrago medido: o marcador apontava so para o PASSO 3 -- a ULTIMA coisa
    -- que o arquivo cria, que e a convencao -- e disse `ok` num banco onde o
    -- PASSO 2 nao havia entrado. Os tres passos sao independentes: a colagem
    -- nao morreu no fim, ela PULOU o meio, e nenhum marcador no fim tem como
    -- ver isso.
    --
    -- Quem a encontrou foi a conferencia por objeto depois de os oito serem
    -- colados: as tres colunas de pe (PASSO 1), o ramo do meio de
    -- `tasks_espelha_no_pedido` de pe (PASSO 3), e a funcao da classificacao
    -- ainda com o comentario da 0137 -- ou seja o ramo 5 e o `update of` das
    -- tres colunas faltando, com o pedido de social podendo carregar periodo e
    -- lista de materiais em silencio.
    --
    -- Entao a 0138 responde por PASSO: um marcador no 2 e um no 3. Duas linhas
    -- por migration ja e a forma da 0096 e da 0097.
    ('0138', 'o cliente pede uma campanha (PASSO 2, a trava)', 'no_corpo',
             'client_requests_classificacao|campanha_inicio'),
    ('0138', 'o cliente pede uma campanha (PASSO 3, o espelho)', 'no_corpo',
             'tasks_espelha_no_pedido|old.request_id is null'),
    -- A 0139 CRIA DUAS TABELAS, UM BUCKET E DOIS GATILHOS, e o marcador e o
    -- gatilho que faz o arquivo herdar a conta da pasta -- a ULTIMA coisa que
    -- o arquivo cria. O bucket vem no PASSO 1 de proposito: com ele no fim,
    -- uma colagem que morresse antes dele deixaria as duas tabelas de pe com o
    -- upload sem lugar para onde ir, e um marcador numa das tabelas diria
    -- `ok`.
    ('0139', 'a biblioteca tem pastas', 'trigger', 'client_files_herda_a_conta'),
    -- A 0140 CRIA UMA COLUNA, acrescenta quatro recusas a um gatilho e RECRIA
    -- `etapas_resolvidas_do_workflow` -- e e esta a ULTIMA coisa do arquivo, e
    -- a unica que uma colagem parcial nao produz. Um marcador na coluna diria
    -- `ok` sobre o pior banco possivel: a quantidade na tabela, o campo no
    -- editor, e a RPC que a tela chama ao aplicar devolvendo sem ela -- a
    -- quantidade perdida exatamente na hora de materializar.
    ('0140', 'a etapa entrega N pecas', 'no_corpo',
             'etapas_resolvidas_do_workflow|e.quantidade'),
    -- A 0141 CRIA UMA FUNCAO e reescreve `home_summary` -- e e a reescrita a
    -- ULTIMA coisa do arquivo. Um marcador em `ve_clientes_parados` diria `ok`
    -- sobre o banco em que ela existe e ninguem a chama: o Inicio continuaria
    -- mandando as etapas abertas da agencia e continuaria escondendo o cliente
    -- parado do colaborador do Atendimento, que sao as duas metades do pedido.
    --
    -- E e por PRESENCA e nao por ausencia: a chamada E a coisa nova, e
    -- marcador por ausencia envelhece quando alguem acrescenta -- e
    -- acrescentar e o que as migrations fazem (a licao das cinco linhas
    -- quebradas do pacote da 3K).
    ('0141', 'o inicio responde sobre quem olha', 'no_corpo',
             'home_summary|ve_clientes_parados'),
    -- A 0142 CRIA UMA TABELA, tres policies, um indice e UMA FUNCAO -- e a
    -- funcao e a ultima coisa do arquivo. Um marcador em `route_visits` diria
    -- `ok` sobre o banco em que a tabela existe e ninguem escreve nela: o
    -- Acesso Rapido continuaria mostrando os tres atalhos de sempre, que e
    -- exatamente o fallback -- a tela nao quebra, ela so nao aprende, e
    -- ninguem liga uma coisa a outra.
    ('0142', 'o acesso rapido aprende', 'funcao', 'registrar_visita'),
    -- A 0143 CRIA UMA TABELA E RESHAPEIA UMA FUNCAO que ja existia desde a
    -- 0066, e o marcador aponta para a SEGUNDA -- por PRESENCA de uma coluna
    -- que a versao antiga nao tem. Um marcador na tabela diria `ok` sobre um
    -- banco onde a colagem morreu no PASSO 2, e aquele e o pior estado dos
    -- dois: o pop-up le `dispensado` e recebe `undefined`, entao ele aparece
    -- para sempre, sem o botao de dispensar fazer efeito nenhum.
    --
    -- E O TRECHO E O NOME DA TABELA, nunca `dispensado`: aquela palavra mora no
    -- `returns table`, que e `proargnames`, e `no_corpo` compara `prosrc` --
    -- entao a primeira versao desta linha dizia FALTA num banco com a
    -- migration inteira aplicada. E a 0134 pela segunda vez, e desta vez quem
    -- pegou foi rodar o script contra o Postgres local antes de commitar.
    ('0143', 'dispensar o pedido de nota', 'no_corpo',
             'meus_pedidos_de_nota|invoice_request_dismissals'),
    -- A 0144 TEM SEIS PASSOS E QUATRO LINHAS, e a contagem e a licao da 0138:
    -- marcador por migration responde se a colagem chegou ao FIM, e e cego
    -- para a que SALTA um passo. Passo de que nenhum outro depende precisa da
    -- linha dele; onde o objeto de um e pre-requisito do seguinte, o marcador
    -- de baixo ja o cobre.
    --
    -- Aqui o PASSO 1 (a ACL), o PASSO 2 (a policy), o PASSO 4 (quem assume) e
    -- o PASSO 5 (as duas recusas) rodam cada um sozinho, e o banco fica
    -- coerente com qualquer subconjunto deles -- sem erro em lugar nenhum. O
    -- PASSO 3 nao tem linha porque ele e pre-requisito do 4: a funcao do 4
    -- chama a do 3 tres vezes, e plpgsql nao valida o corpo na criacao, entao
    -- a 3 faltando aparece no primeiro `update` de etapa. O PASSO 6 e prosa.
    --
    -- E DOS QUATRO, O 2 E O MAIS CARO DE FALTAR SOZINHO: com ele de pe e o 4
    -- de fora, a equipe inteira passa a editar a pauta alheia e NINGUEM
    -- assume nada -- que e exatamente o item 23 deixando de valer, em silencio.
    -- O inverso (o 4 sem o 2) nao chega a acontecer, porque sem a policy
    -- aberta ninguem alcanca a etapa de outra pessoa para comecar.
    ('0144', 'a pauta e de todos (PASSO 1, a ACL da carga)', 'sem_execute',
             'anon|public.carga_da_equipe(date, date)'),
    ('0144', 'a pauta e de todos (PASSO 2, a policy)', 'policy',
             'subtasks|subtasks_update|is_staff'),
    ('0144', 'a pauta e de todos (PASSO 4, quem mexe assume)', 'trigger',
             'subtasks_vincula_quem_assumiu'),
    ('0144', 'a pauta e de todos (PASSO 5, as duas recusas)', 'trigger',
             'subtasks_o_que_e_de_quem_abre'),
    -- A 0145 reverte a 0074: o day off vale desde a entrada. Ela nao cria
    -- objeto nenhum -- reescreve tres funcoes --, entao os marcadores sao por
    -- CORPO, e por PRESENCA de uma palavra que nenhuma versao anterior tem.
    --
    -- SAO TRES LINHAS PARA TRES PASSOS INDEPENDENTES, pela regra que a 0138
    -- escreveu: o marcador do fim responde se a colagem chegou ao FIM e e cego
    -- para a que SALTA um passo. E aqui cada falta tem uma cara propria -- sem
    -- o 1 a faixa diz "0 de 15" para quem acabou de entrar, sem o 2 ela diz
    -- "0 de 0", e sem o 3 o pedido e RECUSADO com a frase da 0074, que e a
    -- unica das tres que impede a pessoa de trabalhar.
    ('0145', 'o day off vale desde a entrada (PASSO 1, o saldo)', 'no_corpo',
             'saldo_de_ferias|por_ano'),
    ('0145', 'o day off vale desde a entrada (PASSO 2, os concedidos)', 'no_corpo',
             'descanso_do_ciclo|por_ano'),
    ('0145', 'a recusa sem o jargao de ciclo (PASSO 3)', 'no_corpo',
             'validar_solicitacao|day off, contados corridos'),
    -- A 0146 tira a exigencia da pasta de entrega da RECORRENCIA. Ela tambem
    -- nao cria objeto nenhum -- reescreve duas funcoes --, e os dois passos
    -- sao INDEPENDENTES: cada um roda sozinho e o banco fica coerente com
    -- metade da regra. Entao sao DUAS linhas, pela regra que a 0138 escreveu,
    -- e cada falta tem uma cara propria -- sem o 1 a demanda da conta sem
    -- pasta e RECUSADA pelo banco (a rotina morre em silencio, no historico
    -- que ninguem abre), e sem o 2 a rotina continua desistindo da conta antes
    -- de tentar.
    ('0146', 'a pasta nao e exigida da rotina (PASSO 1, a trava)', 'no_corpo',
             'tasks_publicar_exige_minimo|full_hub.sem_pasta'),
    ('0146', 'a conta sem pasta avisa (PASSO 2, a rotina)', 'no_corpo',
             'gerar_ocorrencia|ainda nao tem pasta de entrega na ficha'),
    -- A 0147 cria UMA funcao e nada mais, entao e UMA linha -- e ela aponta
    -- para o CORPO e nao para a existencia: `pauta_por_titulo` poderia um dia
    -- ser recriada sem a tabela da 0114, e o que a busca precisa dizer e DE
    -- QUEM a etapa e. O trecho e `subtask_responsaveis`, que e a unica coisa
    -- do corpo que uma versao errada perderia.
    ('0147', 'a busca por titulo le a tabela da 0114', 'no_corpo',
             'pauta_por_titulo|subtask_responsaveis'),
    -- A 0148 TEM SETE PASSOS E DUAS LINHAS. O PASSO 1 e o briefing rico do
    -- pedido, e ele nao e pre-requisito de nada do resto: pela regra que a
    -- 0138 escreveu, passo de que nenhum outro depende precisa da linha dele
    -- -- a colagem que salta o comeco deixaria o editor gravando num lugar
    -- que nao existe, e o marcador do fim diria `ok`. A segunda linha e o
    -- PASSO 6.5, que e a ULTIMA coisa que o arquivo faz, e e por isso que ela
    -- e o update do `formato`: sem ela a colagem morreu no meio -- com as duas
    -- colunas de pe, o tipo "Campanha" criado e os roteiros pela metade.
    ('0148', 'o briefing rico do pedido (PASSO 1)', 'coluna',
             'client_requests|briefing_rico'),
    ('0148', 'o video e peca para rede (PASSO 6.5, o fim)', 'roteiro',
             'Peça para redes|Reels ou vídeo'),

    -- 0149 - O ESCOPO DO CONTRATO MENSAL
    --
    -- O MARCADOR E A ULTIMA COISA QUE O ARQUIVO CRIA: o gatilho de auditoria
    -- do CONSUMO, no PASSO 4. As duas tabelas nascem no PASSO 1 e no PASSO 2,
    -- e um marcador numa delas diria `ok` sobre uma colagem que morreu antes
    -- das policies -- que e o pior lugar para morrer, porque tabela de pe sem
    -- RLS e tabela legivel por quem tiver a chave anon.
    ('0149', 'o escopo do contrato (PASSO 4, o fim)', 'trigger',
             'auditoria_client_scope_usage'),

    -- 0150 - O RELATORIO DO SOCIAL
    --
    -- SAO TRES LINHAS PARA TRES PASSOS INDEPENDENTES, pela regra que a 0138
    -- escreveu: o marcador do fim responde se a colagem chegou ao FIM e e cego
    -- para a que SALTA um passo. Os PASSOS 1 a 3 sao pre-requisito um do
    -- outro -- o enum, o relatorio, o numero -- e o marcador do fim os cobre;
    -- o 4, o 5 e o 6 nao dependem um do outro, e cada falta tem uma cara
    -- propria:
    --
    --   sem o 4 a competencia nao e carimbada no dia 1, e `unique (client_id,
    --   competencia)` deixa de significar UM relatorio por mes -- outubro
    --   passa a caber duas vezes, e a tela desenha um dos dois sem dizer qual;
    --
    --   sem o 5 as duas tabelas ficam DE PE E SEM RLS, que e o pior lugar de
    --   todos para morrer: tabela sem RLS e tabela legivel por quem tiver a
    --   chave anon, e o numero de toda conta sai de uma vez;
    --
    --   sem o 6 o relatorio fica fora da trilha de auditoria, e quem trocar um
    --   alcance de doze mil para dezoito mil nao deixa rastro.
    --
    -- E A LINHA DO PASSO 5 CONFERE O CORPO e nao a existencia: o que faz o
    -- rascunho nao chegar ao cliente e o `publicado_em` dentro do `using`, e
    -- uma policy recriada sem ele continuaria existindo com o nome certo.
    ('0150', 'o relatorio do social (PASSO 4, o carimbo)', 'trigger',
             'social_reports_carimba'),
    ('0150', 'o rascunho nao chega ao cliente (PASSO 5, a RLS)', 'policy',
             'social_reports|social_reports_select|publicado_em'),
    ('0150', 'o relatorio do social (PASSO 6, o fim)', 'trigger',
             'auditoria_social_report_metrics'),

    -- 0151 - OS FERIADOS SE CALCULAM
    --
    -- SAO DUAS LINHAS, pela regra da 0138: o marcador do fim responde se a
    -- colagem chegou ao FIM e e cego para a que SALTA um passo.
    --
    -- O PASSO 1 TEM A LINHA DELE porque nenhum outro passo o cria e porque a
    -- falta dele e SILENCIOSA NA CRIACAO: `garantir_feriados_nacionais()`
    -- escreve `origem` no `insert`, e plpgsql nao valida o corpo -- as tres
    -- funcoes nascem inteiras, e o estouro e a primeira vez que alguem abre
    -- um calendario. E a armadilha do `$$` em comentario pelo outro lado: o
    -- que falha nao e a colagem, e o clique de alguem.
    --
    -- O PASSO 5 E O MARCADOR DO FIM: `feriados_do_periodo()` e o ultimo
    -- OBJETO que o arquivo cria, e e ela que as quatro telas chamam. Os
    -- PASSOS 2, 3 e 4 sao pre-requisito um do outro -- a tabela, o calculo, a
    -- semeadura -- e esta linha os cobre.
    --
    -- SEM LINHA: 0151, PASSO 6 - ele e DADO, e a primeira leitura o apaga como
    -- evidencia. Ele carimba em `holiday_years` os anos que ja estao em
    -- `holidays`, para um feriado apagado a mao nao voltar; sem ele, a
    -- primeira leitura de qualquer janela semeia aqueles anos de novo -- e a
    -- partir dai `holiday_years` tem as mesmas linhas que ele teria escrito.
    -- Um marcador por presenca diria `ok` nos dois casos. O que separa os dois
    -- e o feriado que voltou, e isso nao e uma pergunta que este script saiba
    -- fazer: quem a responde e a CONFERENCIA no fim da propria migration.
    ('0151', 'de onde veio cada feriado (PASSO 1)', 'coluna',
             'holidays.origem'),
    ('0151', 'os feriados se calculam (PASSO 5, o fim)', 'funcao',
             'feriados_do_periodo'),

    -- A 0152 TEM TRES LINHAS, pela regra da 0138: os quatro passos dela nao
    -- dependem um do outro na HORA DE COLAR -- plpgsql nao valida o corpo na
    -- criacao, entao os PASSOS 3 e 4 recriam as duas funcoes citando
    -- `dias_da_semana` com ou sem o PASSO 2, e so estouram no clique de
    -- alguem. Um marcador no fim do arquivo diria `ok` sobre um banco onde a
    -- coluna nao existe, ou onde a conferencia do modelo nao ganhou as duas
    -- recusas e o editor deixa salvar uma sub-etapa com dia marcado.
    --
    -- (O PASSO 1 e pre-requisito do 2 -- o check chama a funcao --, entao a
    -- linha da coluna o cobre.)
    ('0152', 'os dias da semana da etapa (PASSO 2)', 'coluna',
             'workflow_steps.dias_da_semana'),
    ('0152', 'as duas recusas dos dias (PASSO 3)', 'no_corpo',
             'conferir_etapas_do_workflow|dias da semana marcados'),
    ('0152', 'os dias chegam a materializacao (PASSO 4, o fim)', 'no_corpo',
             'etapas_resolvidas_do_workflow|e.dias_da_semana'),

    -- A 0153 TEM TRES LINHAS, pela regra da 0138: passo de que nenhum outro
    -- DEPENDE precisa da linha dele. E a dependencia aqui e a da HORA DE
    -- COLAR, nao a do que a funcao faz quando roda -- plpgsql nao valida o
    -- corpo na criacao, entao o PASSO 2 nasce inteiro num banco sem a coluna
    -- do PASSO 1 e so estoura no clique de alguem.
    --
    -- O QUE COBRE O PASSO 1 E O GATILHO DO PASSO 3, e nao a coluna: ele e
    -- `after update OF campanha_pedida`, e um `update of` de coluna que nao
    -- existe e recusado na CRIACAO -- o unico lugar deste arquivo em que a
    -- dependencia e de verdade. Uma linha para a coluna seria a mesma
    -- pergunta duas vezes.
    --
    -- E O PASSO 4 E INDEPENDENTE DOS TRES: ele e a leitura que o cliente faz
    -- da campanha, e um marcador no fim do arquivo diria `ok` sobre um banco
    -- onde a demanda vira campanha e o portal nao mostra a etapa que ainda
    -- nao foi enviada -- que e metade do pedido.
    ('0153', 'a demanda vira campanha (PASSO 2)', 'funcao',
             'criar_campanha_da_task'),
    ('0153', 'a porta unica da intencao (PASSO 3, e o PASSO 1 com ele)',
             'trigger', 'tasks_vira_campanha'),
    ('0153', 'a etapa que o cliente ve sem envio (PASSO 4)', 'funcao',
             'etapas_da_campanha_para_o_cliente'),
    ('0154', 'os dois carimbos da corrente que o cliente ve', 'funcao',
             'criacao_e_revisao_das_pecas'),
    -- A 0155 REMENDA SETE FUNCOES PELO CATALOGO e cria UMA: o marcador e a
    -- que nasce, que e o PASSO 3 -- e os remendos do PASSO 2 vem antes dela,
    -- entao uma colagem que morre num remendo responde FALTA.
    ('0155', 'o aviso sai quando o item sai', 'funcao',
             'avisos_saem_com_o_item'),
    ('0156', 'a peca sai de aguardando quando o trabalho comeca', 'funcao',
             'peca_entra_em_producao'),
    ('0158', 'as sugestoes para o hub', 'trigger',
             'sugestoes_so_muda_a_vista'),
    ('0159', 'o relatorio em blocos', 'trigger',
             'relatorios_marca_a_edicao'),
    ('0160', 'as demandas no portal', 'funcao',
             'demandas_do_portal'),
    ('0161', 'o que esta em producao no mes', 'funcao',
             'posts_em_producao_do_portal'),
    ('0162', 'a peca que o cliente nao ve', 'coluna',
             'deliverables.visivel_no_portal'),
    ('0163', 'o comentario se edita e ganha reacao', 'tabela',
             'comment_reactions'),
    ('0164', 'o comentario aponta para a arte', 'coluna',
             'comments.marca_x'),
    ('0165', 'as marcas na entrega', 'tabela',
             'entrega_marcas'),
    ('0166', 'a demanda dentro da campanha', 'coluna',
             'tasks.campanha_id'),
    ('0167', 'os tipos de entregavel da conta', 'tabela',
             'tipos_de_entregavel'),
    ('0169', 'a campanha do material de demanda', 'funcao',
             'campanha_das_etapas'),
    ('0170', 'o tipo cadastrado na peca', 'coluna',
             'deliverables.tipo_nome'),
    ('0171', 'a marca no video e no pdf', 'coluna',
             'entrega_marcas.tempo'),
    ('0172', 'o ajuste volta sozinho como v2', 'funcao',
             'abrir_ajuste_da_rodada'),
    ('0173', 'o ajuste do post volta para a fase certa', 'funcao',
             'fase_do_ajuste_do_post'),
    ('0175', 'o ajuste automatico na peca de campanha', 'funcao',
             'abrir_ajuste_do_entregavel'),
    ('0176', 'o ponto no video do post', 'coluna',
             'comments.marca_tempo'),
    ('0233', 'o post extra e subtarefa do mes', 'coluna',
             'posts.etapa_extra_id'),
    ('0234', 'o escopo conta pelas tasks', 'coluna',
             'tasks.escopo_item_id'),
    ('0177', 'hoje e o dia da agencia', 'funcao',
             'hoje_na_agencia'),
    ('0178', 'os avais que esperam por mim', 'funcao',
             'avais_esperando_por_mim'),
    ('0179', 'o social e de toda a equipe', 'trigger',
             'auditar_post_versions'),
    ('0182', 'quem escreveu o comentario', 'funcao',
             'autores_dos_comentarios'),
    ('0183', 'quem sao as pessoas', 'funcao',
             'quem_sao'),
    ('0186', 'a decisao e por arquivo', 'tabela',
             'decisoes_por_arquivo'),
    ('0191', 'o mes de social entregue por fora', 'funcao',
             'registrar_mes_por_fora'),
    ('0192', 'uma conta por vez no portal', 'funcao',
             'minhas_contas'),
    ('0193', 'pastas do portal', 'tabela',
             'portal_pastas'),
    ('0194', 'demanda interna e migrada', 'funcao',
             'demanda_interna_nao_vai_ao_cliente'),
    ('0195', 'trabalhos da campanha no portal', 'funcao',
             'demandas_da_campanha_no_portal'),
    ('0197', 'campanha encerrada encerra a demanda', 'funcao',
             'demanda_acompanha_a_campanha'),
    ('0198', 'arrastar post no calendario', 'funcao',
             'remarcar_post'),
    ('0200', 'social por vertente', 'funcao',
             'social_tasks_do_portal'),
    ('0202', 'pendencias por conta', 'funcao',
             'pendencias_das_minhas_contas'),
    ('0204', 'mes social da demanda no portal', 'funcao',
             'meses_de_social_das_demandas'),
    ('0206', 'conteudo anda junto da pauta', 'funcao',
             'dependencia_ignora_etapa_junto'),
    ('0211', 'envio e do atendimento', 'funcao',
             'envio_e_do_atendimento'),
    ('0213', 'nome padrao da task', 'funcao',
             'task_nome_padrao')
    -- SEM LINHA: 0210 - uma coluna (`subtasks.cronometro_pausado`) e o corpo de `subtasks_cronometro`.
    -- SEM LINHA: 0212 - so uma coluna (`posts.task_extra_id`) e o indice dela.
    -- SEM LINHA: 0218 - ela so muda o padrao de `arquivar_meses_de_social` (365 dias).
    -- SEM LINHA: 0219 - `abre_social()` (Social Media abre mes e post extra) e as policies de insert de posts, tasks e subtasks.
    -- SEM LINHA: 0220 - `solicitar_notas_do_mes` so aceita o mes anterior.
    -- SEM LINHA: 0221 - `financeiro_acesso`, `financeiro_desbloqueio`, `pode_financeiro()` e `financeiro_liberado()`; policies e guardas do Financeiro trocam `is_socio()` por elas.
    -- SEM LINHA: 0217 - tabela de registro (`erros_do_servidor`), sem regra de negocio.
    -- SEM LINHA: 0216 - ela so remenda `abrir_mes_de_social` e renomeia os meses.
    -- SEM LINHA: 0215 - so uma coluna (`posts.copy`).
    -- SEM LINHA: 0214 - ela so remenda o corpo de `task_nome_padrao`.
    -- SEM LINHA: 0209 - ela so remenda `gerar_ocorrencia` (agrupar contas).
    -- SEM LINHA: 0208 - ela so reescreve policies (funcao em initplan).
    -- SEM LINHA: 0207 - ela so remenda `enviar_mes_ao_cliente` e `validar_nova_rodada`.
    -- SEM LINHA: 0205 - ela so apaga um indice duplicado.
    -- SEM LINHA: 0203 - so uma coluna (`posts.campanha_rotulo`) e o check dela.
    -- SEM LINHA: 0201 - ela so troca o retorno de `social_tasks_do_portal` (0200).
    -- SEM LINHA: 0199 - ela so troca o corpo de `remarcar_post` (aviso a social media).
    -- SEM LINHA: 0196 - ela so troca o corpo de `avisa_aprovador_da_conta`.
    -- SEM LINHA: 0190 - ela so troca as policies de escrita dos fluxos de social.
    -- SEM LINHA: 0189 - ela remenda o corpo de `gerar_ocorrencia`, que ja existia.
    -- SEM LINHA: 0188 - ela so troca a policy `hr_requests_select`.
    -- SEM LINHA: 0187 - ela remenda `etapas_da_campanha_para_o_cliente` e
    -- `entregavel_visivel_ao_cliente`, que ja existiam.
    -- SEM LINHA: 0185 - ela recria o trigger `deliverable_versions_sincroniza`,
    -- que ja existia, com um evento a mais.
    -- SEM LINHA: 0184 - ela remenda o corpo de `decidir_rodada_do_cliente`, que
    -- ja existia, e nao cria objeto nenhum.
    -- SEM LINHA: 0181 - ela remenda o corpo de `avisar_comentario_do_cliente`,
    -- que ja existia, e nao cria objeto nenhum.
    -- SEM LINHA: 0180 - ela remenda o corpo de `proteger_colunas_do_post`, que
    -- ja existia, e nao cria objeto nenhum.
    -- SEM LINHA: 0174 - ela remenda o corpo de `subtasks_agrupadora` e de
    -- `abrir_ajuste_da_rodada`, que ja existiam, e nao cria objeto nenhum.
    -- SEM LINHA: 0168 - ela remenda o corpo de tres funcoes que ja existiam
    -- (`validar_nova_rodada`, `pode_aprovar_subtarefa`,
    -- `pode_aprovar_entregavel`) e nao cria objeto nenhum.
    -- SEM LINHA: 0223 - so a funcao conta_da_agencia(), sem tabela nem coluna.
    -- SEM LINHA: 0224 - so troca o corpo de resolver_variaveis().
    -- SEM LINHA: 0225 - so troca o corpo de abre_social().
    -- SEM LINHA: 0226 - troca corpos de abre_social() e das duas funcoes de decisao.
    -- SEM LINHA: 0236 - troca o corpo de subtasks_fase_fecha_pelas_caixinhas() e remenda fase_acompanha_as_caixinhas().
    -- SEM LINHA: 0237 - remenda fase_acompanha_as_caixinhas() (a fase iniciada não volta para nao_iniciada).
    -- SEM LINHA: 0238 - troca o corpo de marcar_escopo_do_ajuste() (aceita a rodada interna, da equipe).
    -- SEM LINHA: 0239 - remenda validar_transicao_de_subtarefa() (em_ajustes sem rodada).
    -- SEM LINHA: 0240 - remenda home_summary() (aval interno só das contas da pessoa).
    -- SEM LINHA: 0245 - acrescenta text/html aos tipos aceitos de três buckets.
    ('0244','aguardando_material','coluna','posts.aguardando_material'),
    ('0242','resposta_as_sugestoes','coluna','sugestoes.resposta'),
    -- SEM LINHA: 0243 - remenda home_summary() (hoje conta o intervalo início-prazo da etapa).
    -- SEM LINHA: 0241 - remenda ajuste_do_post_vira_etapa() (o ajuste de arte acha o Layout que é a entrega).
    -- SEM LINHA: 0235 - dois gatilhos (aval interno sempre) e um remendo em validar_nova_rodada().
    -- SEM LINHA: 0232 - so troca o corpo de envio_e_do_atendimento().
    -- SEM LINHA: 0231 - so troca o corpo de pecas_programadas().
    -- SEM LINHA: 0230 - so troca o corpo de pode_aprovar_post().
    -- SEM LINHA: 0229 - ela so remenda o corpo de enviar_mes_ao_cliente().
    -- SEM LINHA: 0228 - so a funcao rodadas_na_fila_de_aprovacao(), sem tabela nem coluna.
    -- SEM LINHA: 0227 - funcao e gatilho novos em approval_rounds (ajuste do post vira etapa).
    -- SEM LINHA: 0246 - funcoes rascunhos_alheios/etapas_de_rascunho_alheio e policies reescritas.
    -- SEM LINHA: 0247 - gatilhos do aval que espera o material.
    ('0252','tarefas_registradas','tabela','tarefas_registradas'),
    -- SEM LINHA: 0251 - permissoes/indices/policies/enum, sem tabela nova.
    -- SEM LINHA: 0255 - home_summary reescrita, indice parcial em task_history, policy do realtime.
    -- SEM LINHA: 0253 - remendo de funcao, gatilho de aviso ao atendimento.
    -- SEM LINHA: 0254 - FK com cascade e gatilho de apagar a etapa da peca.
    -- SEM LINHA: 0256 - funcoes subtask_eh_agrupadora/tocar_status_da_mae e remendo de home_summary.
    -- SEM LINHA: 0250 - permissoes/indices/policies/enum, sem tabela nova.
    -- SEM LINHA: 0249 - permissoes/indices/policies/enum, sem tabela nova.
    -- SEM LINHA: 0248 - permissoes/indices/policies/enum, sem tabela nova.
    -- SEM LINHA: 0222 - ela so remenda o corpo de gerar_ocorrencia().
    -- SEM LINHA: 0257 - ela so remenda o corpo de peca_apagada_leva_a_etapa().
    -- SEM LINHA: 0258 - coluna posts.oculto e policy de apagar post.
    -- SEM LINHA: 0259 - só muda o padrão de avanca_em_paralelo/social_paralelo.
    -- SEM LINHA: 0260 - ela so remenda o corpo de entregavel_sem_neto().
    -- SEM LINHA: 0261 - gatilho programar_ganha_quinzenas e remendo da trava.
    -- SEM LINHA: 0157 - ela so apaga linhas de `campaign_templates`, e nao
    -- cria objeto nenhum; uma tabela vazia nao distingue aplicada de nunca
    -- usada.
  ) as v(migration, item, tipo, nome)
) x
order by migration;
