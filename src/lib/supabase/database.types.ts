/**
 * Tipos do banco de dados.
 *
 * Pode (e deve) ser gerado a partir do schema real, assim o TypeScript avisa
 * quando uma coluna muda de nome ou some:
 *
 *   npx supabase login
 *   npx supabase link --project-ref <referencia-do-projeto>
 *   npx supabase gen types typescript --linked > src/lib/supabase/database.types.ts
 *
 * Ate a primeira geracao, vale a versao escrita a mao abaixo, que cobre o que
 * a migration 0002 cria.
 */

export type UserRole = "cliente" | "colaborador" | "desenvolvedor" | "socio";

/** O que a pessoa faz na agência. Diferente de UserRole, que é o acesso. */
/** Os quatro estados da nota fiscal da pessoa (0065). */
export type NfStatus = "enviada" | "aprovada" | "paga" | "recusada";

/**
 * O status do pedido que o cliente abre pelo Portal (0068).
 *
 * **É um quarto vocabulário**, ao lado de `task_status`, `subtask_status` e
 * `content_status`, e pela mesma razão que mantém os três separados: esta
 * tabela responde a outra pergunta — "em que pé está o meu PEDIDO?" —, e
 * nenhum dos três a responde.
 *
 * Sem `cancelada`, que é a lição da 0020, e sem `lida`: "alguém abriu" não é
 * estado do trabalho.
 */
export type SolicitacaoStatus =
  | "nova"
  | "em_analise"
  | "em_andamento"
  | "concluida"
  | "recusada";

/**
 * A frente que produz o pedido (migration 0124).
 *
 * **Ela não é `request_type_id`**, e a diferença é o que o relatório separa:
 * aquele é o roteiro de briefing — "Peça para redes", "Material impresso" —, e
 * responde *o que é a peça*; esta responde *quem produz*, o mês de social ou
 * uma Wave. Uma peça para redes nasce das duas.
 *
 * **E ela não é derivada de `campaign_id`**: campanha nula não quer dizer
 * social — um material impresso avulso não é nenhuma das duas, e um pedido de
 * campanha chega antes de a campanha existir. É uma declaração de quem abre, e
 * é por isso que ela é coluna.
 */
export type SolicitacaoFrente = "social" | "campanha";

export type TeamFuncao =
  | "Atendimento"
  | "Social Media"
  | "Redator"
  | "Design"
  | "Audiovisual"
  | "Trafego"
  | "Desenvolvimento"
  | "Gestao"
  | "Outro";

export type TaskPrioridade = "baixa" | "normal" | "alta" | "urgente";

/**
 * `atrasado` existe no enum, mas NUNCA é gravado: ele é derivado do
 * vencimento a cada leitura, por `situacaoDoLancamento()` em
 * `lib/dominio/financeiro.ts` e por `situacao_do_lancamento()` no Postgres.
 * Um trigger reescreve para `previsto` quem tentar gravá-lo à mão.
 */
export type FinStatus =
  | "previsto"
  | "faturado"
  | "pago"
  | "atrasado"
  | "cancelado";

export type PfTipo = "entrada" | "saida";
/**
 * O tour de primeiro acesso (0101). ENUM e não `text`, ao contrário do que o
 * sprint pedia: é a decisão de `midia` na 0042 — o que a tela desenha por cima
 * precisa ser um nome que o compilador confere, e a mesma palavra com acento
 * entraria calada num `text`.
 */
export type TourStatus = "em_andamento" | "concluido" | "pulado";

export type TaskStatus =
  | "nao_iniciada"
  | "em_andamento"
  | "aguardando_informacoes"
  | "entregue"
  | "em_aprovacao"
  | "em_ajustes"
  | "concluida"
  | "cancelada";

/** O status da subtarefa — a unidade real de trabalho. */
export type SubtaskStatus =
  | "nao_iniciada"
  | "em_andamento"
  | "aguardando_informacoes"
  | "enviada_aprovacao"
  | "em_ajustes"
  | "concluida";

/** Para onde a aprovação vai no fim. Não é o caminho: toda aprovação passa
 *  primeiro pela rodada interna. */
export type TipoAprovacao = "interna" | "cliente";

export type EscopoRodada = "interna" | "cliente";

/**
 * O que passa por uma rodada de aprovação (migration 0030).
 *
 * **Os três têm dono.** A 0030 criou o par e recusou `post` e `deliverable`
 * de propósito, com a frase "quem acrescentar o tipo acrescenta a regra na
 * mesma migration"; a 0032 cumpriu isso para o post e a 0033 para o
 * entregável. A frase fica de pé assim mesmo: ela é a regra para o quarto
 * tipo, se um dia existir.
 */
export type TipoDeConteudo = "subtask" | "post" | "deliverable";

/**
 * Os sete estados de um conteúdo do cliente (`content_status` no Postgres).
 *
 * Três chaves se escrevem igual às de task e de subtarefa
 * (`aguardando_informacoes`, `em_aprovacao`), e é de propósito: o cliente e a
 * equipe usam a mesma palavra para a mesma coisa, e um selo só evita dois
 * amarelos diferentes na mesma tela.
 */
export type ContentStatus =
  | "aguardando_informacoes"
  | "em_producao"
  | "em_aprovacao"
  | "ajustes"
  | "aprovado"
  | "rejeitado"
  | "stand_by";

/**
 * O FORMATO de um item do acervo (0096).
 *
 * São três e não mais, e a diferença entre eles é ONDE o conteúdo mora: o
 * playbook em `academy_playbook_versoes`, o e-book em `academy_arquivos`, o
 * curso em `academy_modulos`/`academy_aulas`.
 */
export type AcademyTipo = "playbook" | "ebook" | "curso";

/** O que uma aula de curso É. O ícone e o jeito de abrir saem daqui. */
export type AcademyAulaTipo = "video" | "texto" | "pdf" | "link" | "exercicio";

/**
 * O QUE O ARQUIVO DE UM ITEM DO ACERVO E (0102), e nao so que extensao ele tem.
 *
 * E enum e nao texto pela razao de `posts.midia`: e ele que decide qual tela
 * aparece por cima -- visualizador de PDF, iframe ou botao de abrir fora --, e
 * um `'HTML'` com caixa trocada faria a tela cair no ramo errado sem erro
 * nenhum.
 *
 * **`link` entrou na 0115** porque metade do acervo de apoio da agencia e
 * Google Docs, Slides e Sheets, que nao se sobem a bucket nenhum. Sem o
 * terceiro valor, um Google Doc gravado como `pdf` sairia com "Baixar"
 * apontando para o Drive e "PDF" escrito embaixo do nome.
 *
 * O nome do tipo guarda o "ebook" de quando ele era so do e-book, pela razao
 * de `prazo` e de `dias_uteis`: renomear tipo em uso e migration arriscada, e
 * ninguem que usa o sistema ve este nome.
 */
export type AcademyEbookFormato = "pdf" | "html_interativo" | "link";

/**
 * O tipo do material no modelo ANTIGO (0017), que a 0096 converteu.
 *
 * Ele fica como `pf_tipo` ficou na 0034: o enum continua no banco porque
 * `alter type ... drop value` não existe no Postgres, e nenhuma coluna aponta
 * para ele. **Nenhuma tela do produto o lê** — o de-para para
 * `AcademyAulaTipo` está no PASSO 14 da 0096, e os dois enums compartilham
 * DOIS valores, não quatro: foi essa frase errada num comentário que fez a
 * primeira versão daquela migration ser recusada ao ser aplicada.
 */
export type MaterialTipo =
  | "video"
  | "artigo"
  | "pdf"
  | "curso_externo"
  | "template"
  | "aula_interna";

export type RecCategoria =
  | "filme"
  | "serie"
  | "livro"
  | "curso"
  | "ferramenta"
  | "podcast"
  | "referencia"
  | "outro";

/**
 * O desfecho de uma rodada.
 *
 * **`rejeitada` entrou na migration 0032, e vale para MATERIAL.** O Portal tem
 * três botões — Aprovar, Rejeitar, Solicitar ajustes — e os dois últimos não
 * são a mesma decisão: um diz "mude isto e volte", o outro diz "não". Post e
 * entregável de campanha aceitam os três, porque os dois usam
 * `content_status`, que tem `rejeitado`. Etapa de demanda continua com dois
 * desfechos, e o banco recusa `rejeitada` nela: não existe `subtask_status`
 * que signifique recusada.
 */
export type StatusRodada =
  | "pendente"
  | "aprovada"
  | "ajustes_solicitados"
  | "rejeitada";

/** As redes em que um post é publicado (`plataforma_social`, 0032). */
/**
 * O que a tela DESENHA (migration 0042).
 *
 * **Não confundir com `posts.formato`**, que é onde o material vai ao ar —
 * Feed, Stories, Reels — e continua texto porque nome comercial de plataforma
 * muda a cada temporada. Estes três não mudam: ou é uma imagem, ou são várias
 * em ordem, ou toca.
 *
 * É enum e não texto porque decide qual editor aparece: um `"Carrossel"` com
 * C maiúsculo faria a faixa de slides sumir sem erro nenhum.
 */
export type PostMidia = "imagem" | "carrossel" | "video";

/** Um slide de carrossel, dentro de `post_versions.arquivos`. */
export type ArquivoDaVersao = {
  url: string;
  thumbnail_url?: string | null;
  nome?: string | null;
};

export type PlataformaSocial =
  | "instagram"
  | "facebook"
  | "linkedin"
  | "tiktok"
  | "youtube"
  | "twitter"
  | "pinterest";

/**
 * O que se mede do social de um mês (`metrica_social`, 0150).
 *
 * **É ENUM E NÃO TEXTO LIVRE**, pela razão de `deliverables.tipo` (0122) e de
 * `posts.midia` (0042): é a dimensão por onde a tela agrupa e compara, e com
 * texto livre "Curtidas" e "curtidas" viram duas linhas do mesmo número — o
 * total sai plausível e errado, que é o modo de falha desta casa.
 *
 * **E `seguidores` é o único ESTOQUE da lista.** Os outros nove são FLUXO: o
 * alcance de outubro é o alcance de outubro, e somá-lo com o de setembro dá a
 * soma de dois meses. Seguidor não — ele é o total daquele instante, então o
 * que informa é a diferença e nunca a soma. A distinção mora em
 * `lib/dominio/relatorio-do-social.ts`, porque ela decide o DESENHO; uma
 * coluna `eh_estoque` aqui seria a segunda verdade sobre o mesmo fato.
 */
export type MetricaSocial =
  | "alcance"
  | "impressoes"
  | "visualizacoes"
  | "curtidas"
  | "comentarios"
  | "compartilhamentos"
  | "salvamentos"
  | "cliques"
  | "visitas_perfil"
  | "seguidores";

/** De onde veio o número: digitado pela social media, ou puxado da rede. */
export type FonteDaMetrica = "manual" | "integracao";

/**
 * O papel de um elo da corrente do social (`social_flow_papel`, 0087).
 *
 * **ELE EXISTE PARA O PRODUTO PARAR DE PERGUNTAR PELO NOME.** Até a 0087 a
 * corrente era fixa — Pauta, Conteúdo, Layout, Envio, Programar — e 'Envio'
 * podia ser uma palavra: ela aparecia escrita em SEIS comparações. Com fluxos
 * editáveis, um que chame aquele elo de "Entrega" ficaria sem portão do
 * cliente nenhum, sem erro em lugar nenhum.
 *
 * As duas razões que a 0076 escreveu para excluir o Envio e o Programar da
 * lista de portões viraram dados:
 *
 * - `producao` — o trabalho de alguém. PODE virar portão do cliente.
 * - `entrega` — ela É o portão: enviar ao cliente É abrir a rodada dele
 *   (0032). Uma por fluxo, nem zero nem duas.
 * - `pos_entrega` — vem DEPOIS da decisão. Pôr o cliente para aprová-la seria
 *   pedir o aval de um trabalho que só existe porque ele já aprovou.
 */
export type SocialFlowPapel = "producao" | "entrega" | "pos_entrega";

/**
 * O ciclo de vida da campanha como PROJETO (`campaign_status`, 0033).
 *
 * Distinto de `ContentStatus`, e de propósito: aquele é o estado de uma peça
 * no fluxo de aprovação, este é o da campanha inteira. "Em aprovação" não quer
 * dizer nada sobre uma campanha; "finalizada" não quer dizer nada sobre um
 * arquivo.
 */
export type CampaignStatus =
  | "planejamento"
  | "ativa"
  | "finalizada"
  | "cancelada";

/**
 * De que TIPO e cada peca de campanha (migration 0122).
 *
 * Decisao do usuario: uma campanha pode ter "10 posts estaticos, 5
 * carrosseis, 3 videos, 15 stories, 2 banners e 1 landing page", com a
 * quantidade variando a cada uma.
 *
 * **E enum e nao texto livre** porque ele e a dimensao por onde o resumo da
 * agencia agrupa: com texto, "Estatico" e "estatico" viram duas linhas do
 * mesmo material, e o relatorio passa a contar errado sem nada dizendo.
 */
export type DeliverableTipo =
  | "estatico"
  | "carrossel"
  | "video"
  | "story"
  | "banner"
  | "landing"
  | "outro";

/**
 * Um nó da árvore que o template guarda em `estrutura_json`.
 *
 * `itens` presente e vazio, com `quantidade`, é o caso do Feed/Storys: quantos
 * são se decide na criação da campanha, porque muda a cada mês. A tela lê esse
 * número como sugestão e gera "Feed/Story 1", "Feed/Story 2" — escrever quinze
 * linhas iguais no template seria fixar um número que nunca é o mesmo.
 */
export type NoDoTemplate = {
  nome: string;
  itens?: NoDoTemplate[];
  quantidade?: number;
};

export type EstruturaDeTemplate = NoDoTemplate[];

/**
 * Uma pergunta do roteiro de briefing (0068).
 *
 * O roteiro existe porque um campo de texto livre chamado "descreva o que você
 * precisa" devolve "uma arte pro insta", e a primeira mensagem da conversa é
 * sempre a mesma pergunta.
 */
export type CampoDoRoteiro = {
  chave: string;
  rotulo: string;
  tipo: "texto" | "texto_longo" | "escolha" | "data";
  obrigatorio?: boolean;
  opcoes?: string[];
  ajuda?: string;
};

/**
 * Uma linha da composição: deste tipo, tantos, neste formato e nesta medida.
 *
 * `formato` e `dimensoes` entraram na 0125 e são TEXTO, pela razão de
 * `posts.formato` (0032): o vocabulário muda a cada temporada de produto das
 * plataformas, e metade do que a agência combina é proporção ou nome de papel.
 *
 * **Eles são do TIPO e não da peça**, e é por isso que moram ao lado da
 * quantidade: "dez estáticos em 1080x1350" é uma linha, não dez.
 *
 * ---------------------------------------------------------------------------
 * **ELA MORA AQUI DESDE A 0138, e é a razão de `CampoDoRoteiro` morar aqui:**
 * ela passou a ser a forma de uma COLUNA `jsonb` — `client_requests.composicao`
 * —, e a forma de um jsonb mora ao lado da tabela que o guarda.
 *
 * `lib/dominio/campanhas.ts` a reexporta, então todo importador antigo
 * continua valendo. O que ela NÃO é: a forma de `campaign_composicao` (0122),
 * que é tabela normalizada porque é consultada item a item.
 * ---------------------------------------------------------------------------
 */
export type LinhaDaComposicao = {
  tipo: DeliverableTipo;
  quantidade: number;
  formato: string;
  dimensoes: string;
};

export type NotificationTipo =
  | "task"
  | "aprovacao"
  | "academy"
  | "recomendacao"
  | "full_days"
  | "equipe"
  | "cliente"
  | "sistema"
  // 0055: o aviso de que você entrou num evento.
  | "evento"
  // 0068: o pedido que o cliente abriu pelo Portal, e o que acontece com ele.
  | "solicitacao"
  // 0069: o equipamento que passou para a sua mao, e o que acontece com ele.
  | "comodato";
// 0143: o Financeiro pediu a sua nota fiscal do mês. Tipo próprio e não o;

/** O que o evento é. Decide a cor quando `events.cor` não diz outra coisa. */
export type EventoTipo =
  | "evento_fullers"
  | "convencao"
  | "feira"
  | "lancamento"
  | "reuniao"
  | "treinamento"
  | "feriado_cliente"
  | "outro";

/**
 * A UNICA origem da `calendar_events`.
 *
 * O nome dela é o que a view escreve na coluna `tipo`, e é por isso que ele
 * fica em INGLÊS de um lado e em português do outro: aqui é valor de dado, e
 * o rótulo que a pessoa lê sai de `ROTULOS_DE_TIPO_DE_EVENTO`.
 *
 * ---------------------------------------------------------------------------
 * ERAM OITO, E A 0105 DEIXOU UMA — decisão do usuário: *"ele deve ser apenas
 * para eventos que serao lancados nele, nada de outros abas"*.
 *
 * `task` e `subtarefa` saíram na 0077, `etapa_de_post` na 0088, e `ausencia`,
 * `post`, `campanha`, `entregavel` e `fase_de_social` na 0105. **Cada uma
 * saiu da VIEW e do TIPO no mesmo commit**, e as duas metades importam: um
 * valor que a view não escreve mais é um filtro que o compilador aceitaria e
 * o banco responderia com zero linhas, calado.
 *
 * **A UNIÃO DE UM VALOR É O QUE PEGA QUEM MEXER NISTO.** Ela não é churn: foi
 * a camada deixada para trás na 0088 que custou a 0090 — o `in("tipo",
 * camadas)` da tela filtrando fora exatamente as linhas que a migration
 * acabara de criar, sem erro em lugar nenhum. Com um valor só, acrescentar
 * uma origem obriga a mexer aqui, e mexer aqui obriga a mexer na tela.
 *
 * ---------------------------------------------------------------------------
 * E A SEGUNDA VOLTOU NA 0130, por decisao do usuario: os aniversarios da
 * equipe, derivados de `team_members.data_nascimento`.
 *
 * ELA NAO VEM DA VIEW, e e a unica origem do calendario que nunca veio: o
 * nome mora em `profiles`, cuja policy de SELECT e `own or is_gestor()` --
 * um `join` dentro de uma view `security_invoker` derrubaria, para um
 * colaborador, toda linha que nao e a dele. Quem a devolve e
 * `aniversarios_do_periodo()`, `security definer` com `is_staff()` escrito a
 * mao na porta. A razao inteira esta no cabecalho da 0130.
 *
 * O aviso acima continua valendo palavra por palavra: este tipo e o
 * interruptor, e ele so tem dois valores porque sao duas as origens.
 * ---------------------------------------------------------------------------
 */
/**
 * A ORIGEM de uma linha do Calendario Full.
 *
 * `evento` e o que a view produz; os outros dois nao vem dela e nunca vieram
 * — o aniversario sai de `aniversarios_do_periodo()` (0130) e o feriado de
 * `feriados_do_periodo()` (0151), as duas `security definer`. A razao de cada
 * um nao estar na view esta no cabecalho da migration dele.
 */
export type TipoNoCalendario = "evento" | "aniversario" | "feriado";

export type SkillNivel =
  | "iniciante"
  | "intermediario"
  | "avancado"
  | "especialista";

/**
 * O QUE O EQUIPAMENTO E (migration 0069).
 *
 * Enum e nao texto porque e ele que decide o ICONE quando o equipamento nao
 * tem foto: um "Notebook" com N maiusculo faria o icone sumir sem erro nenhum.
 * E a mesma separacao de `posts.midia` (enum) e `posts.formato` (texto).
 */
export type AssetTipo =
  | "notebook"
  | "desktop"
  | "monitor"
  | "celular"
  | "tablet"
  | "camera"
  | "lente"
  | "microfone"
  | "iluminacao"
  | "tripe"
  | "headset"
  | "teclado"
  | "mouse"
  | "hd_externo"
  | "acessorio"
  | "outro";

/** Onde o equipamento esta. Escrito pelo emprestimo, nunca pela tela. */
export type AssetStatus =
  | "disponivel"
  | "emprestado"
  | "manutencao"
  | "baixado";

/** Quatro degraus, e nao cinco: escala com meio-degrau duas pessoas leem diferente. */
export type AssetEstado = "novo" | "bom" | "regular" | "ruim";

/** Cada linha da folha corrida do equipamento. */
export type AssetEventoTipo =
  | "cadastrado"
  | "emprestado"
  | "aceito"
  | "devolvido"
  | "manutencao"
  | "baixado"
  | "problema"
  | "voltou";

export type HrTipo = "ferias" | "licenca" | "ausencia";
export type HrStatus = "pendente" | "aprovada" | "reprovada" | "cancelada";
/**
 * De onde veio o registro (migration 0037).
 *
 * `solicitacao` é o caminho de sempre: a pessoa propõe, o sócio responde.
 * `lancamento_retroativo` é a gestão registrando um período que já aconteceu,
 * que nasce aprovado e não passa por fila nenhuma. `importacao` é o mesmo
 * fato vindo de um arquivo, e existe separado para a auditoria saber
 * distinguir os dois.
 */
export type HrOrigem = "solicitacao" | "lancamento_retroativo" | "importacao";

/**
 * Como uma demanda recorrente se materializa (migration 0040).
 *
 * `mensal_agrupada`: uma task por mês, com uma etapa por ocorrência dentro
 * dela — o modo certo para trabalho diário, porque o board mostra uma linha
 * por mês e não trinta. `task_por_ocorrencia`: uma task inteira a cada
 * repetição, com as etapas do modelo dentro.
 */
export type RecorrenciaModo = "mensal_agrupada" | "task_por_ocorrencia";
export type RecorrenciaFrequencia =
  | "diaria"
  | "semanal"
  | "quinzenal"
  | "mensal";
/** Mensal ou trimestral: como o feedback de desenvolvimento é gerado (0075). */
export type FeedbackPeriodicidade = "mensal" | "trimestral";

/**
 * Os seis estados de um relatório de feedback (0075).
 *
 * `dados_insuficientes` e `descartado` são desfechos e não erros: o primeiro
 * diz que o período não tinha o que dizer, o segundo que a gestão leu e não
 * enviou. Sem os dois, a ausência de relatório significaria duas coisas
 * diferentes e ninguém saberia qual.
 *
 * **Só `enviado` chega à pessoa**, e quem garante é `feedback_reports_select`.
 */
export type FeedbackStatus =
  | "gerando"
  | "rascunho"
  | "revisado"
  | "enviado"
  | "descartado"
  | "dados_insuficientes";

