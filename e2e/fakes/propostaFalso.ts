import { EstadoDoOrcamentoFalso, EtapaFalsa, type FuncaoFalsa, type TabelasFalsas as Tabelas } from './tipos';

/**
 * US-0092 — a Oportunidade qualificada com o orçamento em Rascunho no Supabase falso, e as duas
 * funções do banco do caminho Qualificada → Proposta → Ganho, com o efeito que os gatilhos da
 * migration 20261203180000 têm: enviar o orçamento leva a Oportunidade para Proposta, e o Ganho
 * aceita o orçamento enviado (o escolhido em `p_budget_id`, ou o único) e leva o valor dele.
 * US-0093: o Ganho cria o projeto no mesmo passo (`registrar_ganho_com_projeto`), com as parcelas do
 * orçamento (`parcelas_do_ganho`) e o GP entre quem gere projetos (`gestores_de_projeto`).
 */

type Linha = Record<string, unknown>;

export const OPORTUNIDADE = 'op-proposta';
const ORCAMENTO = 'orc-proposta';
export const VALOR_DO_ORCAMENTO = 12345.67;
export const PROJETO_DO_GANHO = 'proj-ganho';
export const GP = { id: 'gp-proposta', nome: 'Gabi Gestora' };
export const CNPJ_DA_MATRIZ = '93009300000112';
/** As parcelas do orçamento (2), com as datas que o banco sugere. */
export const PARCELAS_DO_ORCAMENTO = [
  { numero: 1, valor: 6172.83, vencimento: '2027-01-10', emissao: '2026-12-03' },
  { numero: 2, valor: 6172.84, vencimento: '2027-02-10', emissao: '2027-01-03' },
];

const CRIADO_EM = '2026-11-20T12:00:00Z';
const agora = () => new Date().toISOString();

function empresa(tenant: string): Linha {
  return {
    id: 'emp-proposta', tenant_id: tenant, name: 'Acme Indústria', cnpj: CNPJ_DA_MATRIZ, linkedin_url: null, instagram_url: null,
    website: null, segment: null, client_id: null, notes: null, created_by: null, created_at: CRIADO_EM, updated_at: CRIADO_EM,
  };
}

function oportunidade(tenant: string): Linha {
  return {
    id: OPORTUNIDADE, tenant_id: tenant, company_id: 'emp-proposta', title: null, contact_id: null, contact_name: null,
    contact_role: null, contact_email: null, contact_phone: null, linkedin_url: null, instagram_url: null,
    primary_channel: 'email', owner_id: null, lever: null, stage: EtapaFalsa.QUALIFICADA, first_touch_at: CRIADO_EM, activity_count: 1,
    next_activity_on: null, discard_reason: null, discarded_at: null, won_on: null, won_value: null, estimated_value: null,
    notes: null, closed_at: null, created_by: null, created_at: CRIADO_EM, updated_at: CRIADO_EM,
    // A qualificada já tem o serviço (US-0091): o Ganho não pede a escolha.
    service_id: 'srv-proposta', company: empresa(tenant), contacts: [],
  };
}

/** Tabelas que o quadro e a ficha da Oportunidade leem, somadas à conta fictícia. */
export function tabelasDaProposta(tenant: string): Tabelas {
  return {
    prospects: [oportunidade(tenant)],
    prospect_companies: [empresa(tenant)],
    budgets: [{
      id: ORCAMENTO, tenant_id: tenant, prospect_id: OPORTUNIDADE, budget_number: 'ORC-0001', title: 'Portal da Acme',
      final_total: VALOR_DO_ORCAMENTO, status: EstadoDoOrcamentoFalso.RASCUNHO, versao: 1, valid_until: null, enviado_em: null, updated_at: CRIADO_EM,
      estado_da_versao_anterior: null, billing_type: 'fixed_scope', parcelas: 2, duration_months: 6,
    }],
    projects: [],
  };
}

const lista = (tabelas: Tabelas, nome: string) => (tabelas[nome] ??= []);
const daOportunidade = (tabelas: Tabelas, id: unknown) => lista(tabelas, 'prospects').find((p) => p.id === id) as Linha;
const orcamentosDa = (tabelas: Tabelas, id: unknown) => lista(tabelas, 'budgets').filter((b) => b.prospect_id === id);

/** As funções do banco que o caminho chama, com o efeito dos gatilhos da US-0092. */
export const FUNCOES_DA_PROPOSTA: Record<string, FuncaoFalsa> = {
  enviar_orcamento: (tabelas, corpo) => {
    const orcamento = lista(tabelas, 'budgets').find((b) => b.id === corpo.p_id) as Linha;
    Object.assign(orcamento, { status: EstadoDoOrcamentoFalso.ENVIADO, enviado_em: agora(), valid_until: corpo.p_validade });
    const op = daOportunidade(tabelas, orcamento.prospect_id);
    if (op.stage === EtapaFalsa.QUALIFICADA) op.stage = EtapaFalsa.PROPOSTA;
    return null;
  },
  mark_prospect_won: (tabelas, corpo) => {
    ganhar(tabelas, corpo);
    return null;
  },
  parcelas_do_ganho: () => PARCELAS_DO_ORCAMENTO,
  gestores_de_projeto: () => [GP],
  // O Ganho e o projeto numa transação (US-0093): o banco confere o GP e as parcelas.
  registrar_ganho_com_projeto: (tabelas, corpo) => {
    const enviado = ganhar(tabelas, corpo);
    lista(tabelas, 'projects').push({
      id: PROJETO_DO_GANHO, tenant_id: enviado.tenant_id, name: enviado.title, status: 'planning', portfolio_stage: 'planning',
      prospect_id: corpo.p_prospect_id, budget_id: enviado.id, manager_id: corpo.p_gp_id, nasceu_do_ganho: true,
      cnpj_de_faturamento: corpo.p_cnpj ?? CNPJ_DA_MATRIZ, cnpj_de_faturamento_confirmado_em: corpo.p_cnpj_confirmado ? agora() : null,
      created_at: agora(),
    });
    return PROJETO_DO_GANHO;
  },
};

/** O efeito do Ganho (US-0092): aceita o orçamento enviado e leva o valor dele. */
function ganhar(tabelas: Tabelas, corpo: Record<string, unknown>): Linha {
  const op = daOportunidade(tabelas, corpo.p_prospect_id);
  const enviados = orcamentosDa(tabelas, op.id).filter((b) => b.status === EstadoDoOrcamentoFalso.ENVIADO);
  const enviado = (corpo.p_budget_id ? enviados.find((b) => b.id === corpo.p_budget_id) : enviados[0]) as Linha;
  Object.assign(enviado, { status: EstadoDoOrcamentoFalso.ACEITO });
  Object.assign(op, { stage: EtapaFalsa.GANHO, won_on: corpo.p_won_on, won_value: enviado.final_total, closed_at: agora() });
  return enviado;
}
