import { supabase } from '@/integrations/supabase/client';
import type { CandidatoASuperAdmin } from '@/types/superAdmin';

/**
 * Super-admin da conta (US-0066, ADR-0058). A trava mora no banco: `has_capability` responde
 * "sim" para ele em tudo, menos nas capacidades que nunca vão a cliente (`plataforma:ler-uso` e
 * `prospeccao:gerar-insights`, 20261202215000), e só `transferir_super_admin` muda quem é. Aqui só
 * se lê e se chama a RPC.
 */
// A coluna e a RPC são novas e ainda não estão nos tipos gerados do Supabase.
const db = supabase as unknown as {
  from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
};

export const superAdminService = {
  async buscarSuperAdmin(tenantId: string): Promise<string | null> {
    const { data, error } = await db.from('tenants').select('super_admin_user_id').eq('id', tenantId).maybeSingle();
    if (error) throw error;
    return (data?.super_admin_user_id as string | null) ?? null;
  },

  /** Administradores ativos da conta, fora o próprio super-admin: quem pode receber o papel. */
  async buscarCandidatos(tenantId: string, superAdminId: string): Promise<CandidatoASuperAdmin[]> {
    const { data, error } = await db
      .from('employees')
      .select('auth_id, nome, cargo')
      .eq('tenant_id', tenantId)
      .eq('status', 'ativo')
      .eq('system_role', 'admin')
      .not('auth_id', 'is', null)
      .neq('auth_id', superAdminId)
      .order('nome');
    if (error) throw error;
    return ((data ?? []) as { auth_id: string; nome: string; cargo: string | null }[]).map((e) => ({
      userId: e.auth_id,
      nome: e.nome,
      cargo: e.cargo,
    }));
  },

  async transferir(tenantId: string, novoUserId: string): Promise<void> {
    const { error } = await db.rpc('transferir_super_admin', { _tenant_id: tenantId, _novo_user_id: novoUserId });
    if (error) throw error;
  },
};
