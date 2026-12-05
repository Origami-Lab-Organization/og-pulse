import type { CenarioDaRenovacao, TabelasFalsas as Tabelas } from './tipos';

/**
 * US-0098 — o prazo da renovação no Supabase falso: as três linhas de serviço marcadas pelo
 * portfólio (Projetos, Governo, Fomento), uma linha inativa, os serviços de cada uma e as regras já
 * gravadas em `regras_de_renovacao`. Sem regra gravada vale o padrão (Projetos 45 dias, as outras
 * desligadas), como no banco.
 */

const CRIADO = '2026-01-01T00:00:00Z';

const linha = (tenant: string, id: string, name: string, portfolio: string, sort_order: number, is_active = true) => ({
  id, tenant_id: tenant, name, description: null, icone: 'camadas', portfolio, is_active, sort_order, created_at: CRIADO, updated_at: CRIADO,
});

const servico = (tenant: string, id: string, name: string, service_line_id: string, desativado = false) => ({
  id, tenant_id: tenant, name, service_line_id, regra_de_fit: null, billing_type: 'fixed_scope', project_type: 'fixed_scope',
  is_active: !desativado, desativado, has_default_value: false, created_at: CRIADO, updated_at: CRIADO,
});

/** Tabelas do catálogo e da regra, somadas à conta fictícia. */
export function tabelasDaRenovacao(tenant: string, cenario: CenarioDaRenovacao): Tabelas {
  return {
    service_lines: [
      linha(tenant, 'l-proj', 'Projetos', 'projetos', 1),
      linha(tenant, 'l-gov', 'Governo', 'governo', 2),
      linha(tenant, 'l-fom', 'Fomento', 'fomento', 3),
      linha(tenant, 'l-velha', 'Serviços Gerais', 'projetos', 4, false),
    ],
    services: [
      servico(tenant, 's-sprint', 'Sprint 0', 'l-proj'),
      servico(tenant, 's-prod', 'Produto Digital', 'l-proj'),
      servico(tenant, 's-edital', 'Edital estadual', 'l-gov'),
      servico(tenant, 's-finep', 'FINEP', 'l-fom'),
      servico(tenant, 's-velho', 'Consultoria antiga', 'l-proj', true),
    ],
    regras_de_renovacao: (cenario.regras ?? []).map((r, i) => ({ id: `regra-${i + 1}`, tenant_id: tenant, service_line_id: null, service_id: null, ...r })),
  };
}
