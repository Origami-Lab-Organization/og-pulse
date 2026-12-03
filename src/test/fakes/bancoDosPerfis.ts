/**
 * PostgREST falso para os testes de Perfis de acesso (US-0075).
 *
 * Fica na fronteira: substitui só o cliente do Supabase. Serviços, hooks e telas rodam de
 * verdade por cima dele. Responde às consultas que a página faz, guarda cada `upsert` e deixa o
 * teste mandar o "banco" recusar a troca de uma pessoa com a mensagem que o Postgres daria.
 */

export const TENANT = 'tenant-origami';
export const EU = 'auth-rafael';
export const SUPER_ADMIN = 'auth-marina';

export const MENSAGEM_RLS = 'new row violates row-level security policy for table "user_tenant_roles"';
export const MENSAGEM_SUPER_ADMIN = 'O perfil do super-admin não muda. Transfira o papel de super-admin antes.';
export const MENSAGEM_ULTIMO_ADMIN =
  'A operacao deixaria este tenant sem ninguem capaz de gerir perfis (pessoa:editar-papel). Conceda a capacidade a outro papel ou pessoa antes de remover esta.';

type Linha = Record<string, unknown>;

interface Estado {
  capabilities: Linha[];
  tenant_roles: Linha[];
  role_capabilities: Linha[];
  employees: Linha[];
  user_tenant_roles: Linha[];
  user_capability_overrides: Linha[];
  tenants: Linha[];
}

function papel(id: string, name: string): Linha {
  return { id, tenant_id: TENANT, name, is_default: false, created_at: '', updated_at: '' };
}

function pessoa(auth_id: string | null, nome: string, cargo: string, extra: Linha = {}): Linha {
  return { id: `emp-${nome}`, tenant_id: TENANT, auth_id, nome, cargo, status: 'ativo', must_change_password: false, ...extra };
}

function vinculo(user_id: string, role_id: string): Linha {
  return { user_id, tenant_id: TENANT, role_id };
}

function semente(): Estado {
  return {
    capabilities: [
      { key: 'pessoa:editar-papel', domain: 'pessoas', label: 'Gerir perfis', description: null, is_sensitive: false },
      { key: 'financeiro:ver-margem', domain: 'financeiro', label: 'Ver margem', description: null, is_sensitive: true },
    ],
    tenant_roles: [papel('admin', 'Admin'), papel('gp', 'Gerente'), papel('dp', 'DP'), papel('colab', 'Colaborador')],
    role_capabilities: [{ role_id: 'admin', capability: 'pessoa:editar-papel', enabled: true, tenant_roles: { tenant_id: TENANT } }],
    employees: [
      pessoa(SUPER_ADMIN, 'Marina Alves', 'Diretora'),
      pessoa(EU, 'Rafael Costa', 'Gerente financeiro'),
      pessoa('auth-carla', 'Carla Souza', 'Gerente de projetos'),
      pessoa('auth-lucas', 'Lucas Martins', 'Gerente de projetos'),
      pessoa('auth-bruno', 'Bruno Lima', 'Consultor'),
      pessoa('auth-paula', 'Paula Ribeiro', 'Analista de DP'),
      pessoa('auth-elisa', 'Elisa Prado', 'Consultora', { must_change_password: true }),
      pessoa('auth-tiago', 'Tiago Moreira', 'Consultor', { status: 'em_desligamento' }),
      pessoa('auth-sofia', 'Sofia Mendes', 'Consultora', { status: 'desligado' }),
      pessoa(null, 'Sem Conta', 'Estagiário'),
    ],
    user_tenant_roles: [
      vinculo(SUPER_ADMIN, 'admin'),
      vinculo(EU, 'admin'),
      vinculo('auth-carla', 'admin'),
      vinculo('auth-lucas', 'gp'),
      vinculo('auth-bruno', 'colab'),
      vinculo('auth-paula', 'dp'),
      vinculo('auth-elisa', 'colab'),
      vinculo('auth-tiago', 'colab'),
      vinculo('auth-sofia', 'colab'),
    ],
    user_capability_overrides: [
      { user_id: 'auth-bruno', tenant_id: TENANT, capability: 'financeiro:ver-margem', enabled: true, reason: 'Projeto X', valid_until: '2099-12-06', updated_at: '', updated_by: EU },
      { user_id: 'auth-paula', tenant_id: TENANT, capability: 'financeiro:ver-margem', enabled: true, reason: 'Vencida', valid_until: '2020-01-31', updated_at: '', updated_by: EU },
    ],
    tenants: [{ id: TENANT, super_admin_user_id: SUPER_ADMIN, plan: 'active', trial_ends_at: null }],
  };
}

