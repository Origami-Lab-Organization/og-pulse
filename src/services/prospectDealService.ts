import { supabase } from '@/integrations/supabase/client';
import type { OrcamentoDoQuadro, ProspectBudgetLite, ProspectProjectLite } from '@/types/prospectDeal';

/**
 * O negócio do contato (29/09/2026): o orçamento e o projeto que nasceram dele.
 *
 * Eram da Oportunidade (`leads.budget_id`, `projects.lead_id`); a migração 20260929120000
 * reapontou os dois para o contato. Cada leitura passa pela RLS da própria tabela — quem
 * não tem `orcamento:ler` recebe "nenhum orçamento", não um erro, e a ficha do contato
 * continua abrindo.
 */
/** Os orçamentos da Oportunidade (US-0058: podem ser vários), do mais novo para o mais antigo. */
export async function fetchProspectBudgets(prospectId: string): Promise<ProspectBudgetLite[]> {
  const { data, error } = await supabase
    .from('budgets')
    .select(
      'id, budget_number, title, final_total, status, versao, valid_until, enviado_em, estado_da_versao_anterior, billing_type, parcelas, duration_months, service_id',
    )
    .eq('prospect_id', prospectId)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as ProspectBudgetLite[];
}

/**
 * Os orçamentos das Oportunidades em Proposta do quadro, numa leitura só (US-0092: o aviso de
 * orçamento vencido ou recusado no card). Do mais novo para o mais antigo, como a ficha.
 */
export async function fetchOrcamentosDasPropostas(prospectIds: string[]): Promise<OrcamentoDoQuadro[]> {
  const { data, error } = await supabase
    .from('budgets')
    .select('prospect_id, status, estado_da_versao_anterior')
    .in('prospect_id', prospectIds)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as OrcamentoDoQuadro[];
}

export async function fetchProspectProject(prospectId: string): Promise<ProspectProjectLite | null> {
  const { data, error } = await supabase
    .from('projects')
    .select('id, name, status')
    .eq('prospect_id', prospectId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as ProspectProjectLite | null) ?? null;
}