export type PresencaStatus =
  | "presente"
  | "remoto"
  | "ferias"
  | "licenca"
  | "ausente"
  | "folga"
  | "feriado";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      erros_do_servidor: {
        Row: {
          id: number;
          digest: string | null;
          mensagem: string | null;
          pilha: string | null;
          caminho: string | null;
          metodo: string | null;
          rota: string | null;
          criado_em: string;
        };
        Insert: {
          id?: never;
          digest?: string | null;
          mensagem?: string | null;
          pilha?: string | null;
          caminho?: string | null;
          metodo?: string | null;
          rota?: string | null;
          criado_em?: string;
        };
        Update: {
          id?: never;
          digest?: string | null;
          mensagem?: string | null;
          pilha?: string | null;
          caminho?: string | null;
          metodo?: string | null;
          rota?: string | null;
          criado_em?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          email: string;
          nome: string;
          role: UserRole;
          avatar_url: string | null;
          ativo: boolean;
          deve_trocar_senha: boolean;
          created_at: string;
        };
        Insert: {
          id: string;
          email: string;
          nome: string;
          role?: UserRole;
          avatar_url?: string | null;
          ativo?: boolean;
          deve_trocar_senha?: boolean;
          created_at?: string;
        };
        Update: {
          email?: string;
          nome?: string;
          role?: UserRole;
          avatar_url?: string | null;
          ativo?: boolean;
          deve_trocar_senha?: boolean;
        };
        Relationships: [];
      };
      clients: {
        Row: {
          id: string;
          nome_empresa: string;
          /**
           * O endereco do portal: /portal/<slug>. Unico, gerado do nome pelo
           * gatilho `clients_slug` (migration 0009). Nulo so no instante entre
           * o insert e o gatilho -- nenhuma linha gravada chega ao cliente sem
           * slug --, mas fica nulavel aqui porque o Insert pode omiti-lo.
           */
          slug: string | null;
          nome_contato: string | null;
          email_contato: string | null;
          telefone: string | null;
          drive_folder_id: string | null;
          sigla_task: string | null;
          segmento: string | null;
          responsavel_atendimento_id: string | null;
          redator_id: string | null;
          observacoes: string | null;
          /**
           * A foto de perfil da empresa no portal (0031, desenhada desde a
           * 0063). Continua editável pelo cliente, ao contrário da capa: o
           * logo é a marca dele.
           */
          logo_url: string | null;
          /**
           * A capa do portal daquele cliente (0063). Caminho no bucket
           * `campanhas-arquivos`, com o id do cliente na frente. **Só a
           * agência escreve** — `protect_client_columns` devolve o valor
           * antigo para o cliente.
           */
          capa_url: string | null;
          /**
           * Esta conta abre pedido pelo Portal? (0068)
           *
           * Default TRUE — o contrário faria o módulo nascer invisível para
           * todo cliente e a agência concluir que ele não funciona. Desligar é
           * ato de alguém, conta por conta, e serve para quem combinou que
           * tudo passa pelo Atendimento por telefone.
           */
          aceita_solicitacoes: boolean;
          ativo: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          nome_empresa: string;
          /** Omita e o gatilho gera a partir do nome. */
          slug?: string | null;
          nome_contato?: string | null;
          email_contato?: string | null;
          telefone?: string | null;
          drive_folder_id?: string | null;
          sigla_task?: string | null;
          segmento?: string | null;
          responsavel_atendimento_id?: string | null;
          redator_id?: string | null;
          observacoes?: string | null;
          logo_url?: string | null;
          capa_url?: string | null;
          aceita_solicitacoes?: boolean;
          ativo?: boolean;
          created_at?: string;
        };
        Update: {
          nome_empresa?: string;
          slug?: string | null;
          nome_contato?: string | null;
          email_contato?: string | null;
          telefone?: string | null;
          drive_folder_id?: string | null;
          sigla_task?: string | null;
          segmento?: string | null;
          responsavel_atendimento_id?: string | null;
          redator_id?: string | null;
          observacoes?: string | null;
          logo_url?: string | null;
          capa_url?: string | null;
          aceita_solicitacoes?: boolean;
          ativo?: boolean;
        };
        Relationships: [];
      };

      /**
       * O que cada pessoa do cliente quer receber (migration 0031).
       *
       * Sem `user_id` no Update: a linha e' da pessoa, e a policy fecha em
       * `auth.uid()` nas quatro operacoes. Deixar a coluna editavel seria
       * oferecer no tipo um caminho que o banco recusa.
       */
      client_notification_prefs: {
        Row: {
          id: string;
          user_id: string;
          novo_conteudo: boolean;
          novo_comentario: boolean;
          lembrete_pendencias: boolean;
          frequencia: "imediato" | "diario" | "nunca";
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          novo_conteudo?: boolean;
          novo_comentario?: boolean;
          lembrete_pendencias?: boolean;
          frequencia?: "imediato" | "diario" | "nunca";
        };
        Update: {
          novo_conteudo?: boolean;
          novo_comentario?: boolean;
          lembrete_pendencias?: boolean;
          frequencia?: "imediato" | "diario" | "nunca";
        };
        Relationships: [];
      };

      /**
       * Quem entrou no portal, quando, e o que abriu (migration 0031).
       *
       * SEM Update e SEM Delete, como `client_portal_views`: registro que o
       * proprio registrado reescreve nao e' registro. O banco tambem nao cria
       * policy para nenhum dos dois.
       */
      client_access_log: {
        Row: {
          id: string;
          user_id: string;
          client_id: string;
          acao: "login" | "visualizou_item" | "download";
          entity_type: string | null;
          entity_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          client_id: string;
          acao: "login" | "visualizou_item" | "download";
          entity_type?: string | null;
          entity_id?: string | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };

      /**
       * Quem da equipe abriu o portal de qual cliente. Sem Update alem de
       * encerrar, e sem Delete: registro de auditoria nao se apaga pela
       * aplicacao (migration 0009 nao cria policy de DELETE).
       */
      /**
       * Os padroes de fluxo de UM cliente (migration 0064).
       *
       * Uma linha por cliente (`client_id` e unico). **O atendimento da conta
       * e o texto de particularidades NAO moram aqui** — sao
       * `clients.responsavel_atendimento_id` e `clients.observacoes`, que ja
       * existiam: uma segunda coluna com o mesmo papel divergiria em silencio
       * da que o aviso do Portal usa.
       *
       * `updated_at` fica fora de `Insert` e de `Update`: quem escreve e o
       * trigger `client_flow_defaults_touch`.
       */
      /**
       * As vertentes, áreas ou unidades de negócio de uma conta (0118).
       *
       * Elas NÃO se apagam — a tabela nasce sem policy de DELETE. O que não
       * serve mais fica `ativa = false`: sai do seletor da task e continua
       * valendo para as demandas que já apontam para ela, senão o relatório
       * por vertente perderia o recorte do que já foi entregue.
       */
      /**
       * AS PASTAS DO ACERVO DE MARCA de cada conta (migration 0139).
       *
       * Montadas pela gestão no portal do cliente e lidas por ele. **Dois
       * níveis e nunca três** — `client_folders_dois_niveis` recusa o neto,
       * pela razão de `deliverables_dois_niveis` (0033).
       */
      client_folders: {
        Row: {
          id: string;
          client_id: string;
          /** Nulo é pasta de topo. Com dois níveis o ciclo é impossível. */
          pasta_pai_id: string | null;
          nome: string;
          /** Escolhida por quem monta, não alfabética. */
          ordem: number;
          criado_por: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          pasta_pai_id?: string | null;
          nome: string;
          ordem?: number;
          criado_por?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          nome?: string;
          ordem?: number;
          pasta_pai_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      /**
       * OS ARQUIVOS DO ACERVO DE MARCA (migration 0139).
       *
       * `url` guarda o caminho no bucket `biblioteca-arquivos` **ou** um
       * endereço `https://` — a forma de `subtask_entregas`, e quem decide o
       * rótulo do botão é a própria string.
       *
       * **`client_id` fica fora de `Insert` e de `Update`**: ele é escrito por
       * `client_files_herda_a_conta` a partir da pasta, e o que é
       * consequência não se digita — a forma de `posts.arte_url`.
       */
      client_files: {
        Row: {
          id: string;
          client_id: string;
          folder_id: string;
          nome: string;
          url: string;
          descricao: string | null;
          /** Nulo no link: um Google Doc não tem tamanho a afirmar. */
          tamanho: number | null;
          ordem: number;
          enviado_por: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          folder_id: string;
          nome: string;
          url: string;
          descricao?: string | null;
          tamanho?: number | null;
          ordem?: number;
          enviado_por?: string | null;
          created_at?: string;
        };
        Update: {
          nome?: string;
          descricao?: string | null;
          ordem?: number;
          folder_id?: string;
        };
        Relationships: [];
      };
      client_vertentes: {
        Row: {
          id: string;
          client_id: string;
          nome: string;
          /** Passo de dez, para inserir no meio sem renumerar o resto. */
          ordem: number;
          ativa: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          nome: string;
          ordem?: number;
          ativa?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          nome?: string;
          ordem?: number;
          ativa?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      /**
       * O escopo do contrato MENSAL de uma conta (migration 0149).
       *
       * Uma linha por item do que foi contratado — "Posts no feed", 12. Ela e
       * digitada UMA VEZ por conta, e nao se apaga: desativa-se, senao o
       * consumo de todo mes que aponta para o item vai junto.
       */
      client_scope_items: {
        Row: {
          id: string;
          client_id: string;
          descricao: string;
          quantidade: number;
          /** Opcional: "horas", "GB". Nulo quer dizer que a descricao e a unidade. */
          unidade: string | null;
          /** Passo de dez, para inserir no meio sem renumerar o resto. */
          ordem: number;
          // De qual vertente da conta é o item (0234). Nulo = da conta toda.
          vertente_id: string | null;
          ativo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          descricao: string;
          quantidade: number;
          unidade?: string | null;
          ordem?: number;
          vertente_id?: string | null;
          ativo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          descricao?: string;
          quantidade?: number;
          unidade?: string | null;
          ordem?: number;
          vertente_id?: string | null;
          ativo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      /**
       * Quanto de um item do escopo a conta usou em UM mes (migration 0149).
       *
       * **`usado` PODE passar de `quantidade`**, e o `check` so cobra que ele
       * nao seja negativo: um teto aqui esconderia o mes em que o cliente
       * pediu mais do que contratou, que e a conversa que o bloco do portal
       * existe para abrir.
       *
       * **`competencia` e sempre o dia 1**, carimbada por gatilho — a forma de
       * `finance_entries.competencia` (0013): sem isso "novembro" depende de
       * qual dia alguem digitou.
       */
      client_scope_usage: {
        Row: {
          id: string;
          item_id: string;
          competencia: string;
          usado: number;
          observacao: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          item_id: string;
          competencia: string;
          usado?: number;
          observacao?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          item_id?: string;
          competencia?: string;
          usado?: number;
          observacao?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      client_flow_defaults: {
        Row: {
          id: string;
          client_id: string;
          aprovador_interno_id: string | null;
          pasta_entrega_url: string | null;
          prazo_aprovacao_cliente_dias: number;
          /**
           * O fluxo de social que os meses desta conta usam por padrão
           * (migration 0087).
           *
           * **Ele substituiu `social_aprovacoes`**, que era um `text[]` com os
           * nomes dos elos que esta conta aprovava (0076). A coluna foi
           * APAGADA e não aposentada ao lado — duas listas dizendo quais
           * etapas vão ao cliente seriam duas verdades, e no dia em que uma
           * divergisse o portal mostraria um portão que a corrente não tem.
           *
           * Nulo vale o padrão da casa, e o MÊS pode escolher outro: a ordem é
           * mês → conta → casa, que é a de `coalesce(etapa, padrão)` (0041).
           */
          social_flow_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          aprovador_interno_id?: string | null;
          pasta_entrega_url?: string | null;
          prazo_aprovacao_cliente_dias?: number;
          social_flow_id?: string | null;
        };
        Update: {
          aprovador_interno_id?: string | null;
          pasta_entrega_url?: string | null;
          prazo_aprovacao_cliente_dias?: number;
          social_flow_id?: string | null;
        };
        Relationships: [];
      };
      /**
       * Quem exerce cada funcao nesta conta (migration 0064).
       *
       * E o que faz um workflow GLOBAL com etapa apontando para "Redator"
       * servir todos os clientes. `unique (client_id, funcao)` e o que da UMA
       * resposta a "quem e o Redator da Mundo Verde?".
       *
       * **Sem Update**: trocar a pessoa de uma funcao e um upsert pela chave
       * `(client_id, funcao)`, e tirar a funcao e um delete. Um Update que
       * aceitasse `funcao` deixaria renomear a chave de uma linha para uma
       * funcao que ja tem dono, e a recusa sairia do indice.
       */
      client_function_defaults: {
        Row: {
          id: string;
          client_id: string;
          funcao: TeamFuncao;
          user_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          funcao: TeamFuncao;
          user_id: string;
        };
        Update: { user_id?: string };
        Relationships: [];
      };
      /**
       * A nota fiscal da pessoa (0065).
       *
       * `status`, `motivo_recusa`, `decidido_*`, `pagamento` e
       * `finance_entry_id` ficam FORA de `Insert` e de `Update`, e é a mesma
       * decisão do cronômetro da subtarefa: quem escreve essas colunas é o
       * banco — a policy exige o sócio, o trigger carimba quem decidiu, e a
       * despesa nasce da transição. Deixá-las aqui faria a tela oferecer uma
       * escrita que o Postgres recusa, e o erro chegaria em inglês.
       *
       * Decidir passa pela action `decidirNota`, que chama o update com o
       * cliente do próprio sócio — o RLS continua valendo.
       */
      team_invoices: {
        Row: {
          id: string;
          user_id: string;
          competencia: string;
          valor: number;
          numero: string | null;
          arquivo_url: string;
          observacoes: string | null;
          status: NfStatus;
          motivo_recusa: string | null;
          decidido_por: string | null;
          decidido_em: string | null;
          pagamento: string | null;
          finance_entry_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          competencia: string;
          valor: number;
          numero?: string | null;
          arquivo_url: string;
          observacoes?: string | null;
        };
        Update: {
          valor?: number;
          numero?: string | null;
          arquivo_url?: string;
          observacoes?: string | null;
          /** Só o sócio escreve — a policy e o trigger é que decidem. */
          status?: NfStatus;
          motivo_recusa?: string | null;
          pagamento?: string | null;
        };
        Relationships: [];
      };
      /**
       * Cada vez que o sócio pediu as notas fiscais de um mês (0066).
       *
       * **Sem `Update` e sem `Delete`, e é o desenho**: o pedido é o registro
       * de uma coisa que aconteceu — oito pessoas receberam o aviso —, e
       * apagar a linha não desfaz os avisos. A mesma forma de
       * `client_portal_views` e do `audit_log`.
       *
       * Quem escreve é `solicitar_notas_do_mes()`, não um insert da tela: o
       * registro e os N avisos são uma transação só. `quantas_pessoas` fica
       * fora do `Insert` por isso — a função é que conta.
       */
      invoice_requests: {
        Row: {
          id: string;
          competencia: string;
          solicitado_por: string;
          quantas_pessoas: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          competencia: string;
          solicitado_por: string;
        };
        Update: never;
        Relationships: [];
      };
      /**
       * Quem já fechou o pop-up de qual pedido de nota (0143).
       *
       * **É do PEDIDO e não do mês**, e a diferença é a 0066: cobrar de novo é
       * um fato próprio, então a segunda cobrança traz o aviso de volta para
       * quem dispensou a primeira e continua devendo.
       *
       * **Sem `Update` e sem `Delete`**, como as policies: não existe "quero o
       * pop-up de volta", e reescrever a data de uma dispensa não responde
       * pergunta de ninguém. `dispensado_em` fica fora do `Insert` porque quem
       * o escreve é o `default` da coluna.
       */
      invoice_request_dismissals: {
        Row: {
          request_id: string;
          user_id: string;
          dispensado_em: string;
        };
        Insert: {
          request_id: string;
          user_id: string;
        };
        Update: never;
        Relationships: [];
      };
      /**
       * Os tipos de pedido, com o roteiro de briefing (0068).
       *
       * `campos_json` é um ARRAY, e um `check` no banco garante isso: um objeto
       * gravado ali não quebra nada na hora — ele quebra na tela do cliente,
       * que faz `.map()` no que veio e mostra um formulário sem campo nenhum,
       * sem erro e sem log.
       */
      request_types: {
        Row: {
          id: string;
          nome: string;
          descricao: string | null;
          icone: string | null;
          campos_json: CampoDoRoteiro[];
          /**
           * Que frente de produção este tipo implica (0148), ou nulo.
           *
           * É dela que `client_requests.frente` sai na abertura: a tela
           * pergunta o TIPO, uma vez, e a frente vem junto — os três cartões
           * de frente da 0124 saíram com a seção "Onde isso entra". Ela é
           * COLUNA e não um de-para na tela pela razão da 0087: o catálogo é
           * editável sem deploy, e um mapa escrito no cliente deixaria o tipo
           * novo sem frente nenhuma, calado.
           */
          frente: SolicitacaoFrente | null;
          ordem: number;
          ativo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          nome: string;
          descricao?: string | null;
          icone?: string | null;
          campos_json?: CampoDoRoteiro[];
          frente?: SolicitacaoFrente | null;
          ordem?: number;
          ativo?: boolean;
        };
        Update: {
          nome?: string;
          descricao?: string | null;
          icone?: string | null;
          campos_json?: CampoDoRoteiro[];
          frente?: SolicitacaoFrente | null;
          ordem?: number;
          ativo?: boolean;
        };
        Relationships: [];
      };
      /**
       * O pedido que o cliente abre pelo Portal (0068).
       *
       * **`status`, `criado_por`, `motivo_recusa` e `decidida_em` ficam FORA do
       * `Insert`**, e não é economia de digitação: o trigger
       * `client_requests_normaliza` reescreve os quatro quando quem escreve não
       * é da equipe, então tentar gravá-los é erro de tipo antes de ser uma
       * escrita que o banco descarta em silêncio. É a forma das duas colunas do
       * cronômetro.
       *
       * **`data_desejada` é DESEJO, nunca compromisso.** O que a agência assume
       * é `tasks.data_fim`, e a conversão não copia um no outro.
       */
      assets: {
        Row: {
          id: string;
          codigo: string | null;
          tipo: AssetTipo;
          nome: string;
          marca: string | null;
          modelo: string | null;
          numero_serie: string | null;
          status: AssetStatus;
          estado: AssetEstado;
          data_aquisicao: string | null;
          /** So a gestao LE: `assets_select` fecha em is_gestor() (0069). */
          valor_aquisicao: number | null;
          nota_fiscal_url: string | null;
          foto_url: string | null;
          observacoes: string | null;
          motivo_baixa: string | null;
          /** A FICHA TECNICA (0070), `text` porque a unidade faz parte do que se
           *  le: "16 GB", "512 GB SSD", "Intel i7-1165G7". Vazia em tudo que
           *  nao e computador, e a TELA e quem decide mostrar. */
          memoria_ram: string | null;
          processador: string | null;
          placa_de_video: string | null;
          armazenamento: string | null;
          criado_por: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          /** Em branco vira FCK-0000 pela sequence, no trigger. */
          codigo?: string | null;
          tipo: AssetTipo;
          nome: string;
          marca?: string | null;
          modelo?: string | null;
          numero_serie?: string | null;
          estado?: AssetEstado;
          data_aquisicao?: string | null;
          valor_aquisicao?: number | null;
          nota_fiscal_url?: string | null;
          foto_url?: string | null;
          observacoes?: string | null;
          memoria_ram?: string | null;
          processador?: string | null;
          placa_de_video?: string | null;
          armazenamento?: string | null;
          criado_por?: string | null;
        };
        Update: {
          codigo?: string | null;
          tipo?: AssetTipo;
          nome?: string;
          marca?: string | null;
          modelo?: string | null;
          numero_serie?: string | null;
          /** `emprestado` nao se escreve a mao: quem o poe la e o emprestimo. */
          status?: AssetStatus;
          estado?: AssetEstado;
          data_aquisicao?: string | null;
          valor_aquisicao?: number | null;
          nota_fiscal_url?: string | null;
          foto_url?: string | null;
          observacoes?: string | null;
          motivo_baixa?: string | null;
          memoria_ram?: string | null;
          processador?: string | null;
          placa_de_video?: string | null;
          armazenamento?: string | null;
        };
        Relationships: [];
      };
      asset_loans: {
        Row: {
          id: string;
          asset_id: string;
          user_id: string;
          data_entrega: string;
          data_prevista_devolucao: string | null;
          data_devolucao: string | null;
          estado_entrega: AssetEstado;
          estado_devolucao: AssetEstado | null;
          acessorios: string | null;
          observacoes_entrega: string | null;
          observacoes_devolucao: string | null;
          termo_corpo: string | null;
          aceito_em: string | null;
          entregue_por: string;
          recebido_por: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          asset_id: string;
          user_id: string;
          data_entrega?: string;
          data_prevista_devolucao?: string | null;
          estado_entrega?: AssetEstado;
          acessorios?: string | null;
          observacoes_entrega?: string | null;
          entregue_por: string;
        };
        Update: {
          /** A devolucao, e so ela. O par data + estado e cobrado por check. */
          data_devolucao?: string | null;
          estado_devolucao?: AssetEstado | null;
          observacoes_devolucao?: string | null;
          recebido_por?: string | null;
          data_prevista_devolucao?: string | null;
          acessorios?: string | null;
          observacoes_entrega?: string | null;
        };
        /**
         * `aceito_em` e `termo_corpo` ficam FORA de Insert e de Update de
         * proposito, como o cronometro da subtarefa: o aceite so entra por
         * `confirmar_recebimento()` e o termo e congelado pelo trigger.
         * Tentar grava-los e erro de tipo antes de ser recusa do banco.
         */
        Relationships: [];
      };
      asset_photos: {
        Row: {
          id: string;
          loan_id: string;
          momento: "entrega" | "devolucao";
          url: string;
          created_at: string;
        };
        Insert: {
          loan_id: string;
          momento: "entrega" | "devolucao";
          url: string;
        };
        Update: never;
        Relationships: [];
      };
      asset_events: {
        Row: {
          id: string;
          asset_id: string;
          loan_id: string | null;
          tipo: AssetEventoTipo;
          texto: string | null;
          estado: AssetEstado | null;
          pessoa_id: string | null;
          registrado_por: string | null;
          created_at: string;
        };
        /** Sem Insert e sem Update: a unica porta sao os triggers (0069). */
        Insert: never;
        Update: never;
        Relationships: [];
      };
      asset_term_template: {
        Row: {
          id: string;
          unica: boolean;
          corpo: string;
          atualizado_por: string | null;
          updated_at: string;
        };
        Insert: never;
        Update: {
          corpo?: string;
          atualizado_por?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      client_requests: {
        Row: {
          id: string;
          client_id: string;
          request_type_id: string | null;
          criado_por: string | null;
          titulo: string;
          /**
           * O briefing do cliente, em texto puro — a metade que a busca lê e a
           * que viaja para `tasks.briefing_texto` na conversão.
           *
           * **O nome ficou**, e é a decisão de `prazo` e de `dias_uteis`:
           * renomear coluna em uso é migration arriscada sem nada em troca, e
           * esta tem quatro leitores. O que ela guarda desde a 0148 é o
           * briefing, e o par dela é `briefing_rico`.
           */
          descricao: string | null;
          /**
           * O MESMO briefing, como documento do TipTap (0148).
           *
           * Decisão do usuário: *"ele tenha espaço para escrever o briefing
           * igual o atendimento da agência. com tabelas, grifando"*. É o par
           * de sempre — `tasks.briefing_rico`/`briefing_texto`,
           * `subtasks.descricao_rica`/`descricao_texto` —, e **as duas andam
           * juntas**: um documento do TipTap sem nada dentro ainda é um
           * parágrafo vazio, então quem decide se há briefing é o TEXTO, e o
           * vazio deixa as duas nulas.
           */
          briefing_rico: Json | null;
          respostas: Record<string, string>;
          data_desejada: string | null;
          /**
           * A campanha a que o pedido pertence, quando ele nasce de uma (0112).
           *
           * O trigger `client_requests_campanha_coerente` recusa a campanha de
           * outra empresa — a RLS impede LER a de outra conta, e nada impedia
           * ESCREVER o uuid dela aqui.
           */
          campaign_id: string | null;
          /**
           * Social ou Campanha (0124), exigida na abertura pelo trigger
           * `client_requests_classificacao`.
           *
           * **Nula no pedido anterior à regra**, e é a decisão da 0015: `not
           * null` quebraria a migration em qualquer ambiente com um deles, e
           * inventar o valor seria inventar o número que o relatório soma. A
           * fila desenha "Sem classificação", que é a verdade.
           */
          frente: SolicitacaoFrente | null;
          /**
           * A vertente da conta a que o pedido pertence (0124, sobre a 0118).
           *
           * Opcional pela razão escrita na 0118: a maioria das contas não tem
           * vertente, e obrigar a escolha faria a pessoa marcar a primeira da
           * lista — pior que não classificar, porque o relatório passaria a
           * contá-la numa frente onde ela não está.
           */
          vertente_id: string | null;
          /**
           * O PERÍODO que o cliente quer para a campanha (0138).
           *
           * Os dois são opcionais e só a tela da frente Campanha os pergunta.
           * Eles **não** são `data_desejada`: aquela é quando ele gostaria de
           * receber um pedido solto, e uma campanha tem período — a mesma
           * coluna para as duas seria a segunda verdade, e a que divergiria é
           * a do pedido de campanha, que é o que o briefing lê.
           *
           * O `check client_requests_periodo_da_campanha` cobra a ordem
           * quando as duas existem; o ramo 5 de
           * `client_requests_classificacao` cobra a frente Campanha.
           */
          campanha_inicio: string | null;
          campanha_fim: string | null;
          /**
           * Quantos materiais de cada tipo o cliente pediu (0138).
           *
           * A forma é `LinhaDaComposicao[]` —
           * `[{tipo, quantidade, formato, dimensoes}]` —, que é a mesma que o
           * formulário de abrir campanha já tem em mãos: uma forma própria
           * aqui obrigaria um de-para entre a tela do cliente e a da agência,
           * e o de-para é onde a quantidade de um tipo se perde.
           *
           * **`jsonb` aqui e tabela normalizada em `campaign_composicao`**
           * (0122), pelo critério de `post_versions.arquivos` respondido duas
           * vezes: aquela é consultada item a item pelo `full outer join` de
           * `composicao_da_campanha()`; esta é escrita de uma vez e lida
           * inteira, e ninguém agrega por tipo entre pedidos.
           */
          composicao: LinhaDaComposicao[] | null;
          status: SolicitacaoStatus;
          motivo_recusa: string | null;
          decidida_em: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          request_type_id?: string | null;
          titulo: string;
          descricao?: string | null;
          briefing_rico?: Json | null;
          respostas?: Record<string, string>;
          data_desejada?: string | null;
          campaign_id?: string | null;
          /**
           * OPCIONAL desde a 0137, e ela já foi obrigatória.
           *
           * O comentário que estava aqui dizia que `client_requests_classificacao`
           * recusava o insert sem ela, *"e um `?` aqui faria a recusa chegar do
           * banco em vez do compilador"*. Aquele ramo do gatilho saiu por
           * decisão do usuário — *"não precisa ser social ou campanha
           * necessariamente"* —, e manter o obrigatório aqui faria o compilador
           * recusar o que o banco passou a aceitar.
           *
           * **E o nulo é EXPLÍCITO e não um `?`:** a terceira opção da tela é a
           * ausência de frente, e ela viaja como `null` — um campo omitido e um
           * campo nulo são a mesma coisa para o Postgres, e não são a mesma
           * coisa para quem lê a chamada.
           */
          frente?: SolicitacaoFrente | null;
          vertente_id?: string | null;
          /**
           * O PERÍODO E A COMPOSIÇÃO da campanha pedida (0138).
           *
           * Os três só viajam na frente Campanha, e o ramo 5 do gatilho é
           * quem recusa o contrário — então o `?` aqui não afrouxa nada: ele
           * diz que o pedido comum não os manda.
           */
          campanha_inicio?: string | null;
          campanha_fim?: string | null;
          composicao?: LinhaDaComposicao[] | null;
        };
        Update: {
          /** Só `is_atendimento()` — a policy de UPDATE não aceita o cliente. */
          status?: SolicitacaoStatus;
          motivo_recusa?: string | null;
          titulo?: string;
          descricao?: string | null;
          briefing_rico?: Json | null;
          request_type_id?: string | null;
          campaign_id?: string | null;
          /**
           * Classificar depois, ou trocar de lado.
           *
           * **Nulo é recusado quando ela já existe** — o trigger não deixa
           * esvaziar a classificação de um pedido classificado, que é a outra
           * metade da 0015: a pasta de entrega é obrigatória na demanda nova E
           * não se apaga na que já tem.
           */
          frente?: SolicitacaoFrente;
          vertente_id?: string | null;
        };
        Relationships: [];
      };
      /**
       * Os anexos do pedido, no bucket privado `solicitacoes-arquivos` (0068).
       *
       * **Sem `Update`, e a tabela também não tem policy de UPDATE**: trocar o
       * arquivo por baixo de um nome que alguém já leu é trocar o destino
       * embaixo de quem o leu. Apaga e põe outro — a decisão de
       * `post_referencias`.
       */
      request_attachments: {
        Row: {
          id: string;
          request_id: string;
          caminho: string;
          nome: string;
          tipo: string | null;
          tamanho: number | null;
          enviado_por: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          request_id: string;
          caminho: string;
          nome: string;
          tipo?: string | null;
          tamanho?: number | null;
          enviado_por?: string | null;
        };
        Update: never;
        Relationships: [];
      };
      /**
       * A conversa do pedido (0068).
       *
       * **Não existe `interno` aqui, e a ausência é a regra do módulo**: tudo o
       * que se escreve é para o cliente ler. Quem precisa falar da agência para
       * dentro fala em `task_comentarios`, na demanda.
       *
       * Sem `Update`: mensagem não se edita nem se apaga, nem pelo sócio. Ela é
       * o combinado entre duas empresas sobre o que vai ser feito, não uma
       * opinião — a razão pela qual rodada de aprovação fechada nunca é
       * reescrita. E `autor_id` fica fora do `Insert` porque o trigger o
       * reescreve: policy não limita coluna.
       */
      request_messages: {
        Row: {
          id: string;
          request_id: string;
          autor_id: string;
          texto: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          request_id: string;
          texto: string;
        };
        Update: never;
        Relationships: [];
      };
      client_portal_views: {
        Row: {
          id: string;
          client_id: string;
          staff_user_id: string;
          iniciado_em: string;
          encerrado_em: string | null;
        };
        Insert: {
          id?: string;
          client_id: string;
          staff_user_id: string;
          iniciado_em?: string;
          encerrado_em?: string | null;
        };
        Update: { encerrado_em?: string | null };
        Relationships: [];
      };
      /**
       * Avisos in-app (migration 0011).
       *
       * SEM Insert: nao existe policy de insert, e a unica porta e a funcao
       * `notificar()` no Postgres. O Update aceita so `lida_em` -- um trigger
       * recusa qualquer outra coluna.
       */
      notifications: {
        Row: {
          id: string;
          user_id: string;
          tipo: NotificationTipo;
          titulo: string;
          corpo: string | null;
          link: string | null;
          origem_id: string | null;
          lida_em: string | null;
          created_at: string;
        };
        Insert: never;
        Update: { lida_em?: string | null };
        Relationships: [];
      };
      /** Pedidos de ferias, licenca e ausencia (migration 0011). */
      /**
       * Quem faz uma etapa (migration 0114).
       *
       * `subtasks.responsavel_id` e a PRIMEIRA pessoa e continua existindo --
       * ela e lida por 524 linhas do produto, e um gatilho a mantem apontando
       * para alguem que de fato faz a etapa. Esta tabela e quem manda.
       *
       * `created_at` fica FORA de `Insert`: a ordem das pessoas sai dele, e
       * quem gravasse a propria data escolheria qual delas e a "primeira".
       */
      subtask_responsaveis: {
        Row: {
          subtask_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          subtask_id: string;
          user_id: string;
        };
        Update: { user_id?: string };
        Relationships: [];
      };
      /**
       * As contas que uma regra de recorrencia atende (migration 0113).
       *
       * `created_at` fica FORA de `Insert`: o default e `now()`, e a ordem das
       * contas sai dele -- quem gravasse a propria data escolheria qual conta
       * e a "primeira" quando a outra for tirada.
       */
      task_recurrence_clients: {
        Row: {
          recurrence_id: string;
          client_id: string;
          created_at: string;
        };
        Insert: {
          recurrence_id: string;
          client_id: string;
        };
        Update: { client_id?: string };
        Relationships: [];
      };
      /** Uma regra de demanda recorrente (migration 0040). */
      task_recurrences: {
        Row: {
          id: string;
          client_id: string;
          nome: string;
          modo: RecorrenciaModo;
          frequencia: RecorrenciaFrequencia;
          dias_semana: number[] | null;
          dia_mes: number | null;
          pular_feriados: boolean;
          data_inicio: string;
          data_fim: string | null;
          antecedencia_dias: number;
          gerar_como_rascunho: boolean;
          // A REGRA (migration 0123): as demandas que esta regra gerar entram
          // no Resumo da Agencia e nas Metricas? Ela muda quando alguem
          // quiser, e o que ja nasceu nao muda junto -- cada demanda carrega
          // a propria resposta em `tasks.conta_no_resumo`.
          conta_no_resumo: boolean;
          modelo: Json;
          task_type_id: string | null;
          ativo: boolean;
          ultima_geracao_em: string | null;
          // Escrita pelo trigger `task_recurrences_recalcula` a cada mudanca
          // no QUANDO da regra. Fica fora de Insert e de Update: uma data
          // gravada a mao seria desfeita pelo trigger no mesmo instante.
          proxima_geracao_em: string | null;
          criado_por: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          nome: string;
          modo?: RecorrenciaModo;
          frequencia?: RecorrenciaFrequencia;
          dias_semana?: number[] | null;
          dia_mes?: number | null;
          pular_feriados?: boolean;
          data_inicio: string;
          data_fim?: string | null;
          antecedencia_dias?: number;
          gerar_como_rascunho?: boolean;
          conta_no_resumo?: boolean;
          modelo: Json;
          task_type_id?: string | null;
          ativo?: boolean;
          criado_por: string;
        };
        Update: {
          nome?: string;
          modo?: RecorrenciaModo;
          frequencia?: RecorrenciaFrequencia;
          dias_semana?: number[] | null;
          dia_mes?: number | null;
          pular_feriados?: boolean;
          data_inicio?: string;
          data_fim?: string | null;
          antecedencia_dias?: number;
          gerar_como_rascunho?: boolean;
          conta_no_resumo?: boolean;
          modelo?: Json;
          task_type_id?: string | null;
          ativo?: boolean;
        };
        Relationships: [];
      };
      /**
       * Uma linha por ocorrencia tentada. NAO TEM Insert nem Update: a unica
       * porta e `gerar_ocorrencia()`, como `notifications` so se escreve por
       * `notificar()`. Sem isso daria para forjar uma chave de ocorrencia e,
       * com ela, impedir para sempre que aquele mes fosse gerado.
       */
      recurrence_runs: {
        Row: {
          id: string;
          recurrence_id: string;
          chave_ocorrencia: string;
          task_id: string | null;
          status: "gerada" | "pulada" | "erro";
          detalhes: Json | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      hr_requests: {
        Row: {
          id: string;
          user_id: string;
          tipo: HrTipo;
          data_inicio: string;
          data_fim: string;
          // CORRIDOS quando o tipo é descanso (`ferias`), dias úteis nos
          // outros dois — que não descontam saldo (migration 0024). O nome
          // ficou de antes, como `dias_ferias_ano`.
          dias_uteis: number;
          motivo: string | null;
          status: HrStatus;
          motivo_reprovacao: string | null;
          /**
           * Por que o período combinado foi cancelado (0106).
           *
           * Obrigatório quando quem cancela NÃO é o dono — desfazer o
           * combinado de alguém sem dizer por quê manda a pessoa adivinhar.
           * Quem cancelou e quando moram na trilha de auditoria (0058), que
           * já cobre esta tabela: uma segunda cópia seria a segunda verdade.
           */
          motivo_cancelamento: string | null;
          aprovado_por: string | null;
          decidido_em: string | null;
          origem: HrOrigem;
          lancado_por: string | null;
          lancado_em: string | null;
          created_at: string;
        };
        // `origem` FICA DE FORA do Insert, e não é esquecimento: gravar
        // qualquer coisa diferente de `solicitacao` é o lançamento
        // retroativo, e ele passa por `lancar_periodo()`, que confere
        // `is_gestor()` e preenche `lancado_por` sozinha. Deixá-la aqui
        // convidaria a montar o insert à mão — a policy recusaria, mas só na
        // hora de rodar, e o erro sairia como "nenhuma linha voltou".
        Insert: {
          id?: string;
          user_id: string;
          tipo: HrTipo;
          data_inicio: string;
          data_fim: string;
          dias_uteis: number;
          motivo?: string | null;
        };
        // Decidir e cancelar passam pelas funcoes do banco, nao por update.
        // O update direto e so do dono e so enquanto pendente. Corrigir um
        // lancamento passa por `corrigir_lancamento()`, pelo mesmo motivo.
        Update: {
          tipo?: HrTipo;
          data_inicio?: string;
          data_fim?: string;
          dias_uteis?: number;
          motivo?: string | null;
        };
        Relationships: [];
      };
      /** Um dia de uma pessoa na matriz da equipe (migration 0011). */
      team_presence: {
        Row: {
          id: string;
          user_id: string;
          data: string;
          status: PresencaStatus;
          observacao: string | null;
          hr_request_id: string | null;
          atualizado_por: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          data: string;
          status?: PresencaStatus;
          observacao?: string | null;
          hr_request_id?: string | null;
          atualizado_por?: string | null;
        };
        Update: {
          status?: PresencaStatus;
          observacao?: string | null;
          atualizado_por?: string | null;
        };
        Relationships: [];
      };
      /**
       * Os feriados que apagam o dia (migration 0011, com `origem` na 0151).
       *
       * A TABELA CONTINUA SENDO A VERDADE e a 0151 nao a trocou por uma view,
       * porque DEZ migrations ja aplicadas a citam por nome em `not exists` --
       * `dias_uteis()`, `disponibilidade_bruta()`, `datas_da_recorrencia()`.
       * O que mudou e quem a POVOA: `garantir_feriados_nacionais()` semeia o
       * ano que alguem esta olhando, e `origem` diz de onde cada linha veio.
       *
       * `origem` ESTA NO `Insert` E NO `Update` de proposito, ao contrario dos
       * carimbos do cronometro (0021): quem escreve o feriado da agencia e a
       * tela de cadastro, e e ela que precisa marcar a linha como `'agencia'`
       * -- se ela nascesse `'nacional'` por default, a geracao a trataria como
       * dela e o apagar deixaria de ser desfazer.
       */
      holidays: {
        Row: { id: string; data: string; nome: string; origem: string };
        Insert: { id?: string; data: string; nome: string; origem?: string };
        Update: { data?: string; nome?: string; origem?: string };
        Relationships: [];
      };
      /**
       * Que anos ja foram semeados pela geracao (migration 0151).
       *
       * SEM `Insert` NEM `Update`, e a ausencia e a trava: a tabela nao tem
       * policy de escrita nenhuma -- quem escreve e
       * `garantir_feriados_nacionais()`, que e `security definer`. E a forma de
       * `notifications`, onde a unica porta e `notificar()`.
       *
       * Ela existe para APAGAR SER DESFAZER: sem a marca, a agencia que
       * trabalha no Carnaval apaga os dois dias e a geracao seguinte os
       * devolve -- *aceitar e desfazer calado e pior que recusar com
       * explicacao* (0025).
       */
      holiday_years: {
        Row: { ano: number; gerado_em: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      /**
       * Catalogo compartilhado de skills (migration 0012).
       *
       * SEM `sugerida_por`, e a ausencia era drift: a 0043 apagou a coluna
       * junto com a tela que decidia as sugestoes -- o catalogo tinha dois
       * caminhos de entrada, a gestao criava e a equipe sugeria, e a fila de
       * aprovacao morava no modulo que saiu. Aqui ela ficou declarada por
       * quatro migrations, no Row, no Insert e no Update: compilava,
       * autocompletava, e qualquer escrita levaria *"Could not find the
       * 'sugerida_por' column"* na tela de quem usa o sistema.
       *
       * `ativa` FICA: e como a gestao tira do ar uma etiqueta que a agencia nao
       * usa mais sem apagar a que ja esta em material antigo.
       */
      skills: {
        Row: {
          id: string;
          nome: string;
          categoria: string | null;
          descricao: string | null;
          ativa: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          nome: string;
          categoria?: string | null;
          descricao?: string | null;
          ativa?: boolean;
        };
        Update: {
          nome?: string;
          categoria?: string | null;
          descricao?: string | null;
          ativa?: boolean;
        };
        Relationships: [];
      };
      /**
       * O CATALOGO FICOU, e o que saiu na 0043 foram as duas tabelas que
       * moravam aqui: a autoavaliacao de cada pessoa e a observacao da
       * gestao. `skills` continua, agora como vocabulario de etiquetas do
       * Full Academy -- decisao do usuario.
       */
      /** Quem vê o Financeiro (0221). Só o servidor lê. */
      financeiro_acesso: {
        Row: { user_id: string; sem_senha: boolean; created_at: string };
        Insert: { user_id: string; sem_senha?: boolean; created_at?: string };
        Update: { sem_senha?: boolean };
        Relationships: [];
      };
      /** Até quando a senha redigitada vale (0221). Só o servidor escreve. */
      financeiro_desbloqueio: {
        Row: { user_id: string; ate: string };
        Insert: { user_id: string; ate: string };
        Update: { ate?: string };
        Relationships: [];
      };
      finance_categories: {
        Row: { id: string; nome: string };
        Insert: { id?: string; nome: string };
        Update: { nome?: string };
        Relationships: [];
      };
      finance_entries: {
        Row: {
          id: string;
          client_id: string | null;
          category_id: string | null;
          descricao: string;
          valor: number;
          competencia: string;
          vencimento: string | null;
          pagamento: string | null;
          status: FinStatus;
          fornecedor: string | null;
          observacoes: string | null;
          criado_por: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id?: string | null;
          category_id?: string | null;
          descricao: string;
          valor: number;
          competencia: string;
          vencimento?: string | null;
          pagamento?: string | null;
          status?: FinStatus;
          fornecedor?: string | null;
          observacoes?: string | null;
          criado_por: string;
        };
        Update: {
          client_id?: string | null;
          category_id?: string | null;
          descricao?: string;
          valor?: number;
          competencia?: string;
          vencimento?: string | null;
          pagamento?: string | null;
          status?: FinStatus;
          fornecedor?: string | null;
          observacoes?: string | null;
        };
        Relationships: [];
      };
      client_users: {
        Row: {
          id: string;
          client_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: { client_id?: string; user_id?: string };
        Relationships: [];
      };
      team_members: {
        Row: {
          id: string;
          user_id: string;
          cargo: string | null;
          area: string | null;
          funcao: TeamFuncao | null;
          data_admissao: string | null;
          /** 0130: dia e mes alimentam o Calendario Full. O ANO nao sai daqui. */
          data_nascimento: string | null;
          dias_ferias_ano: number;
          max_parcelas_ferias: number;
          ativo: boolean;
          desligado_em: string | null;
          created_at: string;
          // 0055: minutos de trabalho por dia útil desta pessoa. 480 = 8h.
          capacidade_minutos_dia: number;
          /**
           * Se esta pessoa quer receber o feedback de desenvolvimento (0075).
           *
           * Fica FORA de `Insert` e de `Update`, e a ausência é a regra:
           * `team_members` é `is_gestor()` no UPDATE desde o Sprint 2, então
           * quem altera isto é a própria pessoa, por
           * `escolher_receber_feedback()`. Uma policy de UPDATE para ela daria
           * junto a capacidade diária, o saldo de descanso e a função —
           * policy não limita coluna.
           */
          recebe_feedback_ia: boolean;
          /** Quando esta pessoa leu a explicação do feedback (0075). Nulo = ainda não leu. */
          feedback_explicado_em: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          cargo?: string | null;
          area?: string | null;
          funcao?: TeamFuncao | null;
          data_admissao?: string | null;
          data_nascimento?: string | null;
          dias_ferias_ano?: number;
          max_parcelas_ferias?: number;
          ativo?: boolean;
          desligado_em?: string | null;
          created_at?: string;
          capacidade_minutos_dia?: number;
        };
        Update: {
          cargo?: string | null;
          area?: string | null;
          funcao?: TeamFuncao | null;
          data_admissao?: string | null;
          data_nascimento?: string | null;
          dias_ferias_ano?: number;
          max_parcelas_ferias?: number;
          ativo?: boolean;
          desligado_em?: string | null;
          capacidade_minutos_dia?: number;
        };
        Relationships: [];
      };
      /**
       * O FEEDBACK DE DESENVOLVIMENTO (0075).
       *
       * `metricas_json` e `contexto_json` viajam na mesma linha do texto de
       * propósito: a tela da pessoa mostra os dois juntos, porque texto sem
       * número é opinião de máquina e ela não teria como conferir se a IA leu
       * certo.
       *
       * `texto_gerado` e `texto_final` são DUAS colunas, e juntá-las
       * destruiria a única coisa que permite auditar a revisão: o que a IA
       * escreveu. Com uma só, editar apagaria a saída do modelo.
       */
      feedback_reports: {
        Row: {
          id: string;
          user_id: string;
          periodo_inicio: string;
          periodo_fim: string;
          periodicidade: FeedbackPeriodicidade;
          metricas_json: Json;
          contexto_json: Json;
          texto_gerado: string | null;
          texto_final: string | null;
          modelo_usado: string | null;
          prompt_versao: string | null;
          /** O que a verificação pós-geração achou no texto. Sinaliza, nunca descarta em silêncio. */
          alertas_json: Json;
          status: FeedbackStatus;
          revisado_por: string | null;
          revisado_em: string | null;
          enviado_em: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          periodo_inicio: string;
          periodo_fim: string;
          periodicidade?: FeedbackPeriodicidade;
          metricas_json: Json;
          contexto_json: Json;
          texto_gerado?: string | null;
          texto_final?: string | null;
          modelo_usado?: string | null;
          prompt_versao?: string | null;
          alertas_json?: Json;
          status?: FeedbackStatus;
        };
        Update: {
          metricas_json?: Json;
          contexto_json?: Json;
          texto_gerado?: string | null;
          texto_final?: string | null;
          modelo_usado?: string | null;
          prompt_versao?: string | null;
          alertas_json?: Json;
          status?: FeedbackStatus;
          revisado_por?: string | null;
          revisado_em?: string | null;
          enviado_em?: string | null;
        };
        Relationships: [];
      };
      /**
       * A resposta ao feedback, e a conversa que segue (0075).
       *
       * Sem `Update`: a tabela não tem policy de UPDATE nem de DELETE, nem
       * para o sócio. A resposta é o registro de que a pessoa discordou, e
       * reescrevê-la depois apagaria a discordância — a razão pela qual rodada
       * de aprovação fechada nunca é reescrita.
       */
      feedback_replies: {
        Row: {
          id: string;
          report_id: string;
          autor_id: string;
          texto: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          report_id: string;
          autor_id: string;
          texto: string;
        };
        // `never` e não a ausência da chave: o tipo `Database` do supabase-js
        // exige as três, e sem uma delas o schema inteiro degrada para `never`
        // — o mesmo laço que `audit_log` já documenta acima.
        Update: never;
        Relationships: [];
      };
      /**
       * Os sinais que são da GESTÃO e não da pessoa (0075).
       *
       * Sem `Insert`: quem escreve é `registrar_alertas_de_carga()`, e um
       * alerta montado à mão diria que a agência mediu uma coisa que ninguém
       * mediu. Sem `delete` no banco: o caminho é marcar resolvido.
       */
      workload_alerts: {
        Row: {
          id: string;
          user_id: string;
          periodo_inicio: string;
          periodo_fim: string;
          tipo:
            | "sobrecarga"
            | "ociosidade"
            | "gargalo_aprovacao"
            | "retrabalho_por_cliente";
          detalhes: Json;
          resolvido: boolean;
          created_at: string;
        };
        // `never` e não a ausência da chave, como em `audit_log`: sem as três,
        // o schema inteiro degrada.
        Insert: never;
        Update: {
          resolvido?: boolean;
        };
        Relationships: [];
      };
      /**
       * Como o feedback é gerado (0075). Uma linha só, e nasce nesta
       * migration — por isso sem `Insert`.
       *
       * `exige_revisao` nasce `true`, e é o default mais importante do módulo.
       */
      feedback_config: {
        Row: {
          id: string;
          unica: boolean;
          periodicidade: FeedbackPeriodicidade;
          revisor_id: string | null;
          exige_revisao: boolean;
          minimo_subtarefas: number;
          atualizado_por: string | null;
          updated_at: string;
        };
        // `never` e não a ausência da chave, como em `audit_log`.
        Insert: never;
        Update: {
          periodicidade?: FeedbackPeriodicidade;
          revisor_id?: string | null;
          exige_revisao?: boolean;
          minimo_subtarefas?: number;
          atualizado_por?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      // ----------------------------------------------------------------
      // FULL ACADEMY (0096): playbook, e-book e curso.
      //
      // `academy_items` e UMA tabela para os tres formatos -- o que muda e
      // onde o conteudo mora, e e isso que as tres tabelas abaixo respondem.
      // ----------------------------------------------------------------
      academy_items: {
        Row: {
          id: string;
          tipo: AcademyTipo;
          titulo: string;
          slug: string;
          resumo: string | null;
          descricao: string | null;
          categoria: string | null;
          capa_url: string | null;
          tags: string[];
          autor_id: string | null;
          publicado: boolean;
          exige_confirmacao_leitura: boolean;
          ordem: number;
          duracao_estimada_minutos: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tipo: AcademyTipo;
          titulo: string;
          slug: string;
          resumo?: string | null;
          descricao?: string | null;
          categoria?: string | null;
          capa_url?: string | null;
          tags?: string[];
          autor_id?: string | null;
          publicado?: boolean;
          exige_confirmacao_leitura?: boolean;
          ordem?: number;
          duracao_estimada_minutos?: number | null;
        };
        Update: {
          titulo?: string;
          slug?: string;
          resumo?: string | null;
          descricao?: string | null;
          categoria?: string | null;
          capa_url?: string | null;
          tags?: string[];
          publicado?: boolean;
          exige_confirmacao_leitura?: boolean;
          ordem?: number;
          duracao_estimada_minutos?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      // VERSAO FECHADA NUNCA E REESCRITA NEM APAGADA, e e por isso que nao ha
      // `Update` aqui: tentar gravar numa versao publicada passa a ser erro de
      // tipo antes de ser recusa do banco. E a forma de `tempo_medido_segundos`
      // ficar fora de `Insert` na 0021.
      academy_playbook_versoes: {
        Row: {
          id: string;
          item_id: string;
          numero_versao: number;
          conteudo_rico: Json;
          conteudo_texto: string;
          notas_mudanca: string | null;
          exige_releitura: boolean;
          publicado_por: string | null;
          publicado_em: string;
        };
        Insert: {
          id?: string;
          item_id: string;
          numero_versao: number;
          conteudo_rico: Json;
          conteudo_texto: string;
          notas_mudanca?: string | null;
          exige_releitura?: boolean;
          publicado_por?: string | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      academy_arquivos: {
        Row: {
          id: string;
          item_id: string;
          url: string;
          nome: string;
          tamanho_bytes: number | null;
          paginas: number | null;
          formato: AcademyEbookFormato;
          versao: number;
          notas_mudanca: string | null;
          exige_releitura: boolean;
          publicado_em: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          item_id: string;
          url: string;
          nome: string;
          tamanho_bytes?: number | null;
          paginas?: number | null;
          formato?: AcademyEbookFormato;
          versao?: number;
          notas_mudanca?: string | null;
          exige_releitura?: boolean;
        };
        Update: {
          url?: string;
          nome?: string;
          tamanho_bytes?: number | null;
          paginas?: number | null;
          notas_mudanca?: string | null;
          exige_releitura?: boolean;
        };
        Relationships: [];
      };
      academy_ebook_capitulos: {
        Row: {
          id: string;
          item_id: string;
          chave: string;
          titulo: string;
          ordem: number;
        };
        Insert: {
          id?: string;
          item_id: string;
          chave: string;
          titulo: string;
          ordem?: number;
        };
        Update: {
          chave?: string;
          titulo?: string;
          ordem?: number;
        };
        Relationships: [];
      };
      academy_ebook_checklists: {
        Row: {
          id: string;
          user_id: string;
          item_id: string;
          versao: number;
          chave: string;
          itens_marcados: string[];
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          item_id: string;
          versao: number;
          chave: string;
          itens_marcados?: string[];
        };
        Update: {
          itens_marcados?: string[];
        };
        Relationships: [];
      };
      academy_modulos: {
        Row: {
          id: string;
          item_id: string;
          titulo: string;
          descricao: string | null;
          ordem: number;
        };
        Insert: {
          id?: string;
          item_id: string;
          titulo: string;
          descricao?: string | null;
          ordem?: number;
        };
        Update: {
          titulo?: string;
          descricao?: string | null;
          ordem?: number;
        };
        Relationships: [];
      };
      academy_aulas: {
        Row: {
          id: string;
          modulo_id: string;
          titulo: string;
          tipo: AcademyAulaTipo;
          url: string | null;
          conteudo_rico: Json | null;
          arquivo_url: string | null;
          duracao_minutos: number | null;
          ordem: number;
        };
        Insert: {
          id?: string;
          modulo_id: string;
          titulo: string;
          tipo: AcademyAulaTipo;
          url?: string | null;
          conteudo_rico?: Json | null;
          arquivo_url?: string | null;
          duracao_minutos?: number | null;
          ordem?: number;
        };
        Update: {
          titulo?: string;
          tipo?: AcademyAulaTipo;
          url?: string | null;
          conteudo_rico?: Json | null;
          arquivo_url?: string | null;
          duracao_minutos?: number | null;
          ordem?: number;
        };
        Relationships: [];
      };
      // `concluido_em` fica FORA de Insert e de Update: quem o carimba e o
      // trigger `academy_progresso_carimbar`, e o relogio do navegador nao e
      // prova de nada. E a forma do cronometro da subtarefa (0021).
      academy_progresso: {
        Row: {
          id: string;
          user_id: string;
          item_id: string;
          aula_id: string | null;
          capitulo_id: string | null;
          concluido: boolean;
          concluido_em: string | null;
          versao_confirmada: number | null;
          created_at: string;
        };
        // `concluido_em` fica FORA do Insert e do Update: quem o escreve é o
        // trigger `academy_progresso_carimbar`, e a data de conclusão é o
        // único dado do progresso que alguém poderia querer forjar. Tentar
        // gravá-la é erro de tipo antes de ser descarte do banco.
        Insert: {
          id?: string;
          user_id: string;
          item_id: string;
          aula_id?: string | null;
          capitulo_id?: string | null;
          concluido?: boolean;
          versao_confirmada?: number | null;
        };
        Update: {
          concluido?: boolean;
          versao_confirmada?: number | null;
        };
        Relationships: [];
      };
      academy_anotacoes: {
        Row: {
          id: string;
          user_id: string;
          item_id: string;
          aula_id: string | null;
          texto: string;
          updated_at: string;
        };
        // `updated_at` ENTRA no Insert, ao contrário de quase toda outra
        // tabela: o default é `now()` e nenhum trigger o reescreve, então quem
        // grava por `upsert` precisa carimbá-lo. Sem isso a anotação editada
        // continuaria dizendo a data em que foi escrita pela primeira vez.
        Insert: {
          id?: string;
          user_id: string;
          item_id: string;
          aula_id?: string | null;
          texto: string;
          updated_at?: string;
        };
        Update: {
          texto?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      academy_obrigatorios: {
        Row: {
          id: string;
          item_id: string;
          funcao: TeamFuncao | null;
          role: UserRole | null;
          prazo_dias_apos_admissao: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          item_id: string;
          funcao?: TeamFuncao | null;
          role?: UserRole | null;
          prazo_dias_apos_admissao?: number | null;
        };
        Update: {
          funcao?: TeamFuncao | null;
          role?: UserRole | null;
          prazo_dias_apos_admissao?: number | null;
        };
        Relationships: [];
      };
      academy_trilhas: {
        Row: {
          id: string;
          nome: string;
          descricao: string | null;
          funcao: TeamFuncao | null;
          obrigatoria: boolean;
          capa_url: string | null;
          ordem: number;
          publicada: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          nome: string;
          descricao?: string | null;
          funcao?: TeamFuncao | null;
          obrigatoria?: boolean;
          capa_url?: string | null;
          ordem?: number;
          publicada?: boolean;
        };
        Update: {
          nome?: string;
          descricao?: string | null;
          funcao?: TeamFuncao | null;
          obrigatoria?: boolean;
          capa_url?: string | null;
          ordem?: number;
          publicada?: boolean;
        };
        Relationships: [];
      };
      academy_trilha_itens: {
        Row: {
          id: string;
          trilha_id: string;
          item_id: string;
          ordem: number;
        };
        Insert: {
          id?: string;
          trilha_id: string;
          item_id: string;
          ordem?: number;
        };
        Update: {
          ordem?: number;
        };
        Relationships: [];
      };
      /**
       * A TRILHA DE AUDITORIA (0058).
       *
       * Só `Row`. Não existe `Insert` nem `Update` de propósito, e é a mesma
       * decisão de `tempo_medido_segundos` ficar fora dos dois em `subtasks`:
       * quem escreve aqui é o trigger `registrar_auditoria()`, e a tabela não
       * tem policy de insert, de update nem de delete. Tentar gravar pelo
       * cliente tipado vira erro de tipo antes de virar recusa do banco.
       */
      audit_log: {
        Row: {
          id: string;
          tabela: string;
          registro_id: string | null;
          operacao: "INSERT" | "UPDATE" | "DELETE";
          quem: string | null;
          quando: string;
          antes: Record<string, unknown> | null;
          depois: Record<string, unknown> | null;
        };
        // `never` NOS DOIS, e não a ausência das chaves: o tipo `Database` do
        // supabase-js exige as três, e sem elas o schema inteiro degrada — o
        // `tsc` passou a acusar `nome_empresa does not exist on type never`
        // em `weekly.ts`, três arquivos longe daqui. Com `never`, qualquer
        // `.insert()` ou `.update()` nesta tabela é erro de tipo, que é o que
        // se queria: quem escreve é o trigger.
        Insert: never;
        Update: never;
        Relationships: [];
      };

      recommendations: {
        Row: {
          id: string;
          autor_id: string;
          categoria: RecCategoria;
          titulo: string;
          descricao: string | null;
          url: string | null;
          imagem_url: string | null;
          tags: string[] | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          autor_id: string;
          categoria: RecCategoria;
          titulo: string;
          descricao?: string | null;
          url?: string | null;
          imagem_url?: string | null;
          tags?: string[] | null;
        };
        Update: {
          categoria?: RecCategoria;
          titulo?: string;
          descricao?: string | null;
          url?: string | null;
          imagem_url?: string | null;
          tags?: string[] | null;
        };
        Relationships: [];
      };
      recommendation_likes: {
        Row: {
          id: string;
          recommendation_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: { id?: string; recommendation_id: string; user_id: string };
        Update: Record<string, never>;
        Relationships: [];
      };
      recommendation_comments: {
        Row: {
          id: string;
          recommendation_id: string;
          autor_id: string;
          texto: string;
          resposta_a: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          recommendation_id: string;
          autor_id: string;
          texto: string;
          resposta_a?: string | null;
        };
        Update: { texto?: string };
        Relationships: [];
      };
      tasks: {
        Row: {
          id: string;
          // NULO enquanto é rascunho (migration 0028): a pessoa escolhe o
          // cliente na própria tela. A exigência passou para a publicação.
          client_id: string | null;
          titulo: string;
          briefing_rico: Json | null;
          briefing_texto: string | null;
          prioridade: TaskPrioridade;
          status: TaskStatus;
          status_manual: boolean;
          data_inicio: string;
          data_fim: string | null;
          task_type_id: string | null;
          /**
           * A vertente da conta (0118).
           *
           * Nula na demanda antiga e na conta que não tem vertente — a 0118
           * não converte nada, que é o pedido: *"não modificar
           * automaticamente as tasks antigas; permitir sua classificação
           * posterior"*.
           *
           * **A SUBTAREFA NÃO TEM A DELA**: ela herda LENDO esta coluna. Uma
           * coluna em `subtasks` seria uma segunda verdade, e ela divergiria
           * no instante em que alguém trocasse a vertente da demanda.
           *
           * O gatilho `tasks_vertente_da_conta` recusa a vertente de OUTRA
           * conta, nos dois sentidos — trocar o cliente de uma demanda que já
           * tem vertente também é recusado.
           */
          vertente_id: string | null;
          // Em qual item do contrato a demanda é contabilizada (0234).
          escopo_item_id: string | null;
          workflow_snapshot: Json | null;
          link_entrega: string | null;
          // De qual regra recorrente esta task saiu (migration 0040). Fica
          // FORA de Insert e de Update: quem preenche é `gerar_ocorrencia()`,
          // e uma task marcada à mão como recorrente mentiria sobre a origem
          // dela no selo que a tela mostra.
          recurrence_id: string | null;
          // O mês de social que esta demanda agrupa, sempre no dia 1
          // (migration 0061). Nulo = demanda comum. Fica FORA de Insert e de
          // Update pela mesma razão de `recurrence_id`: quem a preenche é
          // `abrir_mes_de_social()`, e uma demanda marcada à mão como o social
          // de um mês mentiria no selo que a tela mostra.
          social_do_mes: string | null;
          /**
           * O FLUXO que o mês de social desta demanda percorre (0087).
           *
           * Preenchido só em demanda de mês, e é ele que faz abrir o mesmo mês
           * em duas vezes usar a MESMA corrente: sem ele a segunda chamada
           * poderia usar outro fluxo, e o mês ficaria com metade dos posts
           * indo ao cliente por um caminho e metade por outro.
           *
           * Fica FORA de Insert e de Update pela razão de `social_do_mes`:
           * quem o preenche é `abrir_mes_de_social()`, e uma demanda comum
           * apontando para um fluxo de social não quer dizer nada.
           */
          social_flow_id: string | null;
          /**
           * O MÊS ANDA JUNTO, ou as peças aprovadas avançam sozinhas
           * (migration 0090). Snapshot de `social_flows.avanca_em_paralelo` no
           * instante em que o mês foi aberto.
           *
           * **É snapshot e não chave**, pela razão de `subtasks.social_papel`:
           * ler a configuração da conta na hora da trava faria o comportamento
           * de um mês em produção mudar porque alguém marcou uma caixa na aba
           * Fluxos.
           *
           * Fica FORA de Insert pela razão de `social_flow_id` — quem o
           * preenche é `abrir_mes_de_social()` —, e DENTRO de Update: a tela do
           * mês liga e desliga o paralelismo daquele mês sem mexer na conta.
           */
          social_paralelo: boolean;
          /**
           * O pedido do cliente que virou esta demanda (0068).
           *
           * **Está no `Insert` e NÃO no `Update`**, e a assimetria é a regra do
           * sprint: a ligação nasce com o rascunho, no clique de converter, e
           * não se muda depois. Apontar uma demanda existente para outro pedido
           * faria o cliente ver, no portal dele, o andamento de um trabalho que
           * não é o que ele pediu — e o índice único já garante que um pedido
           * vira uma demanda só.
           */
          request_id: string | null;
          criado_por: string;
          concluida_em: string | null;
          // NULO = rascunho (migration 0028). Só quem criou enxerga, e nada
          // dela conta em lista, contador, notificação ou portal.
          publicada_em: string | null;
          /**
           * O SNAPSHOT (migration 0123): esta demanda entra no Resumo da
           * Agência e nas Métricas? Vizinha de `publicada_em` porque as duas
           * respondem a mesma pergunta — isto é produção da agência?
           *
           * FICA FORA DE Insert E DE Update, e a razão não é um trigger como
           * em `proxima_geracao_em`: é que ninguém a escreve pela API. Quem
           * grava é `gerar_ocorrencia()`, em SQL, copiando a regra no
           * instante em que a demanda nasce; e a demanda criada à mão nasce
           * no default `true`, que é o comportamento de sempre. Expô-la aqui
           * sem tela que a escreva seria a ponte construída e nunca
           * atravessada — e, pior, uma porta para desligar do resumo UMA
           * demanda, que ninguém pediu e que nenhuma tela saberia explicar.
           */
          conta_no_resumo: boolean;
          /**
           * A INTENÇÃO DE CAMPANHA, marcada na abertura da demanda (0153).
           *
           * Ela é a INTENÇÃO e não o fato: quem responde *"esta demanda é uma
           * campanha?"* é `campanha_da_task()`, pela linha de `campaigns` que
           * aponta para ela. Desmarcar depois de a campanha existir **não a
           * apaga** — o campo vira um link, não um interruptor.
           *
           * **E ela está nos três, ao contrário de `conta_no_resumo` logo
           * acima:** aquela é escrita por `gerar_ocorrencia()` em SQL e não
           * tem tela; esta é a caixa que a pessoa marca ao abrir a demanda, e
           * deixá-la fora do `Insert` seria a coluna que a tela não tem como
           * escrever.
           */
          campanha_pedida: boolean;
          /** 0194: demanda interna — não vai ao cliente nem aparece no portal. */
          interna: boolean;
          /** 0194: veio da ferramenta antiga de gestão (selo no painel). */
          migrada: boolean;
          campanha_id: string | null;
          arquivada_em: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id?: string | null;
          titulo: string;
          // Omitido, a demanda nasce PUBLICADA (o default do banco é now()).
          // Rascunho se pede explicitamente, com null.
          publicada_em?: string | null;
          arquivada_em?: string | null;
          briefing_rico?: Json | null;
          briefing_texto?: string | null;
          prioridade?: TaskPrioridade;
          status?: TaskStatus;
          status_manual?: boolean;
          data_inicio?: string;
          data_fim?: string | null;
          task_type_id?: string | null;
          vertente_id?: string | null;
          escopo_item_id?: string | null;
          workflow_snapshot?: Json | null;
          link_entrega?: string | null;
          request_id?: string | null;
          campanha_pedida?: boolean;
          /** 0194: demanda interna — não vai ao cliente nem aparece no portal. */
          interna?: boolean;
          /** 0194: veio da ferramenta antiga de gestão (selo no painel). */
          migrada?: boolean;
          campanha_id?: string | null;
          criado_por: string;
        };
        Update: {
          titulo?: string;
          client_id?: string | null;
          publicada_em?: string | null;
          arquivada_em?: string | null;
          briefing_rico?: Json | null;
          briefing_texto?: string | null;
          prioridade?: TaskPrioridade;
          status?: TaskStatus;
          status_manual?: boolean;
          // `data_inicio` e `data_fim` ficam FORA do Update: desde a 0028 o
          // período da Task é derivado das etapas, escrito por trigger.
          // Tentar gravá-los é erro de tipo aqui, antes de virar duas
          // verdades sobre a mesma demanda.
          task_type_id?: string | null;
          vertente_id?: string | null;
          escopo_item_id?: string | null;
          workflow_snapshot?: Json | null;
          link_entrega?: string | null;
          social_paralelo?: boolean;
          /**
           * O VÍNCULO COM O PEDIDO DO CLIENTE, escrito depois (0138).
           *
           * Ele está no `Insert` desde a 0068 — `converterEmDemanda` grava o
           * rascunho com ele —, e entrou no `Update` por causa da campanha: a
           * assinatura de `abrir_campanha()` não muda (0061, 0120, 0122,
           * 0125), então a demanda nasce sem o vínculo e ele é uma segunda
           * escrita.
           *
           * **É `request_id` e não um id qualquer:** o índice único
           * `tasks (request_id) where request_id is not null` (0068) é quem
           * garante que um pedido vira uma demanda só, e é por este `update`
           * que o ramo novo de `tasks_espelha_no_pedido` move o pedido para
           * "em produção".
           */
          request_id?: string | null;
          /**
           * NO `Update` PORQUE A MARCA É DE DEPOIS TAMBÉM (0153).
           *
           * A demanda nasce rascunho e tudo salva sozinho campo a campo desde
           * a 0028, então marcá-la como campanha é um `update` como qualquer
           * outro campo da tela — e quem pede uma campanha quase sempre
           * descobre isso depois de escrever o título.
           */
          campanha_pedida?: boolean;
          /** 0194: demanda interna — não vai ao cliente nem aparece no portal. */
          interna?: boolean;
          /** 0194: veio da ferramenta antiga de gestão (selo no painel). */
          migrada?: boolean;
          campanha_id?: string | null;
        };
        Relationships: [];
      };
      subtasks: {
        Row: {
          cronometro_pausado: boolean;
          /** 0206: a etapa do mês anda junto com a anterior. */
          social_junto_da_anterior: boolean;
          id: string;
          task_id: string;
          // A etapa de cima (migration 0022). Null = etapa da Task; preenchido
          // = sub-etapa. Nunca um terceiro nível: o trigger recusa o neto.
          parent_id: string | null;
          titulo: string;
          descricao_rica: Json | null;
          descricao_texto: string | null;
          // Aviso escrito pela geração automática (migration 0040):
          // responsável fora na data, responsável desligado. Só a geração
          // escreve; a tela mostra e a pessoa resolve.
          aviso_geracao: string | null;
          // O PERÍODO da etapa (migration 0027). O fim continua se chamando
          // `prazo`: é ele que define atraso, e o nome já diz que é a ponta
          // final. Os dois são opcionais — etapa sem data é caso normal.
          data_inicio: string | null;
          prazo: string | null;
          responsavel_id: string | null;
          prioridade: TaskPrioridade;
          status: SubtaskStatus;
          requer_aprovacao: boolean;
          tipo_aprovacao: TipoAprovacao | null;
          estimativa_minutos: number | null;
          tempo_real_minutos: number | null;
          ordem: number;
          /**
           * PREENCHIDO = esta subtarefa é uma ETAPA de um mês de social
           * (migration 0088), e o valor é o papel dela na corrente.
           *
           * É a primeira vez que um módulo encosta nesta tabela, e a escolha
           * está no cabeçalho da 0088: uma tabela 1-1 ao lado seriam as MESMAS
           * três colunas noutro lugar, cobrando um join em cada leitura da
           * corrente, duas policies e um espelho para o apagamento.
           *
           * E são um SNAPSHOT, não uma chave para `social_flow_steps`:
           * `salvar_fluxo_de_social()` apaga os elos e os reinsere a cada
           * edição, então toda chave apontaria para uma linha que não existe
           * mais na primeira vez que alguém mexesse no fluxo — e o mês em
           * curso ficaria sem portão nenhum, sem erro em lugar nenhum.
           */
          social_papel: SocialFlowPapel | null;
          /** Qual campo do card esta etapa enche: `pauta`, `legenda`, ou nulo
           *  quando o trabalho dela viaja pela arte (0046, 0087). */
          social_campo: string | null;
          /** Esta etapa do mês passa pelo cliente, post por post (0076). Em
           *  `social_papel = 'entrega'` ela é falsa porque a entrega JÁ é o
           *  portão — e quem garante é o `check` `subtasks_social_coerente`. */
          social_portao: boolean;
          /**
           * Esta etapa do mês passa pelo AVAL INTERNO antes de ir ao cliente
           * (migration 0090). Snapshot de `social_flow_steps.aprovacao_interna`,
           * pela razão de `social_papel`: perguntar ao fluxo direto faria a
           * trava de um mês em produção mudar porque alguém desligou o aval na
           * configuração da conta.
           *
           * **Nula em toda subtarefa que não é etapa de mês**, e os chamadores
           * fazem `?? true`: post avulso continua exigindo o aval, que é a
           * forma anterior à 0045.
           */
          social_aval_interno: boolean | null;
          iniciada_em: string | null;
          concluida_em: string | null;
          // O cronômetro (migration 0021). Só o trigger escreve, e por isso
          // as duas ficam FORA de Insert e de Update: assim tentar gravá-las
          // é erro de tipo aqui, muito antes de o banco descartar o valor.
          andando_desde: string | null;
          tempo_medido_segundos: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          cronometro_pausado?: boolean;
          /** 0206: a etapa do mês anda junto com a anterior. */
          social_junto_da_anterior?: boolean;
          id?: string;
          task_id: string;
          parent_id?: string | null;
          titulo: string;
          descricao_rica?: Json | null;
          descricao_texto?: string | null;
          data_inicio?: string | null;
          prazo?: string | null;
          responsavel_id?: string | null;
          prioridade?: TaskPrioridade;
          status?: SubtaskStatus;
          requer_aprovacao?: boolean;
          tipo_aprovacao?: TipoAprovacao | null;
          estimativa_minutos?: number | null;
          tempo_real_minutos?: number | null;
          ordem?: number;
          social_papel?: SocialFlowPapel | null;
          social_campo?: string | null;
          social_portao?: boolean;
        };
        Update: {
          cronometro_pausado?: boolean;
          /** 0206: a etapa do mês anda junto com a anterior. */
          social_junto_da_anterior?: boolean;
          parent_id?: string | null;
          titulo?: string;
          descricao_rica?: Json | null;
          descricao_texto?: string | null;
          data_inicio?: string | null;
          prazo?: string | null;
          responsavel_id?: string | null;
          prioridade?: TaskPrioridade;
          status?: SubtaskStatus;
          requer_aprovacao?: boolean;
          tipo_aprovacao?: TipoAprovacao | null;
          estimativa_minutos?: number | null;
          tempo_real_minutos?: number | null;
          ordem?: number;
        };
        Relationships: [];
      };
      subtask_dependencies: {
        Row: {
          id: string;
          subtask_id: string;
          depende_de_id: string;
          created_at: string;
        };
        Insert: { id?: string; subtask_id: string; depende_de_id: string };
        Update: Record<string, never>;
        Relationships: [];
      };
      approval_rounds: {
        Row: {
          id: string;
          /** subtask | post | deliverable (migration 0030). */
          content_type: TipoDeConteudo;
          /** O id na tabela que `content_type` nomeia. Sem chave estrangeira. */
          content_id: string;
          numero_rodada: number;
          escopo: EscopoRodada;
          status: StatusRodada;
          solicitado_por: string;
          solicitado_em: string;
          decidido_por: string | null;
          decidido_em: string | null;
          comentario: string | null;
          /**
           * O ENVIO EM LOTE que criou esta rodada (migration 0090).
           *
           * Nulo em toda rodada que não veio de um mês de social — etapa de
           * demanda, peça de campanha, e os posts anteriores à 0090. É
           * `on delete set null` e não `cascade`, pela razão de
           * `recurrence_id` na 0040: a rodada é decisão de verdade, com quem
           * decidiu e com que comentário, e apagar o lote não pode apagá-la.
           */
          lote_id: string | null;
          /**
           * QUEM RECEBEU (migration 0128).
           *
           * A pessoa do lado do CLIENTE que a agência nomeou ao enviar, e para
           * quem o aviso foi. **Separada do responsável de PRODUÇÃO** —
           * `subtasks.responsavel_id`, `posts.responsavel_id` e
           * `deliverables.responsavel_id` dizem quem FAZ, e esta diz quem
           * APROVA.
           *
           * Nula em toda rodada de escopo `interna` e nas 18 rodadas de
           * cliente anteriores à migration: é trigger e não `not null`, pela
           * decisão da 0015 — preencher as antigas com um nome qualquer
           * inventaria um destinatário.
           *
           * **Não é tranca:** quem DECIDE continua sendo qualquer pessoa da
           * empresa, porque não há hierarquia do lado do cliente.
           */
          aprovador_id: string | null;
          ajuste_escopo: string | null;
          /**
           * A mensagem da agência que viajou com ESTE envio (migration 0128).
           *
           * **Não é `comentario`**, que é o motivo da DECISÃO e que a 0127
           * tornou obrigatório nos dois desfechos negativos. E fica nula na
           * rodada que veio de um lote: ali a mensagem do envio é
           * `social_lotes.recado`, uma por envio e não uma por peça.
           */
          mensagem: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          // OBRIGATORIO no tipo, embora o banco tenha default 'subtask'. O
          // default existe para a migration converter as linhas antigas; o
          // codigo novo diz de que conteudo esta falando, senao a
          // generalizacao vira uma coluna que ninguem preenche.
          content_type: TipoDeConteudo;
          content_id: string;
          numero_rodada: number;
          escopo: EscopoRodada;
          status?: StatusRodada;
          solicitado_por: string;
          comentario?: string | null;
          lote_id?: string | null;
          aprovador_id?: string | null;
          mensagem?: string | null;
        };
        Update: {
          status?: StatusRodada;
          decidido_por?: string | null;
          decidido_em?: string | null;
          comentario?: string | null;
          /**
           * TROCAR QUEM RECEBE depois do envio é o item 15, e a coluna está
           * aqui para ele. `validar_nova_rodada` é `before insert`, então a
           * coerência de conta é conferida na ABERTURA — quem trocar por
           * `update` passa pela policy e por mais nada, e é por isso que a
           * troca mora numa action com a mesma pergunta.
           */
          aprovador_id?: string | null;
        };
        Relationships: [];
      };
      /**
       * QUEM A AGÊNCIA NOMEOU PARA APROVAR UMA RODADA (migration 0129).
       *
       * `approval_rounds.aprovador_id` é a PRIMEIRA pessoa, mantida em dia por
       * gatilho; esta tabela é quem manda — a forma da 0114.
       *
       * **`Insert` e `Update` são `never`**, e é essa a forma de dizer que a
       * tabela não se escreve pela API: ela tem RLS ligada com policy de SELECT
       * e mais nenhuma, e quem escreve é o gatilho ou
       * `definir_aprovadores_da_rodada()`. É a forma de `audit_log` e de
       * `notifications`, que não tem policy de INSERT desde a 0011.
       *
       * **E as duas chaves PRECISAM existir, mesmo valendo `never`.** Omiti-las
       * não deixa a tabela só-leitura: o genérico do cliente do Supabase exige
       * as três, e uma tabela sem elas derruba a resolução do `Database`
       * INTEIRO — o `typecheck` passa de zero a 1572 erros, espalhados por
       * arquivos que ninguém tocou, com `.update()` recebendo `never` e toda
       * RPC recebendo `undefined`. O arquivo sozinho compila; quem reclama é
       * quem o usa.
       */
      approval_round_aprovadores: {
        Row: {
          round_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      subtask_entregas: {
        Row: {
          id: string;
          subtask_id: string;
          approval_round_id: string | null;
          tipo: "arquivo" | "link";
          url: string;
          nome: string | null;
          // O QUE E ESTE ARQUIVO (0134): "o PDF e o certo, o AI vai junto so
          // para edicao". E do ARQUIVO; o que a agencia diz ao MANDAR a peca
          // e `approval_rounds.mensagem` (0128).
          observacao: string | null;
          enviado_por: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          subtask_id: string;
          approval_round_id?: string | null;
          tipo: "arquivo" | "link";
          url: string;
          nome?: string | null;
          observacao?: string | null;
          enviado_por: string;
        };
        // SO A OBSERVACAO, e e o tipo dizendo o que a 0134 decidiu: a policy
        // de UPDATE nasceu para ela, e o gatilho
        // `subtask_entregas_so_a_observacao` recusa todo o resto. As duas
        // chaves que estavam aqui antes -- `approval_round_id` e `nome` --
        // nunca foram alcancaveis: a tabela nao tinha policy de UPDATE
        // nenhuma, e quem escreve o carimbo e um gatilho `security definer`.
        Update: { observacao?: string | null };
        Relationships: [];
      };
      task_history: {
        Row: {
          id: string;
          task_id: string;
          subtask_id: string | null;
          approval_round_id: string | null;
          acao: string;
          de_valor: string | null;
          para_valor: string | null;
          autor_id: string | null;
          detalhes: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          subtask_id?: string | null;
          approval_round_id?: string | null;
          acao: string;
          de_valor?: string | null;
          para_valor?: string | null;
          autor_id?: string | null;
          detalhes?: Json | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      task_types: {
        Row: {
          id: string;
          nome: string;
          descricao: string | null;
          client_id: string | null;
          workflow_template_id: string | null;
          ativo: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          nome: string;
          descricao?: string | null;
          client_id?: string | null;
          workflow_template_id?: string | null;
          ativo?: boolean;
        };
        Update: {
          nome?: string;
          descricao?: string | null;
          client_id?: string | null;
          workflow_template_id?: string | null;
          ativo?: boolean;
        };
        Relationships: [];
      };
      workflow_templates: {
        Row: {
          id: string;
          nome: string;
          descricao: string | null;
          client_id: string | null;
          ativo: boolean;
          criado_por: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          nome: string;
          descricao?: string | null;
          client_id?: string | null;
          ativo?: boolean;
          criado_por?: string | null;
        };
        Update: {
          nome?: string;
          descricao?: string | null;
          client_id?: string | null;
          ativo?: boolean;
        };
        Relationships: [];
      };
      workflow_steps: {
        Row: {
          id: string;
          template_id: string;
          nome: string;
          ordem: number;
          responsavel_padrao_id: string | null;
          funcao_padrao: TeamFuncao | null;
          prioridade: TaskPrioridade;
          prazo_offset_dias: number | null;
          requer_aprovacao: boolean;
          tipo_aprovacao: TipoAprovacao | null;
          depende_de_ordem: number | null;
          /**
           * A POSIÇÃO da etapa de cima no mesmo modelo (migration 0108), ou
           * null no topo. É posição e não uuid porque `regravarEtapas()` apaga
           * e reinsere a cadeia a cada salvamento — a decisão de
           * `depende_de_ordem` ao lado.
           */
          parent_ordem: number | null;
          /**
           * Quantas peças iguais esta etapa entrega (migration 0140).
           *
           * 1 é a etapa de sempre; 2 ou mais faz ela virar AGRUPADORA ao ser
           * aplicada, com N filhas "Nome 1".."Nome N" — a forma de
           * `arvoreDaComposicao()` (0122). **É sugestão e não contrato**: quem
           * aplica confirma o número, porque "em um mês podem ter 50 produtos
           * e no outro 80".
           */
          quantidade: number;
          /**
           * Em que dias da semana as peças desta etapa saem (migration 0152) —
           * 0 (domingo) a 6 (sábado), a convenção de `date_part('dow')` e de
           * `getUTCDay()`.
           *
           * Vazio (o default) é a etapa de sempre, com as peças numeradas. Com
           * dia marcado, as MESMAS `quantidade` peças ganham uma data cada e o
           * nome do dia — "Segunda, 01/12". **A quantidade não muda de
           * significado:** ela continua sendo quantas peças, e os dias só
           * decidem onde elas caem.
           */
          dias_da_semana: number[];
          created_at: string;
        };
        Insert: {
          id?: string;
          template_id: string;
          nome: string;
          ordem: number;
          responsavel_padrao_id?: string | null;
          funcao_padrao?: TeamFuncao | null;
          prioridade?: TaskPrioridade;
          prazo_offset_dias?: number | null;
          requer_aprovacao?: boolean;
          tipo_aprovacao?: TipoAprovacao | null;
          depende_de_ordem?: number | null;
          parent_ordem?: number | null;
          quantidade?: number;
          dias_da_semana?: number[];
        };
        Update: {
          nome?: string;
          ordem?: number;
          responsavel_padrao_id?: string | null;
          funcao_padrao?: TeamFuncao | null;
          prioridade?: TaskPrioridade;
          prazo_offset_dias?: number | null;
          requer_aprovacao?: boolean;
          tipo_aprovacao?: TipoAprovacao | null;
          depende_de_ordem?: number | null;
          parent_ordem?: number | null;
          quantidade?: number;
          dias_da_semana?: number[];
        };
        Relationships: [];
      };
      task_referencias: {
        Row: {
          id: string;
          task_id: string;
          tipo: "link" | "arquivo";
          url: string;
          titulo: string | null;
          arquivo_nome: string | null;
          adicionado_por: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          tipo: "link" | "arquivo";
          url: string;
          titulo?: string | null;
          arquivo_nome?: string | null;
          adicionado_por?: string | null;
        };
        Update: { titulo?: string | null };
        Relationships: [];
      };
      task_comentarios: {
        Row: {
          id: string;
          task_id: string;
          subtask_id: string | null;
          approval_round_id: string | null;
          autor_id: string;
          texto: string;
          interno: boolean;
          resposta_a: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          subtask_id?: string | null;
          approval_round_id?: string | null;
          autor_id: string;
          texto: string;
          interno?: boolean;
          resposta_a?: string | null;
        };
        Update: { texto?: string };
        Relationships: [];
      };

      /**
       * Post de social media.
       *
       * **O cliente só enxerga o que tem `enviado_em` preenchido**, e quem
       * decide isso é a policy `posts_select_cliente` (0032) — nenhuma
       * consulta do produto repete o filtro. `enviado_em` e `status` ficam
       * FORA de Insert e de Update: quem os escreve são o trigger
       * `approval_rounds_marca_post` e a função `decidir_rodada_do_cliente`,
       * a partir da rodada. Tentar gravá-los é erro de tipo antes de ser
       * recusa do banco — a mesma decisão do cronômetro da subtarefa.
       */
      /**
       * Um FLUXO de social: a corrente de etapas que os posts de um mês
       * percorrem, com os portões do cliente dentro dela (migration 0087).
       *
       * Decisão do usuário: *"algumas contas validam pauta e conteúdo, antes
       * de ir para Produção de Layout. E após o layout feito, ele também vai
       * para aprovação do cliente. Preciso poder montar fluxos de Social
       * diferentes, para serem aplicados em determinados socials, de meses de
       * determinadas contas"*.
       *
       * **SÃO DUAS TABELAS E NÃO UM `jsonb`**, pelo critério que o produto já
       * escreveu para `post_versions.arquivos`: jsonb é para o que se escreve
       * de uma vez e se lê inteiro, nunca consultado item a item. Um elo é
       * consultado item a item — `montar_etapas_do_post` percorre um por um, a
       * validação de `p_prazos` pergunta se existe etapa com aquele nome. É a
       * forma de `workflow_templates` + `workflow_steps` (0007), que é a
       * cadeia da demanda um módulo ao lado.
       *
       * `nome` é ÚNICO: a tela lista fluxos por nome, e dois "Padrão da casa"
       * na mesma lista são uma escolha que ninguém consegue fazer. Fluxo que
       * não serve mais se desativa — apagar levaria o nome que os meses já
       * abertos apontam.
       */
      social_flows: {
        Row: {
          id: string;
          nome: string;
          descricao: string | null;
          ativo: boolean;
          /**
           * Se as peças aprovadas num portão avançam sem esperar as demais
           * (migration 0090).
           *
           * **O padrão é `false`: o mês anda junto** — um portão só vence
           * quando toda peça passou por ele. É a frase do usuário: a peça é
           * individual, mas faz parte de um conjunto.
           *
           * É do FLUXO e não do elo, porque a pergunta é "nesta conta o mês
           * anda junto?" — uma política de como a agência trabalha a conta. Por
           * elo ela daria um mês que espera na Pauta e não espera no Layout,
           * que é um comportamento que ninguém consegue descrever em voz alta.
           *
           * Quem a lê na hora da trava é `tasks.social_paralelo`, o snapshot.
           */
          avanca_em_paralelo: boolean;
          criado_por: string | null;
          created_at: string;
          updated_at: string;
        };
        /**
         * **Sem Insert**: quem cria é `salvar_fluxo_de_social()`, porque o
         * fluxo e os elos dele são gravados juntos, numa transação só — a mesma
         * decisão de `workflow_templates` (0007). Pelo PostgREST seriam N+1
         * idas, e a terceira falhando deixaria um fluxo com metade da corrente,
         * que é exatamente o estado que o gatilho recusa.
         *
         * **E o Update aceita UMA coluna**, `ativo`: ela não encosta na
         * corrente, então o interruptor que tira um fluxo do ar não precisa
         * passar pela função que reescreve os elos. Nome e descrição ficam de
         * fora porque viajam JUNTO com a corrente na tela do editor — dois
         * caminhos para gravar o nome seriam dois lugares para esquecer de
         * revalidar a ficha do cliente.
         */
        Insert: never;
        Update: {
          ativo?: boolean;
          avanca_em_paralelo?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };

      /**
       * Os elos de um fluxo de social, em ordem (migration 0087).
       *
       * **Sem Insert nem Update**, e aqui a ausência é mais forte que uma
       * convenção: o gatilho de coerência é POR INSTRUÇÃO, então um `insert`
       * por linha é recusado — a primeira volta deixaria o fluxo com um elo e
       * nenhuma entrega. Um fluxo é gravado de uma vez, pela ação que o grava.
       */
      social_flow_steps: {
        Row: {
          /** 0206: anda junto com a etapa anterior. */
          junto_da_anterior: boolean;
          id: string;
          flow_id: string;
          /** Com folga de dez (10,20,30…), herdada de `post_etapas.ordem`
           *  (0045), onde a etapa de Ajustes nascia ENTRE duas. Ela ficou
           *  depois que a 0088 apagou aquela tabela: é o que permite
           *  acrescentar uma fase no meio sem renumerar as seguintes. */
          ordem: number;
          nome: string;
          funcao: TeamFuncao;
          papel: SocialFlowPapel;
          /** Só vale em elo de produção, e quem garante é um `check`: a
           *  entrega já É o portão e o pós-entrega vem depois da decisão. */
          aprovacao_cliente: boolean;
          /**
           * Se este elo passa pelo AVAL INTERNO antes de ir ao cliente
           * (migration 0090).
           *
           * **Default `true`**, pela decisão do default `publicada` da 0028:
           * esquecer o campo mantém o que já acontecia, e o erro contrário —
           * uma conta que passa a mandar material sem revisão — ninguém
           * descobre olhando a tela.
           *
           * **Independente de `aprovacao_cliente`**, e as quatro combinações
           * são legítimas: o elo que passa pelos dois, o que passa só pelo aval
           * interno (o normal), o que vai direto ao cliente, e o que não passa
           * por ninguém. Nenhum `check` as amarra, de propósito.
           */
          aprovacao_interna: boolean;
          /** Qual campo do card este elo enche: `pauta`, `legenda` ou nenhum
           *  (0046, virado coluna na 0087). */
          campo: string | null;
          /**
           * AS DUAS PONTAS SUGERIDAS SAÍRAM NA 0089, e com elas as colunas.
           *
           * Decisão do usuário: o fluxo é a sequência de ações, e cada mês tem
           * calendário próprio. A sugestão continua existindo e é DERIVADA da
           * ordem do elo na corrente — `periodosSugeridosDoFluxo()` em
           * `lib/dominio/social-flows.ts` —, então ela serve a um fluxo de três
           * elos e a um de dez sem nada guardado. É "atraso não é coluna"
           * aplicado a uma sugestão: o que dá para calcular não se guarda.
           */
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };

      /**
       * Um ENVIO do mês de social ao cliente (migration 0090).
       *
       * O conjunto de peças que saiu num portão, numa rodada. Decisão do
       * usuário: a gestão deixa de clicar "Enviar ao cliente" peça por peça e
       * passa a clicar "Enviar o mês ao cliente", uma vez — o cliente recebe o
       * conjunto e decide peça por peça.
       *
       * **ELE NÃO GUARDA DECISÃO NENHUMA**, e nenhuma coluna aqui é negociável
       * nesse ponto: quantas aprovadas, quantas com ajustes, quantas decididas
       * — tudo sai das `approval_rounds` que apontam para ele por `lote_id`.
       * Duas fontes de verdade para o mesmo fato é o que produziu a confusão
       * que este sprint existe para desfazer. É a decisão de "atraso não é
       * coluna" e de `maoDoPost()`.
       *
       * **Sem Insert**: quem cria é `enviar_mes_ao_cliente()`, porque o lote e
       * as N rodadas são gravados juntos, numa transação só — a mesma decisão
       * de `abrir_campanha()` (0051) e de `solicitar_notas_do_mes()` (0066).
       * Pelo PostgREST seriam N+2 idas, e a terceira falhando deixaria um lote
       * com metade das peças dentro, com o cliente vendo um conjunto incompleto
       * e nada na tela dizendo o que faltou.
       *
       * **E o Update aceita UMA coluna**, `recado`: ela é a mensagem da agência
       * e pode ser corrigida antes de o cliente abrir. `fechado_em` é escrito
       * pelo gatilho `approval_rounds_fecha_o_lote`, que é `security definer` —
       * é carimbo, não decisão.
       */
      social_lotes: {
        Row: {
          id: string;
          /** A demanda do mês (`tasks.social_do_mes` preenchido). */
          task_id: string;
          /**
           * A ETAPA DO MÊS que é o portão — uma subtarefa com `social_papel`.
           *
           * **Não é `social_flow_steps`**, e a escolha é mecânica: aqueles elos
           * são apagados e reinseridos a cada edição do fluxo (0087), então uma
           * chave estrangeira para eles travaria o `delete` e a aba Fluxos
           * pararia de salvar em toda conta que já tivesse enviado um mês.
           */
          etapa_id: string;
          /**
           * Qual rodada deste portão: 1 na primeira vez, 2 quando as peças que
           * voltaram são reenviadas.
           *
           * **Não é o `numero_rodada` das rodadas de aprovação** — aquele é a
           * sequência de cada post, e o cabeçalho da 0090 explica por que os
           * dois não podem ser o mesmo número: por portão ele reiniciaria em 1
           * e colidiria com o índice único do post.
           */
          numero_rodada: number;
          enviado_por: string | null;
          enviado_em: string;
          /** Quando a última peça recebeu resposta. Carimbo, escrito por
           *  gatilho a partir das rodadas — nunca à mão. */
          fechado_em: string | null;
          /** A mensagem da agência que viajou com o envio. O cliente lê; é a
           *  única coisa do lote que ele lê. */
          recado: string | null;
          created_at: string;
        };
        Insert: never;
        Update: { recado?: string | null };
        Relationships: [];
      };

      posts: {
        Row: {
          copy: string | null;
          task_extra_id: string | null;
          // O grupo de etapas do extra dentro da demanda do mês (0233).
          etapa_extra_id: string | null;
          /** Esperando material (0244): sai da conta das fases do mês. */
          aguardando_material: boolean;
          oculto: boolean;
          aguardando_material_desde: string | null;
          id: string;
          client_id: string;
          /**
           * A DEMANDA DO MÊS DE SOCIAL deste post (migration 0088).
           *
           * Era `subtask_id`, a ponte genérica da 0032 que a 0061 passou a
           * usar para a LINHA DO POST no board. Sem essa linha não há o que
           * guardar, e a pergunta que o produto faz é outra: de que MÊS este
           * post é. Nulo = post avulso, fora de um mês aberto — e aí ele não
           * tem corrente nenhuma, como antes da 0045.
           */
          social_task_id: string | null;
          tema: string;
          legenda: string | null;
          /** O que este post vai dizer, escrito na etapa Pauta (0046). É
           *  CONVERSA INTERNA — a legenda é que vai ao cliente e ao ar, e
           *  escrever a pauta nela mandaria a pauta junto. */
          pauta: string | null;
          /** 0203: a campanha (rótulo livre) a que o post se refere. */
          campanha_rotulo: string | null;
          // NULA ENQUANTO NINGUEM DEFINIU (0044). O mes de social abre em
          // branco e quem produz distribui as datas -- "sem data ainda" e um
          // estado de verdade do trabalho, e a coluna precisa conseguir
          // representa-lo. Post sem data nao vai ao cliente: quem recusa e
          // `validar_nova_rodada`, nao a tela.
          data_publicacao: string | null;
          horario: string | null;
          /**
           * AS REDES desta peça (0082). Lista, e `plataforma` singular foi
           * APAGADA: a mesma arte sai no Instagram e no Facebook, e uma
           * coluna "a rede principal" ao lado seria o segundo lugar onde o
           * mesmo fato diverge.
           */
          plataformas: PlataformaSocial[];
          formato: string | null;
          midia: PostMidia;
          /**
           * O video em OUTRO LUGAR: Drive, YouTube (0042, decisao do usuario).
           *
           * O par dele e `video_caminho`, logo abaixo, e sao DUAS colunas
           * porque o `check` `posts_video_url_http` cobra `^https?://` -- e
           * caminho de bucket nao e endereco. Relaxa-lo faria esta coluna
           * querer dizer duas coisas, e todo leitor teria que perguntar qual.
           */
          video_url: string | null;
          /**
           * O video DENTRO do Full Hub: caminho em `posts-artes` (0120).
           *
           * O item 30 abriu o upload para MP4, MOV e WEBM, e o link nao saiu
           * -- ganhou um irmao. Quem responde "este post tem video" e
           * `post_tem_video()` no Postgres e `postTemVideo()` em
           * `lib/dominio/posts.ts`, um de cada lado, como sempre nesta casa.
           *
           * **E o video NAO entra em `post_versions.arquivos`**, que era o
           * caminho mais curto e esta errado: `sincronizar_post_com_a_versao`
           * escreve `arte_url := arquivos->0->>'url'` -- o primeiro ARQUIVO e
           * nao a primeira imagem --, entao um MP4 no inicio da lista viraria
           * a CAPA e o card sairia com moldura quebrada.
           */
          video_caminho: string | null;
          status: ContentStatus;
          // A CAPA. Num carrossel e o primeiro slide, escrito pelo trigger
          // `post_versions_sincroniza` -- e por isso que o calendario, o card
          // e a miniatura do portal nao sabem que carrossel existe.
          arte_url: string | null;
          thumbnail_url: string | null;
          versao_atual: number;
          prazo_aprovacao: string | null;
          // Escrito pelo trigger `approval_rounds_marca_post` (0032), nunca a
          // mao: enviar E abrir a rodada de escopo cliente.
          enviado_em: string | null;
          // Para quem a gestao liberou a producao (0042). Nulo = ninguem
          // pegou. NAO e `criado_por`: depois da 0042 quem cria e a gestao,
          // que abre o briefing, e quem produz e esta pessoa.
          responsavel_id: string | null;
          criado_por: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          copy?: string | null;
          task_extra_id?: string | null;
          etapa_extra_id?: string | null;
          aguardando_material?: boolean;
          oculto?: boolean;
          aguardando_material_desde?: string | null;
          /** 0206: anda junto com a etapa anterior. */
          junto_da_anterior?: boolean;
          id?: string;
          client_id: string;
          social_task_id?: string | null;
          tema: string;
          legenda?: string | null;
          pauta?: string | null;
          /** 0203: a campanha (rótulo livre) a que o post se refere. */
          campanha_rotulo?: string | null;
          data_publicacao?: string | null;
          horario?: string | null;
          plataformas: PlataformaSocial[];
          formato?: string | null;
          midia?: PostMidia;
          video_url?: string | null;
          video_caminho?: string | null;
          arte_url?: string | null;
          thumbnail_url?: string | null;
          prazo_aprovacao?: string | null;
          responsavel_id?: string | null;
          criado_por?: string | null;
        };
        Update: {
          copy?: string | null;
          task_extra_id?: string | null;
          etapa_extra_id?: string | null;
          aguardando_material?: boolean;
          oculto?: boolean;
          aguardando_material_desde?: string | null;
          /** 0206: anda junto com a etapa anterior. */
          junto_da_anterior?: boolean;
          tema?: string;
          legenda?: string | null;
          pauta?: string | null;
          campanha_rotulo?: string | null;
          // E DE QUEM PRODUZ, desde a 0044 (decisao do usuario): a Social
          // Media distribui o mes. O trigger `posts_protege_colunas` deixou de
          // recusar o colaborador aqui.
          data_publicacao?: string | null;
          horario?: string | null;
          plataformas?: PlataformaSocial[];
          formato?: string | null;
          midia?: PostMidia;
          video_url?: string | null;
          video_caminho?: string | null;
          arte_url?: string | null;
          thumbnail_url?: string | null;
          prazo_aprovacao?: string | null;
          social_task_id?: string | null;
          status?: ContentStatus;
          // Quem libera e a gestao: o trigger `posts_protege_colunas` (0042)
          // recusa o colaborador que tentar, e a recusa diz por que.
          responsavel_id?: string | null;
        };
        Relationships: [];
      };

      /**
       * As referências de apoio de um post (0046).
       *
       * Mesma forma de `task_referencias`, de propósito: quem sabe mexer numa
       * sabe mexer na outra. `tipo` fica de fora — aqui é sempre link, porque
       * a arte tem lugar próprio (a versão) e um arquivo solto no meio das
       * referências seria uma segunda porta para o material final.
       *
       * **SEM Update**, e a ausência é a regra: editar o endereço de uma
       * referência que alguém já abriu é trocar o destino embaixo de quem a
       * leu. Apaga e põe outra. `adicionado_por` também fica fora — quem
       * assina é o trigger, porque policy não limita coluna.
       */
      post_referencias: {
        Row: {
          id: string;
          post_id: string;
          url: string;
          titulo: string | null;
          adicionado_por: string | null;
          created_at: string;
        };
        Insert: {
          post_id: string;
          url: string;
          titulo?: string | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };

      /**
       * A CAIXINHA de um post numa etapa do mês de social (migration 0088).
       *
       * O "12 de 18" do cabeçalho da etapa. Ela substitui `post_etapas`, que
       * era a corrente inteira repetida em CADA post: um mês de doze posts com
       * cinco fases tinha sessenta linhas de trabalho, e a conta que elas
       * descreviam não é a que acontece — o redator escreve as doze legendas
       * de uma vez.
       *
       * Decisão do usuário, em uma frase: *"a produção vira mensal, a
       * aprovação continua por post"*. A etapa é do mês (uma subtarefa, com
       * dono, prazo e relógio) e a caixinha é do post dentro dela.
       *
       * `concluido_em` e `concluido_por` ficam fora de Insert e de Update:
       * quem carimba é o trigger `post_etapa_progresso_regras`, e uma caixinha
       * marcada sem data e sem autor é uma linha que não serve para relatório
       * nenhum. Policy não limita coluna.
       */
      post_etapa_progresso: {
        Row: {
          id: string;
          post_id: string;
          /** A etapa do MÊS — uma subtarefa com `social_papel` preenchido. */
          subtask_id: string;
          concluido: boolean;
          concluido_em: string | null;
          concluido_por: string | null;
          /**
           * O pedido do cliente sobre ESTE post, nesta etapa.
           *
           * É a coluna que a etapa de Ajustes da 0045 deixou de precisar: com
           * a etapa sendo do mês, criar uma "Ajustes" por pedido afirmaria que
           * o mês inteiro voltou por causa de uma peça. Quem escreve aqui é
           * `posts_corrente_do_cliente`, no instante em que ele recusa.
           */
          observacao: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          subtask_id: string;
          concluido?: boolean;
          observacao?: string | null;
        };
        Update: {
          concluido?: boolean;
          observacao?: string | null;
        };
        Relationships: [];
      };

      /**
       * O histórico de artes e legendas de um post.
       *
       * `numero_versao` fica fora de Insert: quem numera é o trigger
       * `post_versions_numera`, para duas abas salvando ao mesmo tempo não
       * baterem no `unique`.
       */
      post_versions: {
        Row: {
          id: string;
          post_id: string;
          numero_versao: number;
          arte_url: string | null;
          thumbnail_url: string | null;
          // Os slides desta versao, em ordem. A CAPA continua em
          // `posts.arte_url`, alimentada pelo primeiro slide.
          arquivos: ArquivoDaVersao[];
          /** Esta versão APAGOU o material do post (0048).
           *
           *  É coluna e não array vazio porque `arquivos` é `not null default
           *  '[]'`: vazio quer dizer "esta versão não falou de arquivo", que é
           *  o caso de toda versão que só mexe na legenda. */
          removeu_arquivos: boolean;
          video_url: string | null;
          /** O caminho do video desta versao (0120). Sem ele, trocar o video
           *  nao entraria no historico -- e a regra do modulo desde a 0032 e
           *  que versao gravada nunca se reescreve. */
          video_caminho: string | null;
          legenda: string | null;
          notas_mudanca: string | null;
          criado_por: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          arte_url?: string | null;
          thumbnail_url?: string | null;
          arquivos?: ArquivoDaVersao[];
          removeu_arquivos?: boolean;
          video_url?: string | null;
          video_caminho?: string | null;
          legenda?: string | null;
          notas_mudanca?: string | null;
          criado_por?: string | null;
        };
        Update: { notas_mudanca?: string | null };
        Relationships: [];
      };

      /**
       * Comentário de post ou de entregável.
       *
       * `interno` está no Insert de propósito: a equipe escolhe. O que impede
       * o cliente de escolher não é o tipo — é o trigger `comments_normaliza`,
       * que reescreve para `false` quem não é da equipe. Policy não limita
       * coluna, e tipo muito menos.
       *
       * Sem Update: comentário preso a uma rodada é o registro do que foi
       * pedido e do que foi respondido, e não se reescreve.
       */
      comments: {
        Row: {
          id: string;
          content_type: TipoDeConteudo;
          content_id: string;
          approval_round_id: string | null;
          autor_id: string;
          texto: string;
          resposta_a: string | null;
          interno: boolean;
          /**
           * De qual quadro da composição é o comentário, contado de zero.
           * Nulo = da peça inteira, que é todo comentário anterior à 0126.
           *
           * **A âncora é a POSIÇÃO e não a URL do slide, e isso foi medido:**
           * `gravarVersao` recebe a lista `arquivos` inteira e o editor manda
           * os arquivos que acabaram de subir, então a v2 de um carrossel
           * consertado tem caminhos todos novos no bucket — pela URL, a
           * thread se perderia a cada versão, no instante em que quem produz
           * está lendo o pedido para atender.
           */
          card_indice: number | null;
          /**
           * A versão que estava na tela quando o comentário foi escrito.
           *
           * É ela que impede o índice de mentir: remover um slide do meio
           * grava uma versão nova com o que restou (0048), e os quadros
           * ANDAM — sem a versão, o pedido do terceiro de cinco se leria como
           * sendo do terceiro de quatro.
           */
          card_versao: number | null;
          editado_em: string | null;
          marca_x: number | null;
          marca_y: number | null;
          marca_card: number | null;
          marca_tempo: number | null;
          marca_ref: string | null;
          trecho: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          content_type: TipoDeConteudo;
          content_id: string;
          approval_round_id?: string | null;
          autor_id: string;
          texto: string;
          resposta_a?: string | null;
          interno?: boolean;
          /** Os dois ou nenhum — `comments_card_coerente` (0126). */
          card_indice?: number | null;
          card_versao?: number | null;
          marca_x?: number | null;
          marca_y?: number | null;
          marca_card?: number | null;
          marca_tempo?: number | null;
          marca_ref?: string | null;
          trecho?: string | null;
        };
        // Só o texto muda — o gatilho da 0163 devolve o resto.
        Update: { texto?: string };
        Relationships: [];
      };

      /**
       * O formato de campanha da casa -- a Wave e o que mais vier.
       *
       * `estrutura_json` e uma arvore em `jsonb`, e nao um par de tabelas como
       * o workflow de task. A diferenca e o que se faz com cada um: o workflow
       * guarda funcao, prazo relativo e responsavel por etapa, coisas que se
       * consultam; isto aqui e uma lista de nomes que alguem edita inteira
       * antes de salvar. Normalizar seria criar duas tabelas para servir um
       * `select * where id = ?`.
       *
       * `client_id` nulo e template da casa, que serve a todo cliente.
       */
      campaign_templates: {
        Row: {
          id: string;
          nome: string;
          descricao: string | null;
          estrutura_json: EstruturaDeTemplate;
          client_id: string | null;
          ativo: boolean;
          criado_por: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          nome: string;
          descricao?: string | null;
          estrutura_json: EstruturaDeTemplate;
          client_id?: string | null;
          ativo?: boolean;
          criado_por?: string | null;
        };
        Update: {
          nome?: string;
          descricao?: string | null;
          estrutura_json?: EstruturaDeTemplate;
          ativo?: boolean;
        };
        Relationships: [];
      };

      campaigns: {
        Row: {
          id: string;
          client_id: string;
          nome: string;
          descricao: string | null;
          data_inicio: string;
          data_fim: string;
          template_id: string | null;
          status: CampaignStatus;
          capa_url: string | null;
          // O BRIEFING ESTRUTURADO (0125). Sete colunas e nao um jsonb: elas
          // sao consultadas item a item -- `publico` e a coluna por onde um
          // relatorio agruparia --, e num jsonb a tela inventa as chaves ate
          // a segunda escrever `tom_voz` onde a primeira escreveu
          // `tom_de_voz`, sem erro em lugar nenhum. `check:tipos` liga
          // migration a COLUNA e nao liga chave de jsonb a nada.
          //
          // Elas ficam fora de Insert de proposito: quem cria a campanha e
          // `abrir_campanha()`, cuja assinatura nao muda (0061) -- o briefing
          // e uma SEGUNDA escrita, depois de a RPC devolver, que e a forma da
          // vertente na 0122.
          objetivo: string | null;
          publico: string | null;
          mensagem: string | null;
          produtos: string | null;
          tom_de_voz: string | null;
          canais: string[] | null;
          restricoes: string | null;
          // A DEMANDA da campanha (0051). Fica FORA de Insert e de Update:
          // quem liga as duas e `abrir_campanha()`, numa transacao so. Ligar
          // a mao daria campanha apontando para demanda de outro cliente.
          task_id: string | null;
          drive_folder_id: string | null;
          criado_por: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          nome: string;
          descricao?: string | null;
          data_inicio: string;
          data_fim: string;
          template_id?: string | null;
          status?: CampaignStatus;
          capa_url?: string | null;
          drive_folder_id?: string | null;
          criado_por?: string | null;
        };
        Update: {
          nome?: string;
          descricao?: string | null;
          data_inicio?: string;
          data_fim?: string;
          status?: CampaignStatus;
          capa_url?: string | null;
          drive_folder_id?: string | null;
          // O briefing se edita (0125), e quem o banco deixa editar e
          // `is_atendimento()` -- `campaigns_update` e is_staff() desde a
          // 0033 porque e por ela que quem produz troca a CAPA, e a trava de
          // coluna e o trigger `campaigns_protege_colunas`: policy nao limita
          // coluna.
          objetivo?: string | null;
          publico?: string | null;
          mensagem?: string | null;
          produtos?: string | null;
          tom_de_voz?: string | null;
          canais?: string[] | null;
          restricoes?: string | null;
        };
        Relationships: [];
      };

      /**
       * Um entregavel da campanha. `parent_id` nulo e item de topo.
       *
       * **`status` esta no Update, e no grupo ele e descartado.** Quem tem
       * filho para de ser unidade de trabalho -- a mesma regra da Task com as
       * subtarefas e da etapa com as sub-etapas --, e o status que o grupo
       * mostra sai de `status_do_entregavel()`. Descartar em vez de recusar e
       * escolha: quem edita um grupo quase sempre esta mexendo no nome, na
       * ordem ou no prazo, e recusar o update inteiro por causa de um campo
       * que a tela nem mostra travaria o trabalho para proteger um valor que
       * ninguem le.
       *
       * **`enviado_em` fica fora dos dois.** Quem carimba e o trigger
       * `approval_rounds_marca_conteudo`, no instante em que a rodada de
       * escopo cliente nasce: enviar E abrir a rodada. Separados, daria para
       * ter rodada de um material que o cliente nao enxerga.
       */
      deliverables: {
        Row: {
          id: string;
          campaign_id: string;
          parent_id: string | null;
          subtask_id: string | null;
          nome: string;
          descricao: string | null;
          // De que tipo e esta peca (0122). OPCIONAL: a peca anterior a
          // migration nao tem, e a que nasce de uma etapa acrescentada a mao
          // na demanda tambem nao -- la nao ha onde escolher.
          tipo: DeliverableTipo | null;
          ordem: number;
          status: ContentStatus;
          prazo: string | null;
          arte_url: string | null;
          thumbnail_url: string | null;
          arquivo_nome: string | null;
          versao_atual: number;
          responsavel_id: string | null;
          enviado_em: string | null;
          visivel_no_portal: boolean;
          tipo_nome: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          campaign_id: string;
          parent_id?: string | null;
          subtask_id?: string | null;
          nome: string;
          descricao?: string | null;
          tipo?: DeliverableTipo | null;
          ordem?: number;
          status?: ContentStatus;
          prazo?: string | null;
          arte_url?: string | null;
          thumbnail_url?: string | null;
          arquivo_nome?: string | null;
          responsavel_id?: string | null;
        };
        Update: {
          nome?: string;
          descricao?: string | null;
          tipo?: DeliverableTipo | null;
          ordem?: number;
          status?: ContentStatus;
          prazo?: string | null;
          arte_url?: string | null;
          thumbnail_url?: string | null;
          arquivo_nome?: string | null;
          responsavel_id?: string | null;
          subtask_id?: string | null;
          visivel_no_portal?: boolean;
          tipo_nome?: string | null;
        };
        Relationships: [];
      };

      /**
       * QUANTOS MATERIAIS DE CADA TIPO A CAMPANHA COMBINOU (migration 0122).
       *
       * So a quantidade PLANEJADA e gravada. Produzida, entregue, aprovada e
       * em ajustes sao contadas do estado de cada peca, pela regra de que o
       * que da para calcular nao se guarda -- e quem conta e
       * `composicao_da_campanha()`, num lugar so.
       *
       * Esta nao da para calcular: apagar uma peca nao pode reescrever o que
       * foi combinado com o cliente.
       *
       * Sem Delete do lado do cliente, e a ausencia e a regra: o
       * `on delete cascade` leva a composicao junto com a campanha, e nao ha
       * o que apagar sozinho.
       */
      campaign_composicao: {
        Row: {
          campaign_id: string;
          tipo: DeliverableTipo;
          quantidade: number;
          // O formato e a medida combinados daquele tipo (0125). Texto pela
          // razao de `posts.formato`: o vocabulario muda a cada temporada de
          // produto das plataformas, e metade do que a agencia combina e
          // proporcao ou nome de papel.
          formato: string | null;
          dimensoes: string | null;
          created_at: string;
        };
        Insert: {
          campaign_id: string;
          tipo: DeliverableTipo;
          quantidade: number;
          formato?: string | null;
          dimensoes?: string | null;
        };
        Update: {
          quantidade?: number;
          formato?: string | null;
          dimensoes?: string | null;
        };
        Relationships: [];
      };

      /**
       * O historico de arquivos de um entregavel.
       *
       * `numero_versao` fica fora de Insert pela mesma razao de
       * `post_versions`: quem numera e o trigger, para duas abas salvando ao
       * mesmo tempo nao baterem no `unique`.
       *
       * Sem Update nem Delete do lado do cliente -- e a ausencia de policy de
       * escrita e a trava, nao a ausencia do botao: reverter muda o que vai
       * ao ar, e quem responde por isso e a agencia.
       */
      deliverable_versions: {
        Row: {
          id: string;
          deliverable_id: string;
          numero_versao: number;
          arte_url: string | null;
          // Os arquivos desta versao, ordenados (0053). Mesma forma de
          // `post_versions.arquivos`: a capa e a primeira IMAGEM da lista.
          arquivos: Json;
          thumbnail_url: string | null;
          arquivo_nome: string | null;
          notas_mudanca: string | null;
          criado_por: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          deliverable_id: string;
          arte_url?: string | null;
          arquivos?: Json;
          thumbnail_url?: string | null;
          arquivo_nome?: string | null;
          notas_mudanca?: string | null;
          criado_por?: string | null;
        };
        // `arquivos` entra na 0185: o arquivo novo se junta à versão que
        // ainda não foi a análise.
        Update: { notas_mudanca?: string | null; arquivos?: Json };
        Relationships: [];
      };
      /**
       * Convenções, feiras, lançamentos, reuniões e feriados de cliente
       * (migration 0055).
       *
       * `client_id` nulo = evento da agência inteira, e é por isso que a
       * coluna aceita nulo em vez de exigir um cliente: reunião de equipe e
       * treinamento interno não pertencem a conta nenhuma.
       */
      events: {
        Row: {
          id: string;
          nome: string;
          descricao: string | null;
          tipo: EventoTipo;
          client_id: string | null;
          data_inicio: string;
          data_fim: string;
          dia_inteiro: boolean;
          hora_inicio: string | null;
          hora_fim: string | null;
          local: string | null;
          link: string | null;
          cor: string | null;
          bloqueia_ferias: boolean;
          criado_por: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          nome: string;
          descricao?: string | null;
          tipo?: EventoTipo;
          client_id?: string | null;
          data_inicio: string;
          data_fim: string;
          dia_inteiro?: boolean;
          hora_inicio?: string | null;
          hora_fim?: string | null;
          local?: string | null;
          link?: string | null;
          cor?: string | null;
          bloqueia_ferias?: boolean;
          criado_por: string;
        };
        Update: {
          nome?: string;
          descricao?: string | null;
          tipo?: EventoTipo;
          client_id?: string | null;
          data_inicio?: string;
          data_fim?: string;
          dia_inteiro?: boolean;
          hora_inicio?: string | null;
          hora_fim?: string | null;
          local?: string | null;
          link?: string | null;
          cor?: string | null;
          bloqueia_ferias?: boolean;
        };
        Relationships: [];
      };
      /**
       * Quem vai. VAZIO QUER DIZER TODO MUNDO — e não "ninguém": um evento da
       * agência não lista as dez pessoas uma a uma (migration 0055).
       */
      event_participants: {
        Row: { id: string; event_id: string; user_id: string };
        Insert: { id?: string; event_id: string; user_id: string };
        Update: never;
        Relationships: [];
      };
      /**
       * POR ONDE CADA PESSOA PASSOU EM CADA TOUR (0101).
       *
       * Os PASSOS não estão aqui, e isso é a decisão da migration: eles são
       * interface — o seletor, a rota, a frase — e moram em `src/lib/tour/`,
       * versionando junto com a tela. O banco guarda uma coisa só.
       *
       * `iniciado_em` e `finalizado_em` ficam **fora** de `Insert` e de
       * `Update`: quem as escreve é o trigger `tour_progresso_carimba`, que
       * descarta o que vier no pedido — a mesma razão pela qual
       * `tempo_medido_segundos` e `andando_desde` ficam de fora em `subtasks`.
       * Tentar gravá-las passa a ser erro de tipo antes de ser recusa calada
       * do banco.
       *
       * `user_id` entra no `Insert` porque o `with check` da policy exige que
       * ele seja o de quem está gravando — a tela manda, e o banco confere. E
       * não entra no `Update`: mover a linha para outro nome é recusado, e o
       * campo aqui só serviria para alguém tentar.
       */
      // O que a equipe sugere para o Full Hub (0158).
      relatorios: {
        Row: {
          id: string;
          client_id: string;
          titulo: string;
          subtitulo: string | null;
          periodo_inicio: string;
          periodo_fim: string;
          blocos: Json;
          publicado_em: string | null;
          criado_por: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          titulo: string;
          subtitulo?: string | null;
          periodo_inicio: string;
          periodo_fim: string;
          blocos?: Json;
          publicado_em?: string | null;
          criado_por?: string | null;
        };
        Update: {
          titulo?: string;
          subtitulo?: string | null;
          periodo_inicio?: string;
          periodo_fim?: string;
          blocos?: Json;
          publicado_em?: string | null;
        };
        Relationships: [];
      };
      comment_reactions: {
        Row: {
          comment_id: string;
          user_id: string;
          emoji: string;
          created_at: string;
        };
        Insert: {
          comment_id: string;
          user_id: string;
          emoji: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      decisoes_por_arquivo: {
        Row: {
          round_id: string;
          arquivo: string;
          nome: string | null;
          decisao: string;
          comentario: string | null;
          decidido_por: string | null;
          created_at: string;
        };
        // Só `decidir_arquivos_da_rodada()` grava (0186).
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      entrega_marcas: {
        Row: {
          id: string;
          entrega_id: string;
          autor_id: string;
          x: number | null;
          y: number | null;
          tempo: number | null;
          pagina: number | null;
          texto: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          entrega_id: string;
          autor_id: string;
          x?: number | null;
          y?: number | null;
          tempo?: number | null;
          pagina?: number | null;
          texto: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      tipos_de_entregavel: {
        Row: {
          id: string;
          client_id: string | null;
          nome: string;
          ativo: boolean;
          criado_por: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id?: string | null;
          nome: string;
          ativo?: boolean;
          criado_por?: string | null;
        };
        Update: {
          nome?: string;
          ativo?: boolean;
        };
        Relationships: [];
      };
      /** 0193: as pastas da conta no Portal do Cliente. */
      portal_pastas: {
        Row: {
          id: string;
          client_id: string;
          nome: string;
          ordem: number;
          criado_por: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          nome: string;
          ordem?: number;
        };
        Update: {
          nome?: string;
          ordem?: number;
        };
        Relationships: [];
      };
      /** 0193: em qual pasta do portal a demanda está (uma por demanda). */
      portal_pasta_demandas: {
        Row: {
          task_id: string;
          pasta_id: string;
        };
        Insert: {
          task_id: string;
          pasta_id: string;
        };
        Update: {
          pasta_id?: string;
        };
        Relationships: [];
      };
      /** O trabalho feito sem task oficial (0252); o Atendimento avalia. */
      tarefas_registradas: {
        Row: {
          id: string;
          autor_id: string;
          client_id: string | null;
          titulo: string;
          descricao: string | null;
          feito_em: string;
          minutos: number | null;
          situacao: "esperando" | "virou_task" | "so_registro";
          task_id: string | null;
          nota: string | null;
          avaliado_por: string | null;
          avaliado_em: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          autor_id: string;
          client_id?: string | null;
          titulo: string;
          descricao?: string | null;
          feito_em?: string;
          minutos?: number | null;
        };
        // Só a avaliação muda — o registro é travado por gatilho.
        Update: {
          situacao?: "esperando" | "virou_task" | "so_registro";
          task_id?: string | null;
          nota?: string | null;
        };
        Relationships: [];
      };
      sugestoes: {
        Row: {
          id: string;
          autor_id: string;
          texto: string;
          vista_em: string | null;
          vista_por: string | null;
          /** A resposta (0242), que a tela assina como "Full Hub". */
          resposta: string | null;
          respondida_em: string | null;
          respondida_por: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          autor_id: string;
          texto: string;
        };
        // Só a marca de vista e a resposta mudam — o texto e o autor são
        // travados por gatilho.
        Update: {
          vista_em?: string | null;
          vista_por?: string | null;
          resposta?: string | null;
          respondida_em?: string | null;
          respondida_por?: string | null;
        };
        Relationships: [];
      };
      primeiros_passos_dispensados: {
        Row: {
          id: string;
          user_id: string;
          chave: string;
          dispensado_em: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          chave: string;
        };
        // SEM `Update`, e a ausência é a tabela: a linha é a dispensa, e
        // desticar é o `delete` dela. `dispensado_em` tem default e não se
        // reescreve — mover a data seria dizer que ela dispensou hoje.
        Update: Record<string, never>;
        Relationships: [];
      };
      /**
       * O PESO DE CADA ROTA, por pessoa (0142).
       *
       * A chave primária é `(user_id, href)` e não um `id` — é a forma que faz
       * o `on conflict` de `registrar_visita` existir, e não há segunda linha
       * da mesma rota para um `id` distinguir.
       *
       * **`peso` É `string` E NÃO `number`, e isso não é descuido:** a coluna
       * é `numeric`, e o PostgREST entrega `numeric` como STRING para não
       * perder precisão em JavaScript. Declará-la `number` compila, passa no
       * lint, e ordena `"9"` acima de `"32"` na primeira vez que alguém
       * reordenar isto na tela. Quem converte é `lib/dados/visitas.ts`, num
       * lugar só.
       */
      route_visits: {
        Row: {
          user_id: string;
          href: string;
          peso: string;
          visto_em: string;
        };
        /**
         * SEM `Insert` E SEM `Update`, pela razão de `subtasks.andando_desde`:
         * quem escreve as duas colunas é `registrar_visita`, que faz a conta
         * do decaimento a partir do que já está gravado — um `insert` daqui
         * seria a segunda implementação da mesma conta, e a que divergiria é
         * esta, porque ninguém a relê. Tentar gravar é erro de tipo antes de
         * ser recusa do banco.
         */
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      tour_progresso: {
        Row: {
          id: string;
          user_id: string;
          tour_id: string;
          versao: number;
          status: TourStatus;
          passo_atual: number;
          passos_pulados: string[];
          passos_sem_ancora: string[];
          iniciado_em: string;
          finalizado_em: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          tour_id: string;
          versao?: number;
          status?: TourStatus;
          passo_atual?: number;
          passos_pulados?: string[];
          passos_sem_ancora?: string[];
        };
        Update: {
          versao?: number;
          status?: TourStatus;
          passo_atual?: number;
          passos_pulados?: string[];
          passos_sem_ancora?: string[];
        };
        Relationships: [];
      };
      /**
       * O relatorio de desempenho do social de UM mes de UMA conta (0150).
       *
       * **`publicado_em` E O PORTAO**, e e por ele que a policy do cliente
       * pergunta: o relatorio nasce rascunho, a social media digita os
       * numeros ao longo do mes, e o cliente so le depois que alguem decidiu
       * que esta pronto. Sem ele, um alcance digitado pela metade chegaria ao
       * portal no instante do `upsert`.
       *
       * **E `publicado_por` e carimbado por gatilho**, nunca digitado: policy
       * nao limita coluna, e sem o carimbo um PATCH diria que outra pessoa
       * publicou.
       */
      social_reports: {
        Row: {
          id: string;
          client_id: string;
          /** Sempre o dia 1, carimbado por gatilho. */
          competencia: string;
          /** A leitura do mes, escrita pela social media. O cliente le. */
          comentario: string | null;
          publicado_em: string | null;
          publicado_por: string | null;
          criado_por: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          competencia: string;
          comentario?: string | null;
          publicado_em?: string | null;
          publicado_por?: string | null;
          criado_por?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          competencia?: string;
          comentario?: string | null;
          publicado_em?: string | null;
          publicado_por?: string | null;
          criado_por?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      /**
       * Um numero de um relatorio: uma metrica, numa rede, naquele mes (0150).
       *
       * **O `unique (report_id, plataforma, metrica)` e o que faz a tela poder
       * ser um `upsert`**: redigitar o alcance do Instagram corrige o numero,
       * nunca acrescenta uma segunda linha — o erro que uma tabela de
       * lancamento solto comete e que ninguem ve, porque o total continua
       * somando.
       *
       * **`fonte` nasce com a tabela e hoje vale sempre `manual`.** Ela e a
       * unica parte da integracao automatica que esta aqui desde o comeco: no
       * dia em que o token da Meta existir, o que ele escreve entra por esta
       * mesma tabela, e a tela precisa poder dizer qual numero foi digitado e
       * qual foi puxado.
       */
      social_report_metrics: {
        Row: {
          id: string;
          report_id: string;
          plataforma: PlataformaSocial;
          metrica: MetricaSocial;
          valor: number;
          fonte: FonteDaMetrica;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          report_id: string;
          plataforma: PlataformaSocial;
          metrica: MetricaSocial;
          valor: number;
          fonte?: FonteDaMetrica;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          report_id?: string;
          plataforma?: PlataformaSocial;
          metrica?: MetricaSocial;
          valor?: number;
          fonte?: FonteDaMetrica;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Functions: {
      // As quatro perguntas derivadas do Academy (0096). Nenhuma escreve: o
      // estado de uma pessoa num item, a versão corrente, a versão que cobra
      // releitura, e as duas listas da obrigatoriedade.
      academy_estado_do_item: {
        Args: { p_user: string; p_item: string };
        Returns: string;
      };
      academy_versao_corrente: { Args: { p_item: string }; Returns: number };
      academy_versao_de_releitura: {
        Args: { p_item: string };
        Returns: number;
      };
      academy_obrigatorios_de: {
        Args: { p_user: string };
        Returns: {
          item_id: string;
          titulo: string;
          tipo: AcademyTipo;
          slug: string;
          categoria: string | null;
          estado: string;
          prazo: string | null;
          vencido: boolean;
        }[];
      };
      academy_acompanhamento: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          pessoa: string;
          funcao: TeamFuncao | null;
          item_id: string;
          item: string;
          tipo: AcademyTipo;
          estado: string;
          prazo: string | null;
          vencido: boolean;
        }[];
      };
      auth_role: { Args: Record<string, never>; Returns: UserRole };
      is_staff: { Args: Record<string, never>; Returns: boolean };
      is_socio: { Args: Record<string, never>; Returns: boolean };
      is_gestor: { Args: Record<string, never>; Returns: boolean };
      abre_social: { Args: Record<string, never>; Returns: boolean };
      conta_da_agencia: { Args: Record<string, never>; Returns: string };
      pode_financeiro: { Args: Record<string, never>; Returns: boolean };
      financeiro_liberado: { Args: Record<string, never>; Returns: boolean };
      is_atendimento: { Args: Record<string, never>; Returns: boolean };
      /** Quem faz a etapa, na ordem em que entrou (0114). */
      responsaveis_da_subtarefa: {
        Args: { p_subtask_id: string };
        Returns: string[];
      };
      /** As contas que a regra atende (0113). */
      contas_da_recorrencia: {
        Args: { p_recurrence_id: string };
        Returns: string[];
      };
      /** A pasta padrao da conta, ou nula (0113). */
      pasta_de_entrega_da_conta: {
        Args: { p_client_id: string };
        Returns: string | null;
      };
      pode_editar_task: { Args: { p_task_id: string }; Returns: boolean };
      /**
       * Os equipamentos que estao e que estiveram comigo (0069).
       *
       * Ela existe porque `assets_select` e `is_gestor()`: a linha do
       * equipamento carrega valor de aquisicao e nota fiscal, e policy nao
       * limita coluna. O recorte seguro sai daqui, e NAO tem essas duas.
       */
      meus_comodatos: {
        Args: Record<string, never>;
        Returns: {
          loan_id: string;
          asset_id: string;
          codigo: string | null;
          tipo: AssetTipo;
          nome: string;
          marca: string | null;
          modelo: string | null;
          numero_serie: string | null;
          foto_url: string | null;
          data_entrega: string;
          data_prevista_devolucao: string | null;
          data_devolucao: string | null;
          estado_entrega: AssetEstado;
          estado_devolucao: AssetEstado | null;
          acessorios: string | null;
          observacoes_entrega: string | null;
          termo_corpo: string | null;
          aceito_em: string | null;
          devolvido: boolean;
        }[];
      };
      confirmar_recebimento: {
        Args: { p_loan_id: string };
        Returns: undefined;
      };
      reportar_problema_do_comodato: {
        Args: { p_loan_id: string; p_texto: string };
        Returns: undefined;
      };
      /** O que ainda esta com uma pessoa — o que o desligamento mostra. */
      comodatos_em_aberto_de: {
        Args: { p_user_id: string };
        Returns: {
          loan_id: string;
          codigo: string | null;
          nome: string;
          data_entrega: string;
        }[];
      };
      /**
       * As etapas de um workflow com o responsavel JA RESOLVIDO para uma conta
       * (migration 0064).
       *
       * A ordem e a regra, e mora no banco para a bateria poder fixa-la:
       * pessoa explicita na etapa, senao a pessoa daquela funcao no cliente,
       * senao nulo. Pessoa desligada nao entra.
       *
       * `funcao_sem_dono` diz QUAL funcao faltou, e existe para a tela poder
       * nomea-la em vez de dizer "alguma etapa ficou sem dono".
       *
       * O prazo NAO vem daqui: ele sai de `data_inicio + prazo_offset_dias`, e
       * o inicio e da demanda, nao do workflow.
       */
      etapas_resolvidas_do_workflow: {
        Args: { p_template_id: string; p_client_id: string };
        Returns: {
          ordem: number;
          nome: string;
          responsavel_id: string | null;
          funcao_padrao: TeamFuncao | null;
          funcao_sem_dono: TeamFuncao | null;
          prioridade: TaskPrioridade;
          prazo_offset_dias: number | null;
          requer_aprovacao: boolean;
          tipo_aprovacao: TipoAprovacao | null;
          depende_de_ordem: number | null;
          /**
           * O pai de cada etapa, por posição (0108). A função foi RECRIADA com
           * `drop` antes do `create` — `create or replace` não troca o tipo de
           * retorno de uma `returns table` —, e esta linha acompanha à mão
           * porque `check:tipos` liga coluna e parâmetro e NÃO confere a forma
           * de um `returns table` recriado. Quem leria a coluna que falta é a
           * tela.
           */
          parent_ordem: number | null;
          /**
           * Quantas peças cada etapa entrega (0140), e ela PRECISA estar aqui:
           * é esta RPC que a tela chama quando há conta — ou seja, sempre que
           * alguém aplica o workflow numa demanda ou numa campanha. A leitura
           * crua de `workflow_steps` só atende a pré-visualização, então sem
           * esta coluna a quantidade existiria na tabela, apareceria no editor
           * e se perderia na hora de materializar.
           */
          quantidade: number;
          /**
           * Em que dias da semana as peças desta etapa saem (migration 0152) —
           * 0 (domingo) a 6 (sábado).
           *
           * **ELA PRECISA ESTAR AQUI PELA MESMA RAZÃO DA `quantidade`:** é
           * esta RPC que a tela chama quando há conta, e a leitura crua de
           * `workflow_steps` só atende a pré-visualização. Sem a coluna aqui,
           * os dias existiriam na tabela, apareceriam no editor, e **se
           * perderiam na hora de materializar** — as peças nasceriam numeradas
           * em vez de nomeadas pelo dia.
           *
           * E este bloco é mantido à MÃO: `check:tipos` liga coluna e
           * parâmetro e **não confere a forma de um `returns table`
           * recriado** — quem acrescentar uma coluna ao `returns table` da
           * função acrescenta a linha aqui no mesmo commit.
           */
          dias_da_semana: number[];
        }[];
      };
      /**
       * Quem da equipe ainda nao tem nota viva no mes (0066).
       *
       * A TELA CHAMA ANTES DO CLIQUE, e e a razao de ela existir separada de
       * `solicitar_notas_do_mes`: o dialogo diz quantas pessoas vao receber, e
       * um numero diferente do que sai seria a tela mentindo sobre o que o
       * botao acabou de fazer. E a decisao de `podeEnviarAoCliente()`.
       *
       * So o socio -- a primeira linha da funcao estoura para todo mundo.
       */
      quem_deve_nota: {
        Args: { p_competencia: string };
        Returns: { user_id: string; nome: string }[];
      };
      /**
       * Avisa quem ainda nao mandou a nota do mes e grava o pedido (0066).
       * Devolve quantas pessoas foram alcancadas.
       */
      solicitar_notas_do_mes: {
        Args: { p_competencia: string };
        Returns: number;
      };
      /**
       * Os meses em que a equipe me cobrou a nota e eu ainda nao mandei, com a
       * data do ultimo pedido -- que E o prazo (0066).
       *
       * `security definer` porque a policy de `invoice_requests` e do socio e
       * continua sendo: abrir o SELECT para `is_staff()` entregaria de lambuja
       * o `quantas_pessoas` de cada pedido, numa tela pessoal onde quantos
       * colegas estao devendo nao decide nada.
       */
      meus_pedidos_de_nota: {
        Args: Record<string, never>;
        /**
         * `pedido_id` e `dispensado` entraram na 0143, e é o par que permite o
         * pop-up global: o id porque a dispensa é do PEDIDO e não do mês — a
         * segunda cobrança traz o aviso de volta —, e `dispensado` porque a
         * faixa da tela de Notas Fiscais e o pop-up fazem a MESMA pergunta e
         * só divergem no que fazem com a resposta: ela ignora, ele filtra.
         */
        Returns: {
          pedido_id: string;
          competencia: string;
          pedido_em: string;
          dispensado: boolean;
        }[];
      };
      pode_aprovar_subtarefa: {
        Args: { p_subtask_id: string };
        Returns: boolean;
      };
      subtask_liberada: { Args: { p_subtask_id: string }; Returns: boolean };
      subtask_pendencias: {
        Args: { p_subtask_id: string };
        Returns: string | null;
      };
      /**
       * As pessoas com acesso as empresas de quem pergunta, com a data do
       * ultimo login (migration 0031).
       *
       * `security definer` porque devolve um agregado que a policy de
       * `client_access_log` nao deixaria montar linha a linha -- ela esconde o
       * rastro alheio de proposito, e a aba Usuarios precisa da DATA sem
       * precisar da lista.
       */
      etapas_da_campanha_para_o_cliente: {
        Args: { p_campanha: string };
        Returns: {
          id: string;
          parent_id: string | null;
          nome: string;
          status: ContentStatus;
          prazo: string | null;
          ordem: number;
          enviado: boolean;
        }[];
      };
      campanha_das_etapas: {
        Args: { p_ids: string[] };
        Returns: {
          subtask_id: string;
          campanha_id: string;
          campanha: string;
        }[];
      };
      marcar_escopo_do_ajuste: {
        Args: { p_round: string; p_escopo: string };
        Returns: undefined;
      };
      autores_dos_comentarios: {
        Args: { p_tipo: string; p_ids: string[] };
        Returns: {
          id: string;
          nome: string;
          avatar_url: string | null;
          da_agencia: boolean;
        }[];
      };
      quem_sao: {
        Args: { p_ids: string[] };
        Returns: {
          id: string;
          nome: string;
          avatar_url: string | null;
          empresa: string | null;
        }[];
      };
      rodadas_na_fila_de_aprovacao: {
        Args: { p_tipo: string };
        Returns: Database["public"]["Tables"]["approval_rounds"]["Row"][];
      };
      pedidos_do_escopo: {
        Args: { p_client_ids: string[]; p_competencia: string };
        Returns: { item_id: string; pedidos: number }[];
      };
      decidir_arquivos_da_rodada: {
        Args: { p_round: string; p_decisoes: Json };
        Returns: undefined;
      };
      avais_esperando_por_mim: {
        Args: Record<string, never>;
        Returns: {
          round_id: string;
          tipo: string;
          titulo: string | null;
          cliente: string | null;
          contexto: string | null;
          quem: string | null;
          quem_avatar: string | null;
          quando: string;
          link: string | null;
        }[];
      };
      posts_em_producao_do_portal: {
        Args: { p_mes: string; p_cliente?: string };
        Returns: {
          post_id: string;
          client_id: string;
          tema: string;
          data_publicacao: string | null;
          formato: string | null;
        }[];
      };
      demandas_do_portal: {
        Args: { p_cliente?: string };
        Returns: {
          task_id: string;
          client_id: string;
          titulo: string;
          prazo: string | null;
          concluida: boolean;
          esperando: boolean;
          etapas: Json;
          campanha_id: string | null;
        }[];
      };
      /** 0195: as demandas de uma campanha no portal, sem o corte de 14 dias. */
      demandas_da_campanha_no_portal: {
        Args: { p_campanha: string };
        Returns: {
          task_id: string;
          client_id: string;
          titulo: string;
          prazo: string | null;
          concluida: boolean;
          esperando: boolean;
          etapas: Json;
          campanha_id: string | null;
        }[];
      };
      /** 0195: quantos trabalhos cada campanha da conta tem e quantos acabaram. */
      trabalhos_das_campanhas_no_portal: {
        Args: { p_cliente: string };
        Returns: { campanha_id: string; total: number; concluidos: number }[];
      };
      usuarios_do_meu_cliente: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          nome: string;
          email: string;
          ultimo_acesso: string | null;
        }[];
      };
      decidir_rodada_do_cliente: {
        Args: {
          p_round_id: string;
          p_decisao: StatusRodada;
          p_comentario: string | null;
        };
        Returns: void;
      };
      /**
       * O portão da corrente que espera o cliente, e o texto dele (0076).
       *
       * Devolve zero linhas no caminho de sempre — o do Envio —, e é por isso
       * que a tela do portal trata a lista vazia como "nada a anunciar" em vez
       * de erro. `security definer` porque o cliente não tem policy em
       * `post_etapa_progresso` e não passa a ter.
       */
      o_que_o_cliente_decide: {
        Args: { p_post_id: string };
        Returns: { etapa: string; texto: string | null }[];
      };
      /**
       * QUAIS DESTAS PECAS JA FORAM PROGRAMADAS (migration 0111).
       *
       * Decisao do usuario: o cliente precisa saber, no portal dele, que a
       * peca aprovada ja foi agendada na rede. O fato e DERIVADO -- a caixinha
       * da fase `pos_entrega` fechada (0088) --, e ele nao tem policy na
       * corrente: a funcao e `security definer` e devolve so o agregado.
       *
       * `setof uuid` e NAO uma linha por peca com um booleano dentro: a
       * ausencia e a resposta, e e o que faz a tela nao precisar distinguir
       * "nao programada" de "a funcao nao respondeu".
       */
      pecas_programadas: { Args: { p_ids: string[] }; Returns: string[] };

      /**
       * OS ANIVERSARIOS DA EQUIPE numa janela (migration 0130).
       *
       * `security definer` porque o NOME mora em `profiles`, e as duas
       * policies de SELECT de la sao `own` e `is_gestor()`: um `join` numa
       * view `security_invoker` devolveria, para um colaborador, um
       * aniversario — o dele. A guarda e `is_staff()` escrita a mao na porta.
       *
       * `dia` e a data PROJETADA no ano da janela, nunca a de nascimento: o
       * ano fica na ficha, que e onde ele foi digitado.
       */
      aniversarios_do_periodo: {
        Args: { p_inicio: string; p_fim: string };
        Returns: { user_id: string; nome: string; dia: string }[];
      };
      my_client_ids: { Args: Record<string, never>; Returns: string[] };

      /**
       * DE QUE VERTENTE E CADA MATERIAL do portal (migration 0119).
       *
       * `security definer` porque o cliente NAO enxerga `tasks` -- a vertente
       * de uma peca de social mora na demanda do mes e a de uma peca de
       * campanha na demanda da campanha, e `tasks_select_cliente` exige uma
       * rodada de escopo cliente numa SUBTAREFA, que nenhuma das duas tem. E a
       * pegadinha que a 0090 e a 0091 pagaram: um `select` em `tasks` dentro de
       * uma consulta do cliente sempre volta vazio.
       *
       * **Ela recebe os IDS e nao a empresa**, pela razao de
       * `pecas_programadas`: devolvendo tudo o que a conta tem, ela entregaria
       * ao cliente a lista de ids de etapa, post e peca -- inclusive das que
       * ele nao pode ver.
       *
       * Devolve so o material que TEM vertente: a ausencia e a resposta.
       */
      vertente_dos_materiais: {
        Args: {
          p_subtasks?: string[];
          p_posts?: string[];
          p_entregaveis?: string[];
        };
        Returns: {
          tipo: string;
          conteudo_id: string;
          vertente_id: string;
        }[];
      };

      /**
       * Os dois carimbos da corrente que o cliente pode ler (migration 0154):
       * quando a peca entrou em criacao e quando foi para a revisao interna.
       * `security definer` com a guarda escrita a mao; so volta a peca que
       * tem ao menos um dos dois.
       */
      criacao_e_revisao_das_pecas: {
        Args: { p_ids: string[] };
        Returns: {
          post_id: string;
          producao_em: string | null;
          revisao_em: string | null;
        }[];
      };

      // --- O envio em lote do mes de social (migrations 0090 e 0091) -------
      //
      // `enviar_mes_ao_cliente` abre UM `social_lotes` e uma rodada de escopo
      // cliente por peca elegivel, numa transacao so. Decisao do usuario: a
      // unidade de envio passou a ser o MES; a decisao continua sendo de cada
      // peca.
      //
      // O QUARTO PARAMETRO E A 0128, e ele tem DEFAULT no banco: a lista de
      // argumentos mudou, entao a migration fez `drop` + `create` -- `create
      // or replace` criaria uma SEGUNDA funcao e a chamada antiga ficaria
      // ambigua (a licao da 0061). O default e o que mantem uma chamada de
      // tres argumentos resolvendo; o que ela passa a levar e a recusa da
      // trava, com a frase dizendo o que falta.
      enviar_mes_ao_cliente: {
        Args: {
          p_task_id: string;
          p_etapa_id: string;
          p_recado?: string | null;
          p_aprovador?: string | null;
        };
        Returns: {
          lote_id: string;
          portao: string;
          rodada: number;
          pecas: number;
          aprovador: string;
        };
      };
      // DE QUE EMPRESA E O MATERIAL (migration 0064), pelos tres tipos de
      // conteudo. O modal de envio a chama para preencher o campo Cliente, e
      // `validar_nova_rodada` a chama para achar a conta de que a trava da
      // 0128 precisa -- a MESMA funcao nos dois lados.
      cliente_da_rodada: {
        Args: { p_tipo: TipoDeConteudo; p_id: string };
        Returns: string | null;
      };
      // QUEM PODE APROVAR PELA CONTA (migration 0128): as pessoas ATIVAS com
      // acesso ao portal dela.
      //
      // DEFINICAO UNICA, DOIS LEITORES -- o gatilho `validar_nova_rodada`
      // confere a pertinencia de quem foi nomeado, e o modal de envio lista os
      // nomes. Duas consultas com o mesmo `where` seriam o lugar onde a lista
      // da tela e a trava do banco comecam a divergir.
      //
      // `security definer` porque o colaborador do Atendimento envia o mes
      // desde a 0090 e `profiles_select` e `own or is_gestor()`: sem ela o
      // modal dele abriria vazio e a tela afirmaria que a conta nao tem
      // ninguem. A guarda e `is_staff()`, porque esta devolve NOME e E-MAIL --
      // ao contrario de `quem_atende()`, que devolve uuid e nada mais.
      aprovadores_da_conta: {
        Args: { p_client_id: string };
        Returns: {
          user_id: string;
          nome: string;
          email: string;
        }[];
      };
      /**
       * Quem foi nomeado nesta rodada, na ordem em que foram (0129). A
       * primeira é `approval_rounds.aprovador_id`.
       */
      aprovadores_da_rodada: {
        Args: { p_round_id: string };
        Returns: {
          user_id: string;
          nome: string;
          email: string;
        }[];
      };
      /**
       * NOMEIA QUEM APROVA — no envio e na substituição (0129). Devolve
       * quantas pessoas ficaram na rodada.
       *
       * Só rodada de cliente ainda `pendente`; a lista não fica vazia; a
       * pertinência à conta é conferida pelo gatilho, com a MESMA pergunta de
       * `validar_nova_rodada`. Avisa quem ENTROU, e mais ninguém.
       */
      definir_aprovadores_da_rodada: {
        Args: { p_round_id: string; p_aprovadores: string[] };
        Returns: number;
      };
      /**
       * O MESMO, para o mês inteiro (0129): um laço sobre a função de cima em
       * cada peça pendente do lote, com UM aviso por pessoa no fim — o aviso
       * do lote é um só desde a 0090. Devolve quantas rodadas foram tocadas.
       */
      definir_aprovadores_do_lote: {
        Args: { p_lote_id: string; p_aprovadores: string[] };
        Returns: number;
      };
      /**
       * TOCA O SINO DE NOVO para quem já está nomeado (0129), sem abrir rodada
       * nova nem mexer em `solicitado_em`. Devolve quantos avisos saíram.
       */
      reenviar_aviso_da_rodada: {
        Args: { p_round_id: string };
        Returns: number;
      };
      /**
       * SOMA UMA VISITA À ROTA DE QUEM CHAMA (0142), com decaimento de
       * meia-vida de 30 dias e um respiro de 10 minutos em que nada muda.
       *
       * `Returns: undefined` porque ela é `returns void`: o que interessa é o
       * efeito, e quem a chama descarta o resultado de propósito — a razão
       * está no gravador do layout.
       *
       * **E ela NÃO recebe `user_id`:** a pessoa sai de `auth.uid()` dentro da
       * função. Um parâmetro aqui seria a porta para registrar visita no nome
       * de outra pessoa, e a policy o recusaria depois do clique.
       */
      registrar_visita: {
        Args: { p_href: string };
        Returns: undefined;
      };
      // A FASE DA VEZ do mes -- o primeiro portao do cliente ainda nao
      // concluido. `returns public.subtasks` e nao `returns table`, entao o
      // PostgREST entrega UM objeto e nao uma lista; sem portao ela devolve
      // nulo, que e a resposta normal de um mes que ainda nao chegou a nenhuma
      // fase de decisao.
      //
      // O `Returns` declara as TRES colunas que a tela le, e nao a linha
      // inteira de `subtasks`: a forma honesta seria `Tables<"subtasks">`, e
      // ela faria o `check:tipos` cobrar aqui cada coluna que a tabela ganhar
      // -- numa funcao que existe para responder uma pergunta de tres campos.
      portao_atual_do_mes: {
        Args: { p_task_id: string };
        Returns: {
          id: string;
          titulo: string;
          social_papel: SocialFlowPapel | null;
        } | null;
      };
      // As pecas que entram no proximo lote deste portao. `setof public.posts`,
      // entao o PostgREST entrega uma lista de linhas de post -- e a tela le o
      // `id` de cada uma, que e o que ela cruza com `o_que_falta_no_portao`.
      posts_elegiveis_do_portao: {
        Args: { p_task_id: string; p_etapa_id: string };
        Returns: { id: string }[];
      };
      // O que ainda nao pode sair, PECA POR PECA, com o motivo de cada uma. A
      // tela a chama para desligar o botao antes do clique e para montar o
      // link; `enviar_mes_ao_cliente` a chama para recusar nomeando.
      o_que_falta_no_portao: {
        Args: { p_task_id: string; p_etapa_id: string };
        Returns: { post_id: string; tema: string; motivo: string }[];
      };
      // A DEMANDA do mes, para o portal recortar a lista por ela e nao pela
      // data (0091). `security definer` porque o cliente nao enxerga `tasks`.
      mes_de_social_do_portal: {
        Args: { p_mes: string; p_client_id?: string | null };
        Returns: string | null;
      };
      // A FORMA E A DA 0100, e nao a da 0091: `task_id` e `esperando` entraram
      // para o bloco da tela inicial do portal sair numa ida ao banco. O
      // `drop function` antes do `create` e obrigatorio -- `create or replace`
      // nao troca o tipo de retorno de uma funcao `returns table`.
      meses_de_social_do_portal: {
        Args: { p_client_id?: string | null };
        Returns: {
          mes: string;
          task_id: string;
          pecas: number;
          esperando: number;
        }[];
      };

      // --- Cronometro da subtarefa (migration 0021) -----------------------
      // O gemeo em TypeScript e `minutosMedidos()`, em `lib/dominio/tempo.ts`.
      // Esta aqui serve a consulta e ao relatorio; a tela usa a de la, que
      // corre a cada segundo sem ir ao banco.
      tempo_medido_da_subtarefa: {
        Args: { p_subtask_id: string };
        Returns: number | null;
      };

      // --- Full Days e notificacoes (migration 0011) ----------------------
      dias_uteis: { Args: { inicio: string; fim: string }; Returns: number };
      /**
       * Os 13 feriados nacionais de um ano, CALCULADOS (migration 0151).
       *
       * `immutable`, e ela nao le nem escreve tabela nenhuma: os nove fixos
       * mais os quatro moveis, que saem da Pascoa pelo algoritmo gregoriano.
       * Medida contra as 78 linhas que a 0011 e a 0038 escreveram a mao -- as
       * seis Pascoas batem.
       *
       * NENHUMA TELA A CHAMA, e a ausencia e o desenho: quem a chama e
       * `garantir_feriados_nacionais()`. Ela esta declarada aqui porque a
       * conferencia de uma migration a usa, e porque uma funcao que o tipo nao
       * conhece e uma funcao que ninguem acha.
       */
      feriados_nacionais: {
        Args: { p_ano: number };
        Returns: { data: string; nome: string }[];
      };
      /**
       * Semeia os feriados nacionais dos anos que ainda nao foram semeados, e
       * devolve quantas linhas nasceram (migration 0151).
       *
       * A FAIXA RECUSA EM VEZ DE GRAMPEAR, e a primeira versao grampeava:
       * `greatest(p_de, 2020)` leva o pedido absurdo para DENTRO da faixa
       * valida e semeia onze anos que ninguem pediu -- medido, 1900 a 2100
       * gerava 65 linhas. Fora de [2024, 2060], ou com mais de 10 anos de
       * janela, ela devolve 0 e a leitura continua devolvendo o que a tabela
       * TEM.
       */
      garantir_feriados_nacionais: {
        Args: { p_de: number; p_ate: number };
        Returns: number;
      };
      /**
       * Os feriados de um periodo, garantindo antes que os anos dele ja tenham
       * sido semeados (migration 0151). E a porta que `lib/dados/` usa.
       *
       * A GARANTIA ACONTECE NA LEITURA e nao numa rotina de madrugada: a
       * rotina teria de adivinhar quantos anos a frente gerar, e e justamente
       * adivinhar errado que deixou a tabela acabando em 2030.
       */
      feriados_do_periodo: {
        Args: { p_inicio: string; p_fim: string };
        Returns: { data: string; nome: string; origem: string }[];
      };
      dias_do_pedido: {
        Args: { p_tipo: HrTipo; p_inicio: string; p_fim: string };
        Returns: number;
      };
      /**
       * Saldo de descanso: tudo o que os ciclos de 12 meses ja concederam,
       * menos tudo o que a pessoa ja tirou (migration 0039).
       *
       * SEM O ANO, e e a mudanca inteira: era `(p_user_id, p_ano)`. O nome
       * ficou no vocabulario antigo pela decisao da 0016 -- nome de funcao e
       * de coluna nao se renomeia em uso, e ninguem que usa o sistema os ve.
       */
      saldo_de_ferias: { Args: { p_user_id: string }; Returns: number };
      /**
       * Quantos PERÍODOS de day off a pessoa tirou no ciclo corrente.
       *
       * É um fato e não um limite: `parcelas_concedidas()` — que devolvia o
       * teto — foi apagada na 0116, junto com a trava do terceiro pedido.
       * Nenhuma tela do produto lê esta; quem a lê é a bateria.
       */
      parcelas_de_ferias: { Args: { p_user_id: string }; Returns: number };
      ciclos_de_descanso: { Args: { p_user_id: string }; Returns: number };
      inicio_do_ciclo: { Args: { p_user_id: string }; Returns: string | null };
      /**
       * Tudo o que a tela do saldo precisa, numa chamada so.
       *
       * A tela somava no navegador a partir da lista de pedidos e o banco
       * calculava a mesma coisa por outro caminho para validar. No modelo de
       * ciclo a conta depende da data de entrada, que a lista de pedidos nem
       * carrega -- entao ou a tela pergunta, ou mostra um numero que a trava
       * nao cumpre.
       */
      descanso_do_ciclo: {
        Args: { p_user_id: string };
        Returns: {
          inicio_do_ciclo: string | null;
          /**
           * O dia em que o próximo bloco de dias é conquistado — o próximo
           * aniversário da entrada (0074). É o que a tela mostra para quem
           * está no primeiro ciclo, onde `saldo` é zero: "0 de 0 dias" é
           * verdade e não diz nada, e a data responde por que.
           */
          proximo_em: string | null;
          ciclos: number;
          dias_concedidos: number;
          dias_usados: number;
          saldo: number;
          /**
           * **O PAR DE PARCELA SAIU NA 0116**, e com ele a trava do terceiro
           * pedido do ciclo: decisão do usuário, *"não vamos trabalhar nesse
           * esquema de parcelas, o período de 15 dias é corrido durante o
           * período de 1 ano"*. O que restringe é `saldo`, e mais nada.
           */
        }[];
      };
      /**
       * O dia em que a pessoa conquista o próximo bloco de dias (0074).
       *
       * A tela a recebe embutida em `descanso_do_ciclo`, e não a chama
       * direto: uma segunda ida ao banco para um campo que a primeira já
       * podia trazer é uma segunda chance de as duas discordarem.
       */
      proximo_descanso_em: {
        Args: { p_user_id: string };
        Returns: string | null;
      };
      decidir_solicitacao: {
        Args: {
          p_request_id: string;
          p_decisao: HrStatus;
          p_motivo: string | null;
        };
        Returns: void;
      };
      cancelar_solicitacao: {
        Args: { p_request_id: string; p_motivo?: string | null };
        Returns: void;
      };
      /**
       * Abre N posts de um cliente para um mês, SEM DATA (0044/0045).
       *
       * `p_quantidades` é uma LISTA de combinações desde a 0082 —
       * `[{"redes": ["instagram","facebook"], "quantidade": 12}]`, e doze no
       * Instagram junto com o Facebook são DOZE posts, não vinte e quatro. O
       * objeto da 0044 (`{"instagram": 12}`) é recusado com frase própria: ele
       * não sabe dizer combinação, porque a chave é uma rede só.
       * `p_responsaveis`
       * é `{"Social Media": uuid, "Redator": uuid, "Design": uuid}` — uma
       * pessoa por FUNÇÃO e não uma por etapa, porque a Pauta e o Programar do
       * mesmo post são da mesma social media.
       *
       * Transacional: ou nascem todos ou não nasce nenhum. Teto de 60 que
       * RECUSA em vez de cortar — aqui o número é digitado, e um zero a mais é
       * erro de digitação.
       */
      /**
       * Abre a campanha COM a demanda e as etapas, numa transacao so (0051).
       *
       * Cada entregavel vira uma etapa da Task da campanha; um grupo vira
       * etapa agrupadora, com os sub-itens como sub-etapas -- os mesmos tres
       * niveis que a demanda ja tinha.
       *
       * **Nao e `security definer`:** `campaigns_insert` e `tasks_insert`
       * continuam decidindo quem pode. Devolve o id da campanha.
       */
      /**
       * O resumo da tela inicial, num JSON so (0049).
       *
       * Os blocos que a pessoa PODE ver, decididos dentro da funcao: quem nao
       * e gestao recebe `meu_dia`, `precisa_de_mim` e `fora_hoje` e mais
       * nada. Nao e `security definer` -- `auth.uid()` e quem ela pergunta, e
       * o RLS continua valendo em cada `select` de dentro.
       */
      home_summary: {
        Args: Record<string, never>;
        Returns: Json;
      };
      abrir_campanha: {
        Args: {
          p_cliente: string;
          p_nome: string;
          p_descricao: string | null;
          p_data_inicio: string;
          p_data_fim: string;
          p_status: CampaignStatus;
          p_link_entrega: string | null;
          p_briefing_rico: Json | null;
          p_briefing_texto: string | null;
          p_template: string | null;
          /**
           * A arvore como a pessoa a deixou. Cada no pode trazer `"tipo"`
           * desde a 0122 -- ele vai para `deliverables.tipo` DEPOIS do
           * espelho de `subtasks` (0080), e o filho herda o do grupo quando
           * nao traz o dele.
           *
           * A assinatura nao mudou de proposito: `create or replace` nao
           * troca a lista de argumentos, ele cria uma segunda funcao ao lado
           * e a chamada antiga vira ambigua (a licao da 0061).
           */
          p_estrutura: Json;
        };
        Returns: string;
      };

      /**
       * O PLANO DA CAMPANHA POR TIPO, e onde cada tipo esta (0122).
       *
       * So `planejada` e gravada (`campaign_composicao`); as outras cinco sao
       * contadas das FOLHAS, pela regra de toda soma deste modulo.
       *
       * `produzidas` e ter VERSAO gravada e nao um status: a peca pode estar
       * "em producao" com a arte ja subida esperando o aval interno.
       * `entregues` e o carimbo `enviado_em`, que e o que faz a peca existir
       * para o cliente (0033).
       */
      composicao_da_campanha: {
        Args: { p_campanha: string };
        Returns: {
          tipo: DeliverableTipo;
          planejada: number;
          criadas: number;
          produzidas: number;
          entregues: number;
          aprovadas: number;
          em_ajustes: number;
        }[];
      };
      abrir_mes_de_social: {
        Args: {
          p_client_id: string;
          p_mes: string;
          p_quantidades: { redes: PlataformaSocial[]; quantidade: number }[];
          p_responsavel_id?: string | null;
          p_responsaveis?: Record<string, string>;
          /**
           * O PERÍODO de cada etapa (0084): `{"Pauta": {"inicio": "AAAA-MM-DD",
           * "fim": "AAAA-MM-DD"}}`. As duas pontas valem para o mês INTEIRO —
           * a Pauta dos doze posts começa num dia e fecha noutro.
           *
           * A chave é o NOME da etapa — Pauta e Programar são as duas de
           * Social Media, e uma chave por função daria às duas o mesmo
           * período. As duas formas antigas são recusadas com frase própria: o
           * número da 0059 e a data solta da 0083.
           */
          p_prazos?: Record<string, { inicio?: string; fim?: string }>;
          /**
           * A pasta de entrega da DEMANDA do mês (0061). Obrigatória quando
           * ela nasce; ignorada quando o mês já tem demanda — abrir o mesmo
           * mês duas vezes acrescenta etapas à que existe.
           */
          p_link_entrega?: string | null;
          /**
           * O FLUXO que este mês percorre (0087). Nulo cai no padrão da conta,
           * e depois no da casa.
           *
           * **Ele é ignorado quando o mês JÁ existe**, e é para isso que
           * `tasks.social_flow_id` serve: abrir o mesmo mês em duas vezes
           * acrescenta posts à demanda que está lá (0061), e sem aquela
           * leitura a segunda chamada daria ao mês duas correntes diferentes
           * dentro.
           */
          p_flow_id?: string | null;
          /** 0200: o social do mês é um por vertente. */
          p_vertente_id?: string | null;
        };
        Returns: number;
      };
      /**
       * Grava um fluxo de social com a corrente dele, numa transação só
       * (0087).
       *
       * **Não é `security definer`**, de propósito: `social_flows_write` é
       * `is_gestor()`, e é a policy que decide quem pode — não a função. Um
       * definer aqui entregaria a edição do fluxo ao colaborador, que é quem a
       * corrente manda trabalhar.
       *
       * `p_flow_id` com um fluxo que não existe CRIA com aquele id, e não
       * recusa: é o que deixa o seed e a bateria fixarem o id de um fluxo.
       */
      salvar_fluxo_de_social: {
        Args: {
          p_nome: string;
          /**
           * A corrente na ORDEM. `ordem` sai da posição na lista, com folga de
           * dez (0045) — a tela não a manda.
           */
          p_etapas: {
            nome: string;
            funcao: TeamFuncao;
            papel?: SocialFlowPapel;
            campo?: string | null;
            aprovacao_cliente?: boolean;
          }[];
          p_flow_id?: string | null;
          p_descricao?: string | null;
          p_ativo?: boolean;
        };
        Returns: string;
      };
      /**
       * Os elos de um fluxo, em ordem (0087). Substitui
       * `etapas_padrao_do_social()` da 0045, que respondia pela única corrente
       * que existia.
       *
       * `security definer` pela razão de `porta_do_cliente_no_post`: ela é
       * chamada de dentro de `posts_corrente_do_cliente`, que roda com o
       * `auth.uid()` DO CLIENTE — e o cliente não tem policy em
       * `social_flow_steps`.
       */
      etapas_do_fluxo: {
        Args: { p_flow_id: string };
        Returns: {
          ordem: number;
          nome: string;
          funcao: TeamFuncao;
          papel: SocialFlowPapel;
          aprovacao_cliente: boolean;
          campo: string | null;
        }[];
      };
      /** O fluxo que um mês de social vai usar: o escolhido, senão o padrão da
       *  conta, senão o da casa (0087). */
      fluxo_do_mes: {
        Args: { p_client_id: string; p_flow_id?: string | null };
        Returns: string | null;
      };
      /** O fluxo que vale para um post: o do mês dele, senão o da conta, senão
       *  o da casa (0087). */
      fluxo_do_post: {
        Args: { p_post_id: string };
        Returns: string | null;
      };
      /** O fluxo de social usado quando a conta e o mês não escolheram nenhum.
       *  Nulo quando não há fluxo ativo no banco (0087). */
      fluxo_padrao_da_casa: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      /**
       * Esta etapa e o agrupador de um post de social? Se sim: sem dono, sem
       * prazo, relogio parado e status calculado pela corrente (0061).
       */
      subtarefa_de_post: {
        Args: { p_subtask_id: string };
        Returns: boolean;
      };
      /**
       * Gera UMA ocorrencia e devolve o id da task, ou null quando outra
       * execucao chegou primeiro (a idempotencia e o indice unico, nao uma
       * consulta). `security definer`: escreve em `recurrence_runs`, que nao
       * tem policy de escrita nenhuma.
       */
      gerar_ocorrencia: {
        Args: { p_recurrence_id: string; p_periodo: string };
        Returns: string | null;
      };
      /** A rotina diaria. Erro numa regra nao impede as outras. */
      gerar_recorrencias: {
        Args: Record<string, never>;
        Returns: {
          recurrence_id: string;
          regra: string;
          geradas: number;
          erro: string | null;
        }[];
      };
      /** O inicio do proximo periodo que a regra ainda vai gerar, ou null. */
      proximo_periodo_da_recorrencia: {
        Args: { p_recurrence_id: string };
        Returns: string | null;
      };
      /**
       * Registra um periodo que ja aconteceu, em nome de outra pessoa
       * (migration 0037). Nasce `aprovada`, pinta a presenca na mesma
       * transacao, e recusa quem nao e `is_gestor()` na primeira linha.
       *
       * `p_origem` nao entra aqui: a tela lanca, e importar arquivo e outro
       * caminho. O default da funcao e `lancamento_retroativo`.
       */
      lancar_periodo: {
        Args: {
          p_user_id: string;
          p_tipo: HrTipo;
          p_data_inicio: string;
          p_data_fim: string;
          p_observacao?: string | null;
        };
        Returns: string;
      };
      /**
       * Corrige um lancamento e REPINTA a presenca. Recusa `solicitacao`.
       *
       * NAO TEM `p_tipo`, e nao e esquecimento da migration: trocar o tipo
       * muda a regra de contagem (corrido x util) e o que o periodo desconta,
       * o que e outro registro e nao uma correcao. Trocou o tipo: apaga e
       * lanca de novo.
       */
      corrigir_lancamento: {
        Args: {
          p_request_id: string;
          p_data_inicio: string;
          p_data_fim: string;
          p_observacao?: string | null;
        };
        Returns: void;
      };
      /** Apaga um lancamento e despinta os dias dele. Recusa `solicitacao`. */
      apagar_lancamento: { Args: { p_request_id: string }; Returns: void };
      // Os rascunhos DE QUEM ESTA LOGADO que somem amanha (migration 0028).
      rascunhos_a_expirar: {
        Args: Record<string, never>;
        Returns: { id: string; titulo: string; updated_at: string }[];
      };
      limpar_rascunhos_abandonados: {
        Args: Record<string, never>;
        Returns: number;
      };
      /**
       * true quando as duas rotinas diarias estao agendadas e ativas no
       * pg_cron (0072). E o que faz a faixa de Recorrencias e o bloco de
       * rascunho da Home dizerem a verdade sem ninguem editar texto.
       */
      rotinas_agendadas: { Args: Record<string, never>; Returns: boolean };
      /**
       * A BUSCA DA TOPBAR (0073).
       *
       * Ela **não** é `security definer`: a RLS das nove tabelas é quem decide
       * o que cada perfil acha, e é por isso que a consulta daqui não repete
       * filtro nenhum.
       */
      /**
       * A TRILHA DE AUDITORIA, com recorte e busca (0135).
       *
       * **Não é `security definer`**, e é a linha que mais importa dela:
       * `audit_log_select` fecha em `is_socio()` desde a 0058, e uma função
       * `invoker` deixa a policy valer dentro dela — é a forma de
       * `busca_global()` logo abaixo, e é por ela que esta função não vira a
       * porta dos fundos da trilha do sócio.
       *
       * Ela **não devolve `antes` nem `depois`**: a tela deixou de desenhar o
       * diff, e o que viaja é o campo que a busca encontrou — a razão de
       * aquela linha estar no resultado.
       */
      trilha_de_auditoria: {
        Args: {
          p_tabela?: string | null;
          p_quem?: string | null;
          p_de?: string | null;
          p_ate?: string | null;
          p_busca?: string | null;
          p_limite?: number;
        };
        Returns: {
          id: string;
          tabela: string;
          registro_id: string | null;
          operacao: string;
          quando: string;
          quem: string | null;
          quem_nome: string | null;
          campo_encontrado: string | null;
          valor_encontrado: string | null;
        }[];
      };
      busca_global: {
        Args: { p_termo: string; p_limite?: number };
        Returns: {
          tipo: string;
          id: string;
          titulo: string;
          contexto: string | null;
          caminho: string;
          selo: string | null;
          posicao: number;
          total: number;
        }[];
      };
      /**
       * O LIMITE DE TENTATIVAS (0056).
       *
       * As duas só são chamáveis pela CHAVE DE SERVIÇO: a migration revoga o
       * `execute` de `anon` e de `authenticated`, que o Supabase concede
       * sozinho a toda função nova. Sem isso, qualquer navegador com a chave
       * anon — que é pública, vai no bundle — chamaria `consumir_tentativa`
       * com a chave de OUTRA pessoa até estourar a cota dela: o limite que
       * protege o login viraria o jeito mais fácil de trancar alguém fora.
       *
       * **A tabela `rate_limits` NÃO tem tipo aqui, e é de propósito.**
       * Ninguém a lê pelo cliente tipado — a conta inteira mora nas duas
       * funções, e uma consulta direta seria uma segunda forma de contar.
       * É a mesma decisão de deixar `tempo_medido_segundos` fora de `Insert`
       * e de `Update`: tentar usar o caminho errado vira erro de tipo antes
       * de virar recusa do banco.
       */
      consumir_tentativa: {
        Args: { p_chave: string; p_max: number; p_janela: string };
        Returns: {
          permitido: boolean;
          tentativas: number;
          espere_segundos: number;
        }[];
      };
      perdoar_tentativas: { Args: { p_chave: string }; Returns: undefined };
      /**
       * A carga de cada pessoa ativa em cada dia útil do período (0055).
       *
       * Ela PERCORRE e chama `carga_do_dia()`, que é a fonte única desde a
       * 0035 — não recalcula. Recusa período acima de 62 dias: a tela busca
       * o mês visível com uma semana de folga, e nunca o ano.
       */
      /**
       * A DISPONIBILIDADE DE QUEM VAI RECEBER O TRABALHO (0081).
       *
       * É a porta de quem delega, e `is_staff()` na primeira linha: ela
       * devolve título e cliente das etapas de OUTRA pessoa. A conta mora em
       * `disponibilidade_bruta()`, que não é chamável de fora — e por isso não
       * está declarada aqui.
       *
       * `p_modo` é `'distribuida'` (a estimativa repartida pela janela da
       * etapa) ou `'entregas'` (o que vence naquele dia, que é a outra
       * pergunta). Os dois últimos têm default e a tela manda os dois
       * explicitamente, porque quem lê a chamada precisa ver o que ela pede.
       */
      disponibilidade: {
        Args: {
          p_user_id: string;
          p_inicio: string;
          p_fim: string;
          p_modo?: string;
          p_incluir_concluidas?: boolean;
          p_daqui_pra_frente?: boolean;
        };
        Returns: {
          data: string;
          dia_util: boolean;
          capacidade_minutos: number;
          indisponivel_motivo: string | null;
          carga_minutos: number;
          etapas_count: number;
          etapas_sem_estimativa: number;
          entregas_count: number;
          entregas_minutos: number;
          ocupacao_pct: number | null;
          evento: string | null;
          itens: Json;
        }[];
      };
      /**
       * O MÊS DE SOCIAL E A DEMANDA DELE SÃO UMA COISA SÓ (0086).
       *
       * Decisão do usuário. `apagar_mes_de_social` apaga os posts e a
       * demanda numa transação só; `limpar_posts_do_mes` apaga só os posts e
       * deixa a estrutura, para quem errou a grade; `o_que_vai_com_o_mes`
       * conta antes, para o diálogo dizer o que sai em vez de perguntar "tem
       * certeza?".
       *
       * As três recusam quando algum post já foi ao cliente — e quem vale é o
       * trigger `tasks_apaga_o_social`, não elas: com a trava só aqui, apagar
       * a demanda no board seria a porta dos fundos.
       *
       * `posts_do_mes` não está declarada: ela é a ponte que as três usam por
       * dentro, e nenhuma tela a chama.
       */
      apagar_mes_de_social: {
        Args: { p_task_id: string };
        Returns: number;
      };
      limpar_posts_do_mes: {
        Args: { p_task_id: string };
        Returns: number;
      };
      /** 0192: todas as contas da pessoa, ignorando a escolhida no portal. */
      minhas_contas: {
        Args: Record<PropertyKey, never>;
        Returns: { id: string; nome_empresa: string }[];
      };
      /** 0192: a conta escolhida, lida do cabeçalho `x-fullhub-conta`. */
      conta_escolhida: {
        Args: Record<PropertyKey, never>;
        Returns: string | null;
      };
      /** 0191: o mês que já foi ao ar, registrado por fora do portal. É do Atendimento e da gestão. */
      /** 0198: arrastar o post para outro dia no calendário (equipe ou cliente da conta). */
      remarcar_post: {
        Args: { p_post_id: string; p_data: string };
        Returns: string;
      };
      /** 0204: quais demandas à vista são meses de social, e de que mês. */
      meses_de_social_das_demandas: {
        Args: { p_ids: string[] };
        Returns: { task_id: string; mes: string }[];
      };
      /** 0202: quantas coisas esperam aprovação em cada conta da pessoa. */
      pendencias_das_minhas_contas: {
        Args: Record<PropertyKey, never>;
        Returns: { client_id: string; pendentes: number }[];
      };
      /** 0200: os meses (um por vertente) de uma competência, no portal. */
      social_tasks_do_portal: {
        Args: { p_mes: string; p_client_id?: string | null };
        Returns: {
          task_id: string;
          vertente_id: string | null;
          vertente_nome: string | null;
        }[];
      };
      registrar_mes_por_fora: {
        Args: { p_task_id: string };
        Returns: number;
      };
      /** 0191: a chave que cala a trava de envio só dentro de `registrar_mes_por_fora`. */
      entrega_por_fora_em_curso: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      /**
       * As ETAPAS e as MARCAÇÕES são duas colunas desde a 0088, e juntá-las
       * daria "noventa etapas" num mês de cinco: a etapa é a fase do mês
       * (cinco) e a marcação é a caixinha de uma peça em uma fase (uma por
       * post × fase). A 0088 fez `drop function` antes do `create` porque
       * `create or replace` não troca o tipo de retorno de uma função
       * `returns table`, e acrescentar coluna troca.
       */
      o_que_vai_com_o_mes: {
        Args: { p_task_id: string };
        Returns: {
          posts: number;
          enviados: number;
          aprovados: number;
          versoes: number;
          etapas: number;
          marcacoes: number;
          comentarios: number;
        }[];
      };
      carga_da_equipe: {
        Args: { p_inicio: string; p_fim: string };
        Returns: {
          user_id: string;
          dia: string;
          minutos_comprometidos: number;
          etapas: number;
          etapas_sem_estimativa: number;
          ausente: boolean;
        }[];
      };
      /**
       * ACHAR A ETAPA PELO TÍTULO, para descobrir de quem ela é (0147).
       *
       * Ela **não** é `security definer`, e essa é a linha que importa:
       * `subtasks_select` é `is_staff()` desde a 0007 e `profiles_select` é
       * `is_staff() and role <> 'cliente'` desde a 0132 — a RLS já permite, e
       * a policy valer dentro dela é o que impede a busca de ser a porta dos
       * fundos de `subtasks`. Ela existe por uma razão mecânica: `sem_acento()`
       * (0073) não cabe do lado esquerdo de um filtro do PostgREST.
       *
       * **Uma linha por (etapa, pessoa)**, e a etapa sem dono vem com
       * `pessoa_id` nulo — "ninguém" é a resposta mais cara de *quem fez*,
       * porque etapa sem responsável não está no "Minhas Tasks" de ninguém.
       * `total` conta ETAPAS e é calculado antes do corte.
       */
      pauta_por_titulo: {
        Args: { p_termo: string; p_limite?: number };
        Returns: {
          subtask_id: string;
          task_id: string;
          etapa: string;
          demanda: string;
          cliente: string | null;
          status: Database["public"]["Enums"]["subtask_status"];
          prazo: string | null;
          pessoa_id: string | null;
          pessoa: string | null;
          avatar_url: string | null;
          total: number;
        }[];
      };
      /**
       * A CAMADA DE INDICADORES (0035).
       *
       * As quatro são `security definer` e recusam na PRIMEIRA linha quem não
       * pode: todas exigem `is_gestor()`. Uma recusa chega como erro do
       * PostgREST, não como lista vazia: é a diferença entre "você não pode" e
       * "não há nada".
       *
       * **Eram CINCO.** `rentabilidade_do_periodo()` cruzava receita com as
       * horas das subtarefas, e a 0095 a apagou com a receita — sem ela a
       * função devolveria uma coluna de zeros, que é uma afirmação sobre a
       * conta onde o que se quer dizer é que ninguém mede mais isso.
       *
       * Todas contam SÓ FOLHA e ignoram rascunho, e o filtro é
       * `publicada_em is not null` — `rascunho` não é valor de enum.
       */
      tempo_por_status: {
        Args: { p_de: string; p_ate: string };
        Returns: { status: string; minutos: number; ocorrencias: number }[];
      };
      tempo_de_aprovacao: {
        Args: { p_de: string; p_ate: string };
        Returns: {
          escopo: string;
          client_id: string | null;
          horas_media: number;
          rodadas: number;
          pendentes: number;
        }[];
      };
      producao_do_periodo: {
        Args: { p_de: string; p_ate: string; p_client_id?: string | null };
        Returns: {
          criadas: number;
          concluidas: number;
          atrasadas: number;
          no_prazo: number;
          fora_do_prazo: number;
          sem_prazo: number;
          minutos_reais: number;
        }[];
      };
      desvio_de_estimativa: {
        Args: { p_de: string; p_ate: string };
        Returns: {
          responsavel_id: string;
          etapas: number;
          minutos_estimados: number;
          minutos_reais: number;
          desvio_percentual: number;
        }[];
      };
      qualidade_da_entrega: {
        Args: { p_de: string; p_ate: string };
        Returns: {
          client_id: string | null;
          conteudos: number;
          aprovados_de_prima: number;
          rodadas_media: number;
          rejeitados: number;
        }[];
      };
      /**
       * A carga de UMA pessoa num dia. A fonte única da conta desde a 0035.
       *
       * `p_incluir_concluidas` nasceu na 0075 e tem default `false`, então
       * nenhum chamador antigo mudou. Ele existe para quem pergunta sobre um
       * período que **já passou**: sem ele, um mês fechado responde zero, e o
       * feedback dizia a quem entregou o mês inteiro que a entrega baixa dela
       * foi distribuição de trabalho.
       */
      carga_do_dia: {
        Args: {
          p_user_id: string;
          p_data: string;
          p_incluir_concluidas?: boolean;
        };
        Returns: {
          minutos_comprometidos: number;
          etapas: number;
          etapas_sem_estimativa: number;
        }[];
      };
      /**
       * Os números crus do período de UMA pessoa, para o feedback de
       * desenvolvimento (0075). A IA os recebe prontos — ela não calcula
       * nada. Só `is_gestor()` chama; a pessoa lê a cópia gravada em
       * `feedback_reports.metricas_json` do relatório **enviado**.
       */
      feedback_metricas: {
        Args: { p_user_id: string; p_de: string; p_ate: string };
        Returns: Json;
      };
      /**
       * O que impede a leitura errada dos números (0075): ausência, carga
       * contra capacidade, tempo parado esperando aprovação, cliente que pede
       * mais rodadas que a média das contas — e `ressalvas`, as frases prontas
       * que o prompt usa para RELATIVIZAR, nunca para cobrar.
       */
      feedback_contexto: {
        Args: { p_user_id: string; p_de: string; p_ate: string };
        Returns: Json;
      };
      /**
       * Grava os sinais que são da GESTÃO e não da pessoa (0075). Idempotente
       * pelo índice único: rodar de novo não empilha o mesmo alerta.
       */
      registrar_alertas_de_carga: {
        Args: { p_user_id: string; p_de: string; p_ate: string };
        Returns: number;
      };
      /**
       * Quem entra na geração do período, com quantas etapas cada pessoa
       * concluiu e se já tem relatório (0075). Mesma função para o diálogo e
       * para a geração — duas contas dariam um diálogo prometendo mais do que
       * a geração alcança.
       */
      quem_recebe_feedback: {
        Args: {
          p_de: string;
          p_ate: string;
          p_periodicidade?: FeedbackPeriodicidade;
        };
        Returns: {
          user_id: string;
          nome: string;
          concluidas: number;
          ja_tem: boolean;
          status_atual: FeedbackStatus | null;
        }[];
      };
      /**
       * A pessoa escolhe se quer receber o feedback (0075). Escreve UMA coluna
       * da própria linha: `team_members` é `is_gestor()` no UPDATE desde o
       * Sprint 2, e abrir uma policy ali daria junto a capacidade diária, o
       * saldo de descanso e a função dela — policy não limita coluna.
       */
      escolher_receber_feedback: {
        Args: { p_receber: boolean };
        Returns: boolean;
      };
      /** Guarda que esta pessoa leu a explicação do feedback (0075). Só na primeira vez. */
      marcar_feedback_explicado: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      /** Dias em que um evento com `bloqueia_ferias` atinge esta pessoa (0055). */
      eventos_que_bloqueiam: {
        Args: { p_user_id: string; p_inicio: string; p_fim: string };
        Returns: { dia: string; nome: string }[];
      };
      notificar: {
        Args: {
          /**
           * `string | null` desde a 0062, e a nulabilidade é o ponto: "não há
           * ninguém para avisar" não é erro, é a resposta — a função devolve
           * `null` sem derrubar a escrita que a chamou. Com o tipo em `string`,
           * quem passa uma coluna nulável (`clients.responsavel_atendimento_id`,
           * `feedback_reports.revisado_por`) é obrigado a um `?? ""`, que
           * inventaria um id e faria o `insert` estourar na chave estrangeira —
           * exatamente o bug que a 0062 desfez.
           */
          p_user_id: string | null;
          p_tipo: NotificationTipo;
          p_titulo: string;
          p_corpo?: string | null;
          p_link?: string | null;
        };
        Returns: string | null;
      };
      /**
       * PESSOA × TOUR, para a gestão (0101).
       *
       * Ela **não** é `security definer`, e a recusa chega como ERRO em vez de
       * lista vazia: a diferença entre "você não pode" e "ninguém começou
       * nenhum tour". `is_gestor()` está na primeira linha dela.
       *
       * E ela devolve linha com `tour_id` nulo para quem nunca começou — é
       * justamente essa pessoa que a tela procura, e um `select` em
       * `tour_progresso` seria cego para ela. O `left join` é o que produz
       * isso, então tudo o que vem da tabela é nulável aqui.
       */
      tour_acompanhamento: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          pessoa: string;
          role: UserRole;
          funcao: TeamFuncao | null;
          tour_id: string | null;
          versao: number | null;
          status: TourStatus | null;
          passo_atual: number | null;
          passos_pulados: string[] | null;
          passos_sem_ancora: string[] | null;
          iniciado_em: string | null;
          finalizado_em: string | null;
        }[];
      };
    };
    Views: {
      /** Progresso SEM a coluna `anotacoes`. É por aqui que a aba
       *  Acompanhamento lê — policy não limita coluna, e a anotação é
       *  privada. Veja a migration 0017. */
      /**
       * O Calendário Full, e ele é só de eventos desde a 0105.
       *
       * `security_invoker`: a RLS de `events` continua valendo por baixo. É SÓ
       * LEITURA — não existe Insert nem Update, e é a forma de dizer em tipo o
       * que o banco diz em estrutura: escrever no calendário é escrever na
       * tabela de origem.
       *
       * **`user_id` E `prioridade` FICAM SEM NINGUÉM QUE AS ESCREVA.**
       * `create or replace view` não deixa TIRAR coluna — só acrescentar no
       * fim —, e um `drop`/`create` derrubaria junto os grants de um objeto
       * que o PostgREST publica. A `prioridade` está nessa situação desde a
       * 0077 (quem a escrevia era a etapa de demanda) e a `user_id` entrou na
       * 0105 (a ausência, o post, a fase do mês e a peça de campanha). É
       * `cancelada` no enum de `task_status` visto de outro ângulo: a coluna
       * fica, e nenhum caminho a produz.
       *
       * **E é por isso que elas não estão em `ItemDoCalendario`**: o tipo de
       * domínio não é o Row, e um campo que nenhuma tela lê é o que alguém
       * reaproveita três sprints depois achando que ele quer dizer alguma
       * coisa.
       */
      calendar_events: {
        Row: {
          id: string;
          tipo: TipoNoCalendario;
          titulo: string;
          data_inicio: string;
          data_fim: string;
          client_id: string | null;
          user_id: string | null;
          prioridade: string | null;
          status: string | null;
          link: string;
        };
        Relationships: [];
      };
    };
    Enums: {
      user_role: UserRole;
      team_funcao: TeamFuncao;
      task_prioridade: TaskPrioridade;
      task_status: TaskStatus;
      subtask_status: SubtaskStatus;
      tipo_aprovacao: TipoAprovacao;
      escopo_rodada: EscopoRodada;
      academy_tipo: AcademyTipo;
      academy_aula_tipo: AcademyAulaTipo;
      material_tipo: MaterialTipo;
      rec_categoria: RecCategoria;
      status_rodada: StatusRodada;
      plataforma_social: PlataformaSocial;
      metrica_social: MetricaSocial;
      campaign_status: CampaignStatus;
      deliverable_tipo: DeliverableTipo;
      notification_tipo: NotificationTipo;
      evento_tipo: EventoTipo;
      hr_tipo: HrTipo;
      hr_status: HrStatus;
      hr_origem: HrOrigem;
      recorrencia_modo: RecorrenciaModo;
      recorrencia_frequencia: RecorrenciaFrequencia;
      presenca_status: PresencaStatus;
      skill_nivel: SkillNivel;
      fin_status: FinStatus;
      pf_tipo: PfTipo;
      tour_status: TourStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type TourProgresso =
  Database["public"]["Tables"]["tour_progresso"]["Row"];
export type AcademyItem = Database["public"]["Tables"]["academy_items"]["Row"];
export type AcademyVersao =
  Database["public"]["Tables"]["academy_playbook_versoes"]["Row"];
export type AcademyArquivo =
  Database["public"]["Tables"]["academy_arquivos"]["Row"];
export type AcademyCapitulo =
  Database["public"]["Tables"]["academy_ebook_capitulos"]["Row"];
export type AcademyChecklist =
  Database["public"]["Tables"]["academy_ebook_checklists"]["Row"];
export type AcademyModulo =
  Database["public"]["Tables"]["academy_modulos"]["Row"];
export type AcademyAula = Database["public"]["Tables"]["academy_aulas"]["Row"];
export type AcademyProgresso =
  Database["public"]["Tables"]["academy_progresso"]["Row"];
export type AcademyAnotacao =
  Database["public"]["Tables"]["academy_anotacoes"]["Row"];
export type AcademyObrigatorio =
  Database["public"]["Tables"]["academy_obrigatorios"]["Row"];
export type AcademyTrilha =
  Database["public"]["Tables"]["academy_trilhas"]["Row"];
export type Recomendacao =
  Database["public"]["Tables"]["recommendations"]["Row"];
export type RecomendacaoComentario =
  Database["public"]["Tables"]["recommendation_comments"]["Row"];
export type Client = Database["public"]["Tables"]["clients"]["Row"];
export type ClientFlowDefaults =
  Database["public"]["Tables"]["client_flow_defaults"]["Row"];
export type ClientFunctionDefault =
  Database["public"]["Tables"]["client_function_defaults"]["Row"];
export type TeamInvoice = Database["public"]["Tables"]["team_invoices"]["Row"];
export type InvoiceRequest =
  Database["public"]["Tables"]["invoice_requests"]["Row"];
export type InvoiceRequestDismissal =
  Database["public"]["Tables"]["invoice_request_dismissals"]["Row"];
export type RequestType = Database["public"]["Tables"]["request_types"]["Row"];
export type ClientRequest =
  Database["public"]["Tables"]["client_requests"]["Row"];
export type RequestAttachment =
  Database["public"]["Tables"]["request_attachments"]["Row"];
export type RequestMessage =
  Database["public"]["Tables"]["request_messages"]["Row"];
export type TeamMember = Database["public"]["Tables"]["team_members"]["Row"];
export type ClientUser = Database["public"]["Tables"]["client_users"]["Row"];
export type Task = Database["public"]["Tables"]["tasks"]["Row"];
export type TaskRecurrence =
  Database["public"]["Tables"]["task_recurrences"]["Row"];
export type RecurrenceRun =
  Database["public"]["Tables"]["recurrence_runs"]["Row"];
export type Subtask = Database["public"]["Tables"]["subtasks"]["Row"];
export type TaskReferencia =
  Database["public"]["Tables"]["task_referencias"]["Row"];
export type TaskComentario =
  Database["public"]["Tables"]["task_comentarios"]["Row"];
export type SubtaskDependency =
  Database["public"]["Tables"]["subtask_dependencies"]["Row"];
export type ApprovalRound =
  Database["public"]["Tables"]["approval_rounds"]["Row"];
export type SubtaskEntrega =
  Database["public"]["Tables"]["subtask_entregas"]["Row"];
export type TaskHistory = Database["public"]["Tables"]["task_history"]["Row"];
export type TaskType = Database["public"]["Tables"]["task_types"]["Row"];
export type WorkflowTemplate =
  Database["public"]["Tables"]["workflow_templates"]["Row"];
export type WorkflowStep =
  Database["public"]["Tables"]["workflow_steps"]["Row"];
export type Notification = Database["public"]["Tables"]["notifications"]["Row"];
export type HrRequest = Database["public"]["Tables"]["hr_requests"]["Row"];
export type TeamPresence = Database["public"]["Tables"]["team_presence"]["Row"];
export type Holiday = Database["public"]["Tables"]["holidays"]["Row"];
export type Skill = Database["public"]["Tables"]["skills"]["Row"];
export type FinanceCategory =
  Database["public"]["Tables"]["finance_categories"]["Row"];
export type FinanceEntry =
  Database["public"]["Tables"]["finance_entries"]["Row"];
export type Post = Database["public"]["Tables"]["posts"]["Row"];
export type PostVersion = Database["public"]["Tables"]["post_versions"]["Row"];
export type PostEtapaProgresso =
  Database["public"]["Tables"]["post_etapa_progresso"]["Row"];
export type PostReferencia =
  Database["public"]["Tables"]["post_referencias"]["Row"];
export type Comentario = Database["public"]["Tables"]["comments"]["Row"];
