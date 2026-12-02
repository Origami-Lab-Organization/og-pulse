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
}

/** Tabelas e caminhos do PostgREST que o falso trata de um jeito próprio. */
export enum RecursoDoPostgrest {
  RPC = 'rpc',
  TENANT_ROLES = 'tenant_roles',
  USER_TENANT_ROLES = 'user_tenant_roles',
}

export enum MetodoHttp {
  GET = 'GET',
  HEAD = 'HEAD',
}

export interface OpcoesDoSupabaseFalso {
  /** `user_id` cuja troca de perfil o banco falso recusa com o erro da RLS. */
  recusar?: string[];
}
