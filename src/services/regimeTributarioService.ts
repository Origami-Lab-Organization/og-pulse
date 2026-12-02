import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { ehRegime } from '@/lib/configuracoes/regimeTributario';
import type { RegimeTributario } from '@/types/regimeTributario';

/**
 * Regime tributário da conta (US-0066, parte 3). `db` sem o genérico do schema: a coluna e a RPC
 * novas ainda não estão nos tipos gerados.
 */
const db = supabase as unknown as SupabaseClient;

export const regimeTributarioService = {
  async buscar(tenantId: string): Promise<RegimeTributario | null> {
    const { data, error } = await db.from('tenants').select('regime_tributario').eq('id', tenantId).maybeSingle();
    if (error) throw error;
    const valor = (data as { regime_tributario?: string | null } | null)?.regime_tributario;
    return ehRegime(valor) ? valor : null;
  },

};
