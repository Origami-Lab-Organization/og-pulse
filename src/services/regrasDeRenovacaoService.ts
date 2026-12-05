import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { regrasDasLinhas } from '@/lib/renovacao';
import type { LinhaDeRegraDeRenovacao, MudancasDaRenovacao, RegrasDeRenovacao } from '@/types/alertas';

/**
 * Regra de renovação por linha e por serviço (US-0098, `regras_de_renovacao`). Lê quem é da conta;
 * grava só quem tem `configuracao:editar` (RLS). `db` sem o genérico do schema: a tabela ainda não
 * está nos tipos gerados.
 */
const db = supabase as unknown as SupabaseClient;
const TABELA = 'regras_de_renovacao';

async function gravar(tenantId: string, linhas: LinhaDeRegraDeRenovacao[], chave: 'service_line_id' | 'service_id') {
  if (linhas.length === 0) return;
  const agora = new Date().toISOString();
  const { error } = await db
    .from(TABELA)
    .upsert(linhas.map((l) => ({ ...l, tenant_id: tenantId, updated_at: agora })), { onConflict: `tenant_id,${chave}` });
  if (error) throw error;
}

export const regrasDeRenovacaoService = {
  async listar(tenantId: string): Promise<RegrasDeRenovacao> {
    const { data, error } = await db.from(TABELA).select('service_line_id, service_id, ligada, dias').eq('tenant_id', tenantId);
    if (error) throw error;
    return regrasDasLinhas((data ?? []) as LinhaDeRegraDeRenovacao[]);
  },

  /** Grava as regras das linhas e dos serviços que mudaram, e apaga as dos serviços que voltam à linha. */
  async salvar(tenantId: string, mudancas: MudancasDaRenovacao): Promise<void> {
    await gravar(tenantId, mudancas.gravar.filter((l) => l.service_line_id), 'service_line_id');
    await gravar(tenantId, mudancas.gravar.filter((l) => l.service_id), 'service_id');
    if (mudancas.voltarALinha.length === 0) return;
    const { error } = await db.from(TABELA).delete().eq('tenant_id', tenantId).in('service_id', mudancas.voltarALinha);
    if (error) throw error;
  },
};
