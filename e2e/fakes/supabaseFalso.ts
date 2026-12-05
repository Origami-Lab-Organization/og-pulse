import type { Page, Request, Route } from '@playwright/test';
import { MetodoHttp, RecursoDoPostgrest, ServicoDoSupabase, type FuncaoFalsa, type Gravacao, type OpcoesDoSupabaseFalso, type RespostaDeRpc, type TabelasFalsas as Tabelas } from './tipos';
import { FUNCOES_DO_ENCERRAMENTO, tabelasDoEncerramento } from './encerramentoFalso';
import { FUNCOES_DO_CANCELAMENTO } from './cancelamentoFalso';
import { FUNCOES_DA_PROPOSTA, tabelasDaProposta } from './propostaFalso';
import { CURRENT_PRODUCT_NEWS } from '../../src/content/productNews';
import { atualizarOportunidade, tabelasDaProspeccao } from './prospeccaoFalso';
import { tabelasDaRenovacao } from './renovacaoFalso';

/**
 * Supabase falso para o e2e (US-0075): responde no navegador, via `page.route`, às chamadas de
 * auth, PostgREST e RPC que a área logada faz. Nada sai da máquina.
 *
 * A sessão é fictícia: um token com cara de JWT montado aqui, sem assinatura válida, porque quem
 * confere assinatura é o Supabase — e ele não é chamado. O cliente do Supabase lê a sessão do
 * `localStorage` (fora do Lovable, `brokeredPreviewStorage` devolve o próprio `localStorage`), na
 * chave `sb-<primeiro rótulo do host>-auth-token`.
 */

/** `.test` é reservado (RFC 2606): o domínio não resolve, então nada escapa para a rede. */
export const SUPABASE_FALSO_URL = 'http://pulse-e2e.supabase.test';
const CHAVE_DA_SESSAO = 'sb-pulse-e2e-auth-token';

export const TENANT = 'tenant-e2e';
export const EU = 'auth-rafael';
export const SUPER_ADMIN = 'auth-marina';

type Linha = Record<string, unknown>;

