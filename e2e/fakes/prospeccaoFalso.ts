import type { CenarioDaProspeccao, TabelasFalsas as Tabelas } from './tipos';

/**
 * US-0091 — a Prospecção no Supabase falso: uma Oportunidade em Reunião feita, a empresa dela e o
 * catálogo de serviços com a regra de fit. A troca de etapa grava na conta fictícia, e entrar em
 * Oportunidade qualificada sem serviço, ou com um serviço que outra aba desativou, volta com a
 * recusa do banco (PU001).
 */

type Linha = Record<string, unknown>;

export const OPORTUNIDADE = 'prospect-rodosafra';
const DONO = 'emp-auth-rafael';
const CRIADO = '2026-01-01T00:00:00Z';

function empresa(tenant: string, comFit: boolean): Linha {
  return {
    id: 'empresa-rodosafra', tenant_id: tenant, cnpj: '12345678000190', name: 'Rodosafra', trading_name: 'Rodosafra',
    porte: 'DEMAIS', data_abertura: '2001-03-10', tipo_conta: comFit ? 'ancora' : null,
    receita_consultada_em: comFit ? '2026-11-01T00:00:00Z' : null, receita: null, site_scan: null,
    created_at: CRIADO, updated_at: CRIADO,
  };
}

function oportunidade(tenant: string, cenario: CenarioDaProspeccao): Linha {
  return {
    id: OPORTUNIDADE, tenant_id: tenant, company_id: 'empresa-rodosafra', title: null, stage: 'reuniao_feita', owner_id: DONO,
    lever: null, primary_channel: 'email', estimated_value: null, notes: null, service_id: null, won_on: null, won_value: null,
    stage_changed_at: '2026-11-20T12:00:00Z', created_at: CRIADO, updated_at: CRIADO, archived_at: null,
    company: empresa(tenant, cenario.comFit ?? true), contacts: [],
    ...cenario.oportunidade,
  };
}

const linha = (tenant: string, id: string, name: string) => ({
  id, tenant_id: tenant, name, description: null, icone: 'camadas', portfolio: 'projetos', is_active: true, sort_order: 0, created_at: CRIADO, updated_at: CRIADO,
});

const servico = (tenant: string, id: string, name: string, service_line_id: string, regra_de_fit: string | null) => ({
  id, tenant_id: tenant, name, service_line_id, regra_de_fit, billing_type: 'fixed_scope', is_active: true, has_default_value: false, created_at: CRIADO, updated_at: CRIADO,
});

/** B, A e N confirmados e aceitos: nota comprovada 75, a que qualifica (US-0038). */
const evidencia = (tenant: string, letra: string) => ({
  id: `bant-${letra}`, tenant_id: tenant, prospect_id: OPORTUNIDADE, letra, estado: 'confirmado', texto: `${letra} confirmado na reunião`,
  fonte: 'Reunião', origem: 'pessoa', situacao: 'aceita', created_by: DONO, decidida_por: DONO, decidida_em: CRIADO, created_at: CRIADO,
});

/** Tabelas que o Pipeline lê, somadas à conta fictícia. */
export function tabelasDaProspeccao(tenant: string, cenario: CenarioDaProspeccao): Tabelas {
  return {
    prospects: [oportunidade(tenant, cenario)],
    prospect_companies: [empresa(tenant, cenario.comFit ?? true)],
    service_lines: [linha(tenant, 'linha-projetos', 'Projetos'), linha(tenant, 'linha-fomento', 'Fomento')],
    services: [
      servico(tenant, 'svc-software', 'Dev. de Software', 'linha-projetos', 'studio'),
      servico(tenant, 'svc-lei', 'Lei do Bem', 'linha-fomento', null),
    ],
    prospect_bant_evidencias: ['B', 'A', 'N'].map((letra) => evidencia(tenant, letra)),
    budgets: cenario.orcamentos ?? [],
  };
}

const PU001 = (message: string) => ({ code: 'PU001', message, details: null, hint: null });

/** O UPDATE em `prospects`, como os gatilhos da US-0091: sem serviço, a qualificação é recusada. */
export function atualizarOportunidade(tabelas: Tabelas, mudanca: Linha, desativados: ReadonlySet<string>): Linha | null {
  const atual = (tabelas.prospects ?? []).find((p) => p.id === OPORTUNIDADE) as Linha;
  const servicoDepois = 'service_id' in mudanca ? mudanca.service_id : atual.service_id;
  if (mudanca.stage === 'qualificado' && !servicoDepois) {
    return PU001('Escolha o serviço da Oportunidade para levá-la a qualificada.');
  }
  if ('service_id' in mudanca && desativados.has(String(mudanca.service_id))) return PU001('Escolha um serviço ativo do catálogo.');
  Object.assign(atual, mudanca);
  return null;
}
