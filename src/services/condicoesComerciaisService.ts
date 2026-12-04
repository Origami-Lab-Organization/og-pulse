import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import {
  VIEW_DAS_CONDICOES_COMERCIAIS,
  type CondicoesComerciais,
  type CondicoesComerciaisDB,
} from '@/types/condicoesComerciais';

/**
 * As colunas de `projects` que `authenticated` lê (US-0087): todas menos as condições comerciais
 * (`payment_method`, `installments_count`, `success_fee_percent`). Com o privilégio por coluna,
 * `select('*')` e `.select()` depois de gravar dão 42501 para todo mundo — então toda leitura da
 * tabela inteira usa esta lista. Coluna nova em `projects` entra aqui E no `GRANT SELECT (coluna)`
 * da migration que a cria (a varredura `us-0087.condicoes-comerciais` confere as duas pontas).
 */
export const COLUNAS_DO_PROJETO = `
  id, tenant_id, name, description, client_id, manager_id, budget_id, prospect_id, service_line,
  service_revenue_model_id, start_date, end_date, completed_date, duration_months, is_continuous,
  renewal_date, first_invoice_date, due_day, status, portfolio_stage, is_billable, is_internal_product,
  cost_center_id, value_book_url, nf_emission_lead_days, onedrive_drive_id, onedrive_root_item_id,
  onedrive_root_path, onedrive_linked_at, onedrive_linked_by, cancellation_reason, cancellation_notes,
  cancelled_at, cancelled_by, created_at, updated_at, nasceu_do_ganho, forma_de_receita, cnpj_de_faturamento,
  cnpj_de_faturamento_confirmado_em, cnpj_de_faturamento_confirmado_por, cancelamento_desfeito_em,
  cancelamento_desfeito_por
`;

export const SEM_CONDICOES_COMERCIAIS: CondicoesComerciais = {
  payment_method: null,
  installments_count: null,
  success_fee_percent: null,
};

/**
 * As condições comerciais dos projetos, pela view: quem não tem `financeiro:ler` recebe o mapa
 * vazio (a view filtra pela capacidade no tenant). Sem o genérico do schema: a view não está nos
 * tipos gerados.
 */
export async function lerCondicoesComerciais(projectIds: string[]): Promise<Map<string, CondicoesComerciais>> {
  if (projectIds.length === 0) return new Map();
  const { data, error } = await (supabase as unknown as SupabaseClient)
    .from(VIEW_DAS_CONDICOES_COMERCIAIS)
    .select('project_id, payment_method, installments_count, success_fee_percent')
    .in('project_id', projectIds);
  if (error) throw error;
  return new Map(
    ((data ?? []) as CondicoesComerciaisDB[]).map(({ project_id, ...condicoes }) => [project_id, condicoes]),
  );
}

/** O projeto com as condições comerciais; sem elas (sem `financeiro:ler`), as três ficam nulas. */
export function comCondicoesComerciais<T extends object>(
  projeto: T,
  condicoes: CondicoesComerciais | undefined,
): T & CondicoesComerciais {
  return { ...projeto, ...(condicoes ?? SEM_CONDICOES_COMERCIAIS) };
}