export const banco = {
  estado: semente(),
  upserts: [] as { tabela: string; linha: Linha; opcoes: unknown }[],
  /** Tabelas consultadas, na ordem, para provar o que a página busca e quando. */
  consultadas: [] as string[],
  /** `user_id` → mensagem com que o banco recusa a troca daquela pessoa. */
  recusar: new Map<string, string>(),
  /** Tabelas cuja leitura o banco recusa (falha de rede ou de consulta). */
  falharLeitura: new Set<string>(),
};

export function reiniciarBanco() {
  banco.estado = semente();
  banco.upserts.length = 0;
  banco.consultadas.length = 0;
  banco.recusar.clear();
  banco.falharLeitura.clear();
}

type Filtro = (linha: Linha) => boolean;

/** `tenant_roles(…)` embutido: a contagem de pessoas vem de `user_tenant_roles(user_id)`. */
function comEmbutidos(tabela: string, colunas: string, linha: Linha): Linha {
  if (tabela === 'tenant_roles' && colunas.includes('user_tenant_roles(')) { // harness-ok: nome de tabela do PostgREST falso
    return { ...linha, user_tenant_roles: banco.estado.user_tenant_roles.filter((v) => v.role_id === linha.id).map((v) => ({ user_id: v.user_id })) };
  }
  if (tabela === 'user_tenant_roles' && colunas.includes('tenant_roles!inner')) { // harness-ok: nome de tabela do PostgREST falso
    const role = banco.estado.tenant_roles.find((r) => r.id === linha.role_id);
    return { ...linha, tenant_roles: { id: role?.id, name: role?.name } };
  }
  return linha;
}

class Consulta implements PromiseLike<{ data: unknown; error: { message: string } | null }> {
  private colunas = '*';
  private filtros: Filtro[] = [];
  private unico = false;
  private gravar: { linha: Linha; opcoes: unknown } | null = null;

  constructor(private readonly tabela: keyof Estado) {}

  select(colunas = '*') {
    this.colunas = colunas;
    return this;
  }
  eq(coluna: string, valor: unknown) {
    // Filtro pela tabela embutida (`tenant_roles.tenant_id`): o falso só tem um tenant.
    if (!coluna.includes('.')) this.filtros.push((l) => l[coluna] === valor);
    return this;
  }
  neq(coluna: string, valor: unknown) {
    this.filtros.push((l) => l[coluna] !== valor);
    return this;
  }
  not(coluna: string, _op: string, _valor: unknown) {
    this.filtros.push((l) => l[coluna] !== null && l[coluna] !== undefined);
    return this;
  }
  order() {
    return this;
  }
  maybeSingle() {
    this.unico = true;
    return this;
  }
  single() {
    this.unico = true;
    return this;
  }
  upsert(linha: Linha, opcoes: unknown) {
    this.gravar = { linha, opcoes };
    return this;
  }

  private executarGravacao() {
    const { linha, opcoes } = this.gravar!;
    banco.upserts.push({ tabela: this.tabela, linha, opcoes });
    const recusa = banco.recusar.get(linha.user_id as string);
    if (recusa) return { data: null, error: { message: recusa } };
    const lista = banco.estado[this.tabela];
    const i = lista.findIndex((l) => l.user_id === linha.user_id && l.tenant_id === linha.tenant_id);
    if (i >= 0) lista[i] = { ...lista[i], ...linha };
    else lista.push(linha);
    return { data: null, error: null };
  }

  private executar() {
    if (this.gravar) return this.executarGravacao();
    if (banco.falharLeitura.has(this.tabela)) return { data: null, error: { message: 'Falha de rede' } };
    const linhas = banco.estado[this.tabela]
      .filter((l) => this.filtros.every((f) => f(l)))
      .map((l) => comEmbutidos(this.tabela, this.colunas, l));
    return { data: this.unico ? (linhas[0] ?? null) : linhas, error: null };
  }

  then<A = { data: unknown; error: { message: string } | null }, B = never>(
    ok?: ((v: { data: unknown; error: { message: string } | null }) => A | PromiseLike<A>) | null,
    falha?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve(this.executar()).then(ok, falha);
  }
}

export const supabaseFalso = {
  from: (tabela: keyof Estado) => {
    banco.consultadas.push(tabela);
    return new Consulta(tabela);
  },
  rpc: async () => ({ data: null, error: null }),
};