function papel(id: string, name: string): Linha {
  return { id, tenant_id: TENANT, name, is_default: false, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
}

/** Tour, guia do dono e boas-vindas já vistos: o e2e é da tela de Perfis, não do primeiro acesso. */
const JA_VIU_AS_BOAS_VINDAS = {
  onboarding_completed: true,
  tour_seen_at: '2026-01-01T00:00:00Z',
  owner_guide_dismissed_at: '2026-01-01T00:00:00Z',
  timesheet_onboarding_seen: true,
};

function pessoa(auth_id: string, nome: string, cargo: string, extra: Linha = {}): Linha {
  return { id: `emp-${auth_id}`, tenant_id: TENANT, auth_id, nome, cargo, email: `${auth_id}@e2e.test`, status: 'ativo', must_change_password: false, jornada_diaria: 8, ...JA_VIU_AS_BOAS_VINDAS, ...extra };
}

function centro(id: string, name: string): Linha {
  return { id, tenant_id: TENANT, name, description: null, is_active: true, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
}

function atividade(id: string, name: string, atividade_padrao: string | null, cost_center_id: string): Linha {
  return {
    id, tenant_id: TENANT, name, description: null, color: '#6366f1', cost_center_id, applies_to_all: true, is_active: true,
    atividade_padrao, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
  };
}

/** O ano de hoje, no relógio de quem roda o teste: a tela de Feriados abre nele (US-0078). */
export const ANO_DOS_FERIADOS = new Date().getFullYear();

function feriadoDoAno(id: string, name: string, extra: Linha): Linha {
  return {
    id, tenant_id: TENANT, name, holiday_type: 'floating', fixed_day: null, fixed_month: null, specific_date: null,
    reference_year: ANO_DOS_FERIADOS, is_active: true, feriado_nacional: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    ...extra,
  };
}

/** Três nacionais do ano corrente e um feriado da cidade (fixo, avulso da conta). */
function feriadosDaConta(): Linha[] {
  const ano = ANO_DOS_FERIADOS;
  return [
    feriadoDoAno('fer-confraternizacao', 'Confraternização Universal', { specific_date: `${ano}-01-01`, feriado_nacional: 'confraternizacao' }),
    feriadoDoAno('fer-tiradentes', 'Tiradentes', { specific_date: `${ano}-04-21`, feriado_nacional: 'tiradentes' }),
    feriadoDoAno('fer-natal', 'Natal', { specific_date: `${ano}-12-25`, feriado_nacional: 'natal' }),
    feriadoDoAno('fer-cidade', 'Aniversário da cidade', { holiday_type: 'fixed', fixed_day: 13, fixed_month: 6, reference_year: null }),
  ];
}

export const PROJETO_EM_EXECUCAO = 'p-compete';
export const PROJETO_EM_PLANEJAMENTO = 'p-plano';
/** Projeto de que o Bruno não faz parte (US-0089: não aparece no Portfólio dele). */
export const PROJETO_DE_OUTRA_EQUIPE = 'p-rota';

function projetoFicticio(id: string, name: string, extra: Linha): Linha {
  return {
    id, tenant_id: TENANT, name, description: null, start_date: '2026-06-01', end_date: '2027-03-31', duration_months: 10,
    is_continuous: false, status: 'active', portfolio_stage: 'value_delivery', service_line: null, manager_id: 'emp-auth-lucas',
    client_id: null, is_billable: true, is_internal_product: false, created_at: '2026-06-01T00:00:00Z', updated_at: '2026-06-01T00:00:00Z',
    ...extra,
  };
}

/**
 * Dois projetos em que o Bruno (Colaborador) está alocado, para a visão do membro (US-0086), e um
 * de outra equipe, que o Portfólio dele não mostra (US-0089).
 */
function projetosDaConta() {
  const projects = [
    projetoFicticio(PROJETO_EM_EXECUCAO, 'Compete Minas', { description: 'Aumentar a competitividade de 40 empresas mineiras.' }),
    projetoFicticio(PROJETO_EM_PLANEJAMENTO, 'Plano 2027', { status: 'planning', portfolio_stage: 'planning' }),
    projetoFicticio(PROJETO_DE_OUTRA_EQUIPE, 'Rota Sul', {}),
  ];
  const vinculo = (id: string, project_id: string, employee_id: string, role: string): Linha =>
    ({ id, project_id, employee_id, role, seniority: 'pleno', hours_per_month: 40, budget_role_id: null, created_at: '2026-06-01T00:00:00Z' });
  return {
    projects,
    project_members: [
      vinculo('pm-bruno-compete', PROJETO_EM_EXECUCAO, 'emp-auth-bruno', 'Consultor'),
      vinculo('pm-elisa-compete', PROJETO_EM_EXECUCAO, 'emp-auth-elisa', 'Analista'),
      vinculo('pm-bruno-plano', PROJETO_EM_PLANEJAMENTO, 'emp-auth-bruno', 'Consultor'),
    ],
    project_milestones: [
      { project_id: PROJETO_EM_EXECUCAO, title: 'Diagnóstico das 10 primeiras empresas', deliverables: null, start_date: '2099-11-01', end_date: '2099-12-12', status: 'pending', completed_date: null },
    ] as Linha[],
    // US-0087: duas parcelas do Compete Minas, uma pendente e uma com NF emitida.
    project_installments: [
      { id: 'parc-1', project_id: PROJETO_EM_EXECUCAO, installment_number: 1, value: 30000, due_date: '2099-01-10', status: 'pending', invoice_number: null, invoice_date: null, payment_date: null, notes: null },
      { id: 'parc-2', project_id: PROJETO_EM_EXECUCAO, installment_number: 2, value: 30000, due_date: '2099-02-10', status: 'invoiced', invoice_number: 'NF-102', invoice_date: '2026-11-20', payment_date: null, notes: null },
    ] as Linha[],
    // US-0087: as condições comerciais, pela view (o banco de verdade só as entrega com financeiro:ler).
    projects_condicoes_comerciais: [
      { project_id: PROJETO_EM_EXECUCAO, tenant_id: TENANT, payment_method: 'por_entrega', installments_count: 4, success_fee_percent: null },
    ] as Linha[],
  };
}

/** Os dados de uma conta fictícia, recriados a cada teste. */
export function contaFicticia() {
  return {
    capabilities: [
      { key: 'configuracao:editar', domain: 'configuracao', label: 'Editar configurações', description: null, is_sensitive: false },
      { key: 'pessoa:editar-papel', domain: 'pessoas', label: 'Gerir perfis', description: null, is_sensitive: false },
      { key: 'financeiro:ver-margem', domain: 'financeiro', label: 'Ver margem', description: null, is_sensitive: true },
    ] as Linha[],
    tenant_roles: [papel('admin', 'Admin'), papel('gp', 'Gerente'), papel('dp', 'DP'), papel('colab', 'Colaborador')],
    role_capabilities: [
      { role_id: 'admin', capability: 'configuracao:editar', enabled: true, updated_at: '', updated_by: null },
      { role_id: 'admin', capability: 'pessoa:editar-papel', enabled: true, updated_at: '', updated_by: null },
    ] as Linha[],
    employees: [
      pessoa(SUPER_ADMIN, 'Marina Alves', 'Diretora'),
      pessoa(EU, 'Rafael Costa', 'Gerente financeiro'),
      pessoa('auth-carla', 'Carla Souza', 'Gerente de projetos'),
      pessoa('auth-lucas', 'Lucas Martins', 'Gerente de projetos'),
      pessoa('auth-bruno', 'Bruno Lima', 'Consultor'),
      pessoa('auth-paula', 'Paula Ribeiro', 'Analista de DP'),
      pessoa('auth-elisa', 'Elisa Prado', 'Consultora', { must_change_password: true }),
      pessoa('auth-sofia', 'Sofia Mendes', 'Consultora', { status: 'desligado' }),
    ],
    user_tenant_roles: [
      [SUPER_ADMIN, 'admin'],
      [EU, 'admin'],
      ['auth-carla', 'admin'],
      ['auth-lucas', 'gp'],
      ['auth-bruno', 'colab'],
      ['auth-paula', 'dp'],
      ['auth-elisa', 'colab'],
      ['auth-sofia', 'colab'],
    ].map(([user_id, role_id]) => ({ user_id, tenant_id: TENANT, role_id })) as Linha[],
    user_capability_overrides: [
      { user_id: 'auth-bruno', tenant_id: TENANT, capability: 'financeiro:ver-margem', enabled: true, reason: 'Projeto X', valid_until: '2099-12-06', updated_at: '', updated_by: EU },
    ] as Linha[],
    tenants: [{ id: TENANT, super_admin_user_id: SUPER_ADMIN, plan: 'active', trial_ends_at: null, name: 'Conta E2E' }] as Linha[],
    cost_centers: [centro('cc-adm', 'Administrativo'), centro('cc-com', 'Comercial')],
    // US-0079: as 5 padrão do Pulse e uma da empresa.
    activity_types: [
      atividade('at-adm', 'Administrativo', 'administrativo', 'cc-adm'),
      atividade('at-com', 'Comercial', 'comercial', 'cc-com'),
      atividade('at-mkt', 'Marketing', 'marketing', 'cc-com'),
      atividade('at-ate', 'Atestado médico', 'atestado_medico', 'cc-adm'),
      atividade('at-fer', 'Férias', 'ferias', 'cc-adm'),
      atividade('at-hack', 'Hackathon', null, 'cc-adm'),
    ],
    company_holidays: feriadosDaConta(),
    // As novidades do produto já vistas por todos, como o tour: o e2e é das telas, não do anúncio
    // (US-0089: o Portfólio tem cabeçalho, e o anúncio abriria por cima da lista).
    product_news_reads: [SUPER_ADMIN, EU, 'auth-carla', 'auth-lucas', 'auth-bruno', 'auth-paula', 'auth-elisa', 'auth-sofia']
      .map((user_id) => ({ user_id, version: CURRENT_PRODUCT_NEWS.version, read_at: '2026-11-01T00:00:00Z' })) as Linha[],
    ...projetosDaConta(),
  };
}

export type ContaFicticia = ReturnType<typeof contaFicticia>;

const base64url = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url');

function sessaoFicticia(usuario: string = EU) {
  const agora = Math.floor(Date.now() / 1000);
  const expira = agora + 24 * 3600;
  const user = {
    id: usuario,
    aud: 'authenticated',
    role: 'authenticated',
    email: `${usuario}@e2e.test`,
    email_confirmed_at: '2026-01-01T00:00:00Z',
    last_sign_in_at: '2026-12-01T12:00:00Z',
    app_metadata: { provider: 'email' },
    user_metadata: {},
    created_at: '2026-01-01T00:00:00Z',
  };
  const cabecalho = base64url({ alg: 'HS256', typ: 'JWT' });
  const corpo = base64url({ sub: usuario, role: 'authenticated', aud: 'authenticated', exp: expira, iat: agora });
  return {
    access_token: `${cabecalho}.${corpo}.sem-assinatura`,
    refresh_token: 'fake-token',
    token_type: 'bearer',
    expires_in: 24 * 3600,
    expires_at: expira,
    user,
  };
}

const json = (route: Route, corpo: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', headers: { 'content-range': '0-0/*' }, body: JSON.stringify(corpo) });

function querObjeto(req: Request): boolean {
  return (req.headers()['accept'] ?? '').includes('vnd.pgrst.object');
}

/** Uma condição do `or`: `coluna.eq.valor` ou `coluna.in.(a,b)`. */
function atende(linha: Linha, condicao: string): boolean {
  const [coluna, operador, ...resto] = condicao.split('.');
  const valor = resto.join('.');
  if (operador === 'eq') return String(linha[coluna]) === valor;
  if (operador === 'in') return valor.replace(/^\(|\)$/g, '').split(',').includes(String(linha[coluna]));
  return true;
}

/** `or=(a.eq.x,b.in.(y,z))` em condições, separando só nas vírgulas de fora dos parênteses. */
function condicoesDoOr(valor: string): string[] {
  const corpo = valor.replace(/^\(|\)$/g, '');
  const partes: string[] = [];
  let profundidade = 0;
  let atual = '';
  for (const letra of corpo) {
    if (letra === ',' && profundidade === 0) {
      partes.push(atual);
      atual = '';
      continue;
    }
    if (letra === '(') profundidade += 1;
    if (letra === ')') profundidade -= 1;
    atual += letra;
  }
  return [...partes, atual];
}

/** Filtros `col=eq.valor`, `not.is.null` e `or` (US-0089); ordem e colunas a conta fictícia já atende. */
function filtrar(linhas: Linha[], params: URLSearchParams): Linha[] {
  let saida = linhas;
  params.forEach((valor, coluna) => {
    if (valor.startsWith('eq.') && !coluna.includes('.')) saida = saida.filter((l) => String(l[coluna]) === valor.slice(3));
    if (valor === 'not.is.null') saida = saida.filter((l) => l[coluna] !== null && l[coluna] !== undefined);
    if (coluna === 'or') saida = saida.filter((l) => condicoesDoOr(valor).some((c) => atende(l, c)));
  });
  return saida;
}

function comEmbutidos(conta: ContaFicticia, tabela: string, select: string, linha: Linha): Linha {
  if (tabela === RecursoDoPostgrest.TENANT_ROLES && select.includes('user_tenant_roles(')) {
    return { ...linha, user_tenant_roles: conta.user_tenant_roles.filter((v) => v.role_id === linha.id).map((v) => ({ user_id: v.user_id })) };
  }
  if (tabela === RecursoDoPostgrest.ACTIVITY_TYPES && select.includes('cost_centers(')) {
    const cc = conta.cost_centers.find((c) => c.id === linha.cost_center_id);
    return { ...linha, cost_centers: cc ? { name: cc.name } : null, activity_type_employees: [] };
  }
  if (tabela === RecursoDoPostgrest.PROJECT_MEMBERS && select.includes('projects')) {
    return { ...linha, projects: (conta as unknown as Record<string, Linha[]>).projects.find((p) => p.id === linha.project_id) };
  }
  if (select.includes('tenant_roles!inner')) {
    const role = conta.tenant_roles.find((r) => r.id === linha.role_id);
    return { ...linha, tenant_roles: { id: role?.id, name: role?.name, tenant_id: TENANT } };
  }
  return linha;
}

function responderLeitura(route: Route, conta: ContaFicticia, tabela: string, params: URLSearchParams) {
  const fonte = (conta as unknown as Record<string, Linha[] | undefined>)[tabela] ?? [];
  const select = params.get('select') ?? '*';
  const linhas = filtrar(fonte, params).map((l) => comEmbutidos(conta, tabela, select, l));
  if (!querObjeto(route.request())) return json(route, linhas);
  if (linhas.length === 0) return json(route, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: null, hint: null }, 406);
  return json(route, linhas[0]);
}

const RPCS: Record<string, RespostaDeRpc> = {
  get_employee_status: 'ativo',
  my_capabilities: ['configuracao:editar', 'pessoa:editar-papel', 'financeiro:ver-margem'],
};

function responderAuth(route: Route, caminho: string, usuario: string) {
  if (caminho.endsWith('/user')) return json(route, sessaoFicticia(usuario).user);
  if (caminho.endsWith('/logout')) return route.fulfill({ status: 204 });
  return json(route, sessaoFicticia(usuario));
}

interface Falso {
  conta: ContaFicticia;
  gravacoes: Gravacao[];
  recusar: Set<string>;
  usuario: string;
  /** Respostas fixas ou calculadas pelos argumentos (US-0086). */
  rpcs: Record<string, RespostaDeRpc>;
  /** Funções que mudam a conta fictícia (US-0043), além das respostas de `rpcs`. */
  funcoes: Record<string, FuncaoFalsa>;
  /** US-0091: serviços que o banco falso recusa como desativados. */
  desativados: Set<string>;
}

function responderRpc(route: Route, falso: Falso, nome: string) {
  const funcao = falso.funcoes[nome];
  const corpo = (route.request().postDataJSON() ?? {}) as Linha;
  if (!funcao) {
    const resposta = falso.rpcs[nome] ?? null;
    return json(route, typeof resposta === 'function' ? (resposta as (a: Record<string, unknown>) => unknown)(corpo) : resposta);
  }
  falso.gravacoes.push({ metodo: MetodoHttp.POST, tabela: `rpc/${nome}`, url: route.request().url(), cabecalhos: route.request().headers(), corpo });
  return json(route, funcao(falso.conta as unknown as Tabelas, corpo));
}

/** INSERT com `.select()`: grava na conta fictícia e devolve a linha com id, como o PostgREST. */
function gravarComRetorno(route: Route, falso: Falso, recurso: string, corpo: unknown) {
  const tabelas = falso.conta as unknown as Tabelas;
  const lista = (tabelas[recurso] ??= []);
  const novas = (Array.isArray(corpo) ? corpo : [corpo]).map((c: Linha, i) => ({ id: `${recurso}-${lista.length + i + 1}`, ...c }));
  lista.push(...novas);
  return querObjeto(route.request()) ? json(route, novas[0], 201) : json(route, novas, 201);
}

const pedeRetorno = (req: Request) => (req.headers()['prefer'] ?? '').includes('return=representation');

const ERRO_DA_RLS = { code: '42501', message: 'new row violates row-level security policy for table "user_tenant_roles"', details: null, hint: null };

/** `activity_types` como o banco: grava, muda e apaga de verdade na conta fictícia (US-0079). */
function gravarAtividade(route: Route, falso: Falso, corpo: unknown) {
  const req = route.request();
  const lista = falso.conta.activity_types;
  const alvo = filtrar(lista, new URL(req.url()).searchParams);
  if (req.method() === MetodoHttp.POST) {
    const entradas = (Array.isArray(corpo) ? corpo : [corpo]) as Linha[];
    const novas = entradas.map((c, i) => ({ ...atividade(`at-nova-${lista.length + i}`, '', null, ''), ...c }));
    lista.push(...novas);
    return querObjeto(req) ? json(route, novas[0], 201) : json(route, novas, 201);
  }
  if (req.method() === MetodoHttp.PATCH) alvo.forEach((l) => Object.assign(l, corpo));
  if (req.method() === MetodoHttp.DELETE) falso.conta.activity_types = lista.filter((l) => !alvo.includes(l));
  return route.fulfill({ status: 204, body: '' });
}

/** `prospects` como os gatilhos da US-0091: grava a etapa e o serviço, ou recusa com PU001. */
function gravarOportunidade(route: Route, falso: Falso, corpo: Linha) {
  const recusa = atualizarOportunidade(falso.conta as unknown as Tabelas, corpo, falso.desativados);
  return recusa ? json(route, recusa, 400) : route.fulfill({ status: 204, body: '' });
}

function responderGravacao(route: Route, falso: Falso, recurso: string) {
  const req = route.request();
  const corpo = req.postDataJSON() as Linha;
  falso.gravacoes.push({ metodo: req.method(), tabela: recurso, url: req.url(), cabecalhos: req.headers(), corpo });
  if (recurso === RecursoDoPostgrest.ACTIVITY_TYPES) return gravarAtividade(route, falso, corpo);
  if (recurso === RecursoDoPostgrest.PROSPECTS && req.method() === MetodoHttp.PATCH) return gravarOportunidade(route, falso, corpo);
  if (req.method() === MetodoHttp.POST && pedeRetorno(req)) return gravarComRetorno(route, falso, recurso, corpo);
  if (recurso !== RecursoDoPostgrest.USER_TENANT_ROLES) return route.fulfill({ status: 201, body: '' });
  if (falso.recusar.has(corpo.user_id as string)) return json(route, ERRO_DA_RLS, 403);
  const atual = falso.conta.user_tenant_roles.find((v) => v.user_id === corpo.user_id);
  if (atual) atual.role_id = corpo.role_id;
  return route.fulfill({ status: 201, body: '' });
}

function responderRest(route: Route, falso: Falso, url: URL, recurso: string) {
  if (recurso === RecursoDoPostgrest.RPC) return responderRpc(route, falso, url.pathname.split('/').pop() ?? '');
  const metodo = route.request().method();
  if (metodo === MetodoHttp.GET || metodo === MetodoHttp.HEAD) return responderLeitura(route, falso.conta, recurso, url.searchParams);
  return responderGravacao(route, falso, recurso);
}

/**
 * Liga o Supabase falso na página: sessão de admin no `localStorage` e todas as rotas do Supabase
 * respondidas daqui. `recusar` faz a troca de perfil daquela pessoa voltar com o erro da RLS.
 */
export async function ligarSupabaseFalso(page: Page, opcoes: OpcoesDoSupabaseFalso = {}) {
  const rpcs: Record<string, RespostaDeRpc> = { ...RPCS, ...(opcoes.capacidades ? { my_capabilities: opcoes.capacidades } : {}), ...opcoes.rpcs };
  const falso: Falso = { conta: contaFicticia(), gravacoes: [], recusar: new Set(opcoes.recusar ?? []), usuario: opcoes.usuario ?? EU, rpcs, funcoes: {},
    desativados: new Set(opcoes.prospeccao?.desativados ?? []) };
  if (opcoes.prospeccao) Object.assign(falso.conta, tabelasDaProspeccao(TENANT, opcoes.prospeccao));
  if (opcoes.renovacao) Object.assign(falso.conta, tabelasDaRenovacao(TENANT, opcoes.renovacao));
  if (opcoes.encerramento) {
    Object.assign(falso.conta, tabelasDoEncerramento(TENANT, opcoes.encerramento));
    Object.assign(falso.funcoes, FUNCOES_DO_ENCERRAMENTO, FUNCOES_DO_CANCELAMENTO);
  }
  if (opcoes.proposta) {
    Object.assign(falso.conta, tabelasDaProposta(TENANT));
    Object.assign(falso.funcoes, FUNCOES_DA_PROPOSTA);
  }

  // Nada sai para fora do Vite: o que não for o Supabase falso é abortado.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());

  await page.route(`${SUPABASE_FALSO_URL}/**`, async (route) => {
    const url = new URL(route.request().url());
    const [, servico, , recurso] = url.pathname.split('/');
    if (servico === ServicoDoSupabase.AUTH) return responderAuth(route, url.pathname, falso.usuario);
    if (servico === ServicoDoSupabase.REST) return responderRest(route, falso, url, recurso);
    if (servico === ServicoDoSupabase.FUNCTIONS) return json(route, opcoes.bordas?.[url.pathname.split('/').pop() ?? ''] ?? {});
    return json(route, {});
  });

  await page.addInitScript(
    ([chave, valor]) => {
      window.localStorage.setItem(chave, valor);
    },
    [CHAVE_DA_SESSAO, JSON.stringify(sessaoFicticia(falso.usuario))] as const,
  );

  return { conta: falso.conta, gravacoes: falso.gravacoes };
}
