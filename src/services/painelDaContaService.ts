import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { AlteracaoDeConfiguracao, ContaDoSuperAdmin, PainelDaConta } from '@/types/painelDaConta';

/**
 * Painel da conta (US-0068). As RPCs conferem tenant e capacidade no banco (ADR-0021, ADR-0027) e
 * devolvem só contagem, nome e data. `db` sem o genérico do schema: RPCs e tabela novas ainda não
 * estão nos tipos gerados.
 */
const db = supabase as unknown as SupabaseClient;

interface LinhaDeAlteracao {
  id: string;
  area: string;
  resumo: string;
  autor_nome: string | null;
  permissao: boolean;
  created_at: string;
}

export const painelDaContaService = {
  async buscarPainel(tenantId: string): Promise<PainelDaConta> {
    const { data, error } = await db.rpc('painel_da_conta', { _tenant_id: tenantId });
    if (error) throw error;
    return data as PainelDaConta;
  },

  async buscarContaDoSuperAdmin(tenantId: string): Promise<ContaDoSuperAdmin> {
    const { data, error } = await db.rpc('painel_da_conta_do_super_admin', { _tenant_id: tenantId });
    if (error) throw error;
    return data as ContaDoSuperAdmin;
  },

  async ultimasAlteracoes(tenantId: string, quantas: number): Promise<AlteracaoDeConfiguracao[]> {
    const { data, error } = await db
      .from('alteracoes_de_configuracao')
      .select('id, area, resumo, autor_nome, permissao, created_at')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(quantas);
    if (error) throw error;
    return ((data ?? []) as LinhaDeAlteracao[]).map((l) => ({
      id: l.id,
      area: l.area,
      resumo: l.resumo,
      autorNome: l.autor_nome,
      permissao: l.permissao,
      quando: l.created_at,
    }));
  },
};
