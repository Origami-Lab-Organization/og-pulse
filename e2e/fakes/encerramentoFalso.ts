import { DecisaoFalsa, type CenarioDoEncerramento, type FuncaoFalsa, type TabelasFalsas as Tabelas } from './tipos';

/**
 * US-0043 — o projeto em Encerramento no Supabase falso: as tabelas de um projeto da linha
 * Projetos e as funções do encerramento (decidir a renovação, entregáveis, concluir e reabrir), que
 * mudam a conta fictícia como o banco mudaria.
 */

type Linha = Record<string, unknown>;

export const PROJETO = 'proj-portal';
const GP = 'emp-auth-rafael';

const diaDaqui = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);
const agora = () => new Date().toISOString();

function projetoDoCenario(tenant: string, cenario: CenarioDoEncerramento): Linha {
  return {
    id: PROJETO, tenant_id: tenant, name: 'Portal do Cliente', description: null, client_id: 'cli-portal', manager_id: GP,
    start_date: '2026-01-05', end_date: diaDaqui(10), completed_date: null, is_continuous: false, is_billable: true,
    is_internal_product: false, portfolio_stage: 'value_delivery', status: 'active', service_line: 'svc-portal',
    created_at: '2026-06-01T12:00:00Z', updated_at: '2026-06-01T12:00:00Z', payment_method: 'boleto', installments_count: 1,
    due_day: 10, nf_emission_lead_days: 7, duration_months: 12,
    financials: { total_value: 120000 },
    client: { id: 'cli-portal', company_name: 'Cliente Portal Ltda', trading_name: 'Cliente Portal' },
    manager: { id: GP, nome: 'Rafael Costa', cargo: 'Gerente financeiro' },
    ...cenario.projeto,
  };
}

/** Tabelas que o projeto lê, somadas à conta fictícia. */
export function tabelasDoEncerramento(tenant: string, cenario: CenarioDoEncerramento): Tabelas {
  return {
    projects: [projetoDoCenario(tenant, cenario)],
    service_lines: [{ id: 'linha-projetos', tenant_id: tenant, name: 'Projetos', description: null, icone: 'camadas', portfolio: 'projetos', is_active: true, sort_order: 0, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }],
    services: [{ id: 'svc-portal', tenant_id: tenant, name: 'Dev. de Software', service_line_id: 'linha-projetos', billing_type: 'fixed_scope', is_active: true, has_default_value: false, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }],
    project_milestones: [{ id: 'marco-1', project_id: PROJETO, name: 'Entrega final', status: 'completed', due_date: diaDaqui(5) }],
    project_renovacoes: [],
    project_entregaveis_encerramento: [],
    project_files: [],
  };
}

const lista = (tabelas: Tabelas, nome: string) => (tabelas[nome] ??= []);

function projeto(tabelas: Tabelas, id: unknown): Linha {
  return lista(tabelas, 'projects').find((p) => p.id === id) as Linha;
}

function gravarEntregavel(tabelas: Tabelas, entregavel: Linha) {
  const entregaveis = lista(tabelas, 'project_entregaveis_encerramento');
  const atual = entregaveis.findIndex((e) => e.project_id === entregavel.project_id && e.tipo === entregavel.tipo);
  const linha = { tenant_id: projeto(tabelas, entregavel.project_id).tenant_id, feito_por: GP, feito_em: agora(), arquivo_nome: null, arquivo_origem: null, arquivo_url: null, project_file_id: null, ...entregavel };
  if (atual >= 0) entregaveis[atual] = linha;
  else entregaveis.push(linha);
  return null;
}

/** As funções do banco que o encerramento chama, com o efeito delas na conta fictícia. */
export const FUNCOES_DO_ENCERRAMENTO: Record<string, FuncaoFalsa> = {
  decidir_renovacao: (tabelas, corpo) => {
    const prospect = corpo.p_decisao === DecisaoFalsa.RENOVACAO ? 'prospect-renovacao' : null;
    lista(tabelas, 'project_renovacoes').push({
      tenant_id: projeto(tabelas, corpo.p_project_id).tenant_id, project_id: corpo.p_project_id, decisao: corpo.p_decisao, prospect_id: prospect,
      decidida_em: agora(), decidida_por: GP, desfeita_em: null,
    });
    return prospect;
  },
  confirmar_resultados_do_projeto: (tabelas, corpo) => gravarEntregavel(tabelas, { project_id: corpo.p_project_id, tipo: 'resultados' }),
  registrar_entregavel_de_arquivo: (tabelas, corpo) =>
    gravarEntregavel(tabelas, {
      project_id: corpo.p_project_id, tipo: corpo.p_tipo, arquivo_nome: corpo.p_nome, arquivo_origem: corpo.p_origem,
      arquivo_url: corpo.p_url, project_file_id: corpo.p_project_file_id,
    }),
  concluir_projeto: (tabelas, corpo) => {
    Object.assign(projeto(tabelas, corpo.p_project_id), { portfolio_stage: 'completed', status: 'completed', completed_date: corpo.p_data });
    return null;
  },
  reabrir_projeto: (tabelas, corpo) => {
    Object.assign(projeto(tabelas, corpo.p_project_id), { portfolio_stage: 'results_presentation', status: 'active', completed_date: null });
    return null;
  },
  get_employee_directory: (tabelas) =>
    lista(tabelas, 'employees').map((e) => ({ id: e.id, nome: e.nome, cargo: e.cargo, foto_url: null, email: e.email, status: e.status })),
};
