/** Contratos do Supabase falso do e2e (US-0075). */

/** Uma escrita que a página mandou ao PostgREST falso, para o teste conferir. */
export interface Gravacao {
  metodo: string;
  tabela: string;
  url: string;
  cabecalhos: Record<string, string>;
  corpo: unknown;
}

/** Os serviços do Supabase pelo primeiro segmento do caminho (`/auth/v1`, `/rest/v1`). */
export enum ServicoDoSupabase {
  AUTH = 'auth',
  REST = 'rest',
  FUNCTIONS = 'functions',
}

/** Tabelas e caminhos do PostgREST que o falso trata de um jeito próprio. */
export enum RecursoDoPostgrest {
  RPC = 'rpc',
  TENANT_ROLES = 'tenant_roles',
  USER_TENANT_ROLES = 'user_tenant_roles',
  ACTIVITY_TYPES = 'activity_types',
  PROJECT_MEMBERS = 'project_members',
  PROSPECTS = 'prospects',
}

export enum MetodoHttp {
  GET = 'GET',
  HEAD = 'HEAD',
  POST = 'POST',
  PATCH = 'PATCH',
  DELETE = 'DELETE',
}

/** Resposta de uma RPC do falso: um valor fixo, ou calculado a partir dos argumentos. */
export type RespostaDeRpc = unknown | ((args: Record<string, unknown>) => unknown);

export interface OpcoesDoSupabaseFalso {
  /** `user_id` cuja troca de perfil o banco falso recusa com o erro da RLS. */
  recusar?: string[];
  /** Quem está logado (`auth_id`); sem isto, o admin de sempre (US-0086). */
  usuario?: string;
  /** As capacidades de quem está logado (`my_capabilities`); sem isto, as do admin. */
  capacidades?: string[];
  /** RPCs a mais (ou no lugar das padrão). */
  rpcs?: Record<string, RespostaDeRpc>;
  /** US-0043: um projeto da linha Projetos em Encerramento, com as funções do encerramento. */
  encerramento?: CenarioDoEncerramento;
  /** US-0092: a Oportunidade qualificada com o orçamento em Rascunho, e as funções do caminho. */
  proposta?: boolean;
  /** US-0091: uma Oportunidade em Reunião feita e o catálogo de serviços. */
  prospeccao?: CenarioDaProspeccao;
  /** US-0098: o catálogo com as três linhas e as regras de renovação já gravadas. */
  renovacao?: CenarioDaRenovacao;
  /** US-0101: respostas das Edge Functions, pelo nome (ex.: a ficha da Base em `empresas-receita`). */
  bordas?: Record<string, unknown>;
}

/** O catálogo e as regras do e2e do prazo da renovação (US-0098). */
export interface CenarioDaRenovacao {
  /** Linhas de `regras_de_renovacao` já gravadas (linha OU serviço, ligada, dias). */
  regras?: Record<string, unknown>[];
}

/** A Oportunidade do e2e do serviço (US-0091): com ou sem fit, e o que muda nela. */
export interface CenarioDaProspeccao {
  comFit?: boolean;
  oportunidade?: Record<string, unknown>;
  /** Orçamentos da Oportunidade (`budgets`), já no estado do cenário. */
  orcamentos?: Record<string, unknown>[];
  /** Serviços que o banco recusa por estarem desativados (outra aba desativou depois da tela abrir). */
  desativados?: string[];
}

/** O projeto do e2e do encerramento: o que muda em relação ao padrão (fase, datas, status). */
export interface CenarioDoEncerramento {
  projeto?: Record<string, unknown>;
}

/** Linhas da conta fictícia por tabela, para as funções falsas mudarem. */
export type TabelasFalsas = Record<string, Record<string, unknown>[] | undefined>;

/** Uma função do banco no Supabase falso: recebe as tabelas e o corpo da chamada. */
export type FuncaoFalsa = (tabelas: TabelasFalsas, corpo: Record<string, unknown>) => unknown;

/** A decisão de renovação, como o banco grava (`project_renovacoes.decisao`, US-0043). */
export enum DecisaoFalsa {
  RENOVACAO = 'renovacao',
  ENCERRA = 'encerra',
}

/** US-0092: as etapas da Oportunidade no caminho Qualificada → Proposta → Ganho. */
export enum EtapaFalsa {
  QUALIFICADA = 'qualificado',
  PROPOSTA = 'proposta',
  GANHO = 'ganho',
}

/** US-0092: o estado do orçamento, como o banco grava (`budgets.status`). */
export enum EstadoDoOrcamentoFalso {
  RASCUNHO = 'draft',
  ENVIADO = 'sent',
  ACEITO = 'approved',
}
