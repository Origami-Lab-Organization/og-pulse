import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { emOrdem } from '@/lib/configuracoes/alertas';
import type { AlertaDaConta, AvisoDaConta } from '@/types/alertas';

/**
 * Configurações › Alertas (US-0073). `db` sem o genérico do schema: a tabela `alertas_da_conta` e a
 * RPC `alertas_efetivos_da_conta` ainda não estão nos tipos gerados.
 */
const db = supabase as unknown as SupabaseClient;

interface LinhaDoAlerta {
  aviso: string;
  ligado: boolean;
  horario: string | null;
  responsavel: boolean;
  perfis: string[] | null;
}

function deLinha(l: LinhaDoAlerta): AlertaDaConta {
  return {
    aviso: l.aviso as AvisoDaConta,
    ligado: l.ligado,
    horario: l.horario ? l.horario.slice(0, 5) : null,
    responsavel: l.responsavel,
    perfis: l.perfis ?? [],
  };
}

export const alertasService = {
  /** O que vale para cada aviso, com o padrão já resolvido pelo banco. */
  async listar(tenantId: string): Promise<AlertaDaConta[]> {
    const { data, error } = await db.rpc('alertas_efetivos_da_conta', { p_tenant_id: tenantId });
    if (error) throw error;
    return emOrdem(((data ?? []) as LinhaDoAlerta[]).map(deLinha));
  },

  async salvar(tenantId: string, alertas: AlertaDaConta[]): Promise<void> {
    if (alertas.length === 0) return;
    const { error } = await db.from('alertas_da_conta').upsert(
      alertas.map((a) => ({
        tenant_id: tenantId,
        aviso: a.aviso,
        ligado: a.ligado,
        horario: a.horario,
        responsavel: a.responsavel,
        perfis: a.perfis,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: 'tenant_id,aviso' },
    );
    if (error) throw error;
  },
};
