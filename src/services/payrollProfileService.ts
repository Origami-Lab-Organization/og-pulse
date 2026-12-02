import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { todayLocalDateString } from '@/lib/formatters';
import type { PayrollProfile, PayrollProfileDB, SalvarVersaoDeEncargosInput } from '@/types/payrollProfile';

/**
 * Encargos da folha com vigência (US-0070, ADR-0036): cada linha de `payroll_profiles` é uma versão
 * com `effective_from`. `db` sem o genérico do schema: as colunas novas não estão nos tipos gerados.
 */
const db = supabase as unknown as SupabaseClient;

const dbToPayrollProfile = (db: PayrollProfileDB): PayrollProfile => ({
  id: db.id,
  tenantId: db.tenant_id,
  fgtsRateClt: Number(db.fgts_rate_clt),
  fgtsRateApprentice: Number(db.fgts_rate_apprentice),
  inssPatronalRate: Number(db.inss_patronal_rate),
  ratRate: Number(db.rat_rate),
  terceirosRate: Number(db.terceiros_rate),
  outrosRate: Number(db.outros_rate),
  inssPatronalProlaboreRate: Number(db.inss_patronal_prolabore_rate),
  fgtsProlaboreRate: Number(db.fgts_prolabore_rate),
  applyFgtsOn13th: db.apply_fgts_on_13th,
  applyInssOn13th: db.apply_inss_on_13th,
  applyRatOn13th: db.apply_rat_on_13th,
  applyTerceirosOn13th: db.apply_terceiros_on_13th,
  applyOutrosOn13th: db.apply_outros_on_13th,
  applyFgtsOnVacation: db.apply_fgts_on_vacation,
  applyInssOnVacation: db.apply_inss_on_vacation,
  applyRatOnVacation: db.apply_rat_on_vacation,
  applyTerceirosOnVacation: db.apply_terceiros_on_vacation,
  applyOutrosOnVacation: db.apply_outros_on_vacation,
  effectiveFrom: db.effective_from,
  createdAt: db.created_at,
  updatedAt: db.updated_at,
});

export const payrollProfileService = {
  /** A versão vigente hoje (o que a conta vê ao abrir Encargos e ao calcular custo novo). */
  async getByTenantId(tenantId: string): Promise<PayrollProfile | null> {
    return this.getVigenteEm(tenantId, todayLocalDateString());
  },

  /** A versão de maior vigência que não seja posterior à data. */
  async getVigenteEm(tenantId: string, data: string): Promise<PayrollProfile | null> {
    const { data: linha, error } = await db
      .from('payroll_profiles')
      .select('*')
      .eq('tenant_id', tenantId)
      .lte('effective_from', data)
      .order('effective_from', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return linha ? dbToPayrollProfile(linha as PayrollProfileDB) : null;
  },

  /** Todas as versões, da mais recente para a mais antiga. */
  async listVersions(tenantId: string): Promise<PayrollProfile[]> {
    const { data, error } = await db
      .from('payroll_profiles')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('effective_from', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as PayrollProfileDB[]).map(dbToPayrollProfile);
  },

  /** Grava a versão da data; a mesma data corrige a versão do dia. */
  async saveVersion(tenantId: string, createdBy: string | null, input: SalvarVersaoDeEncargosInput): Promise<PayrollProfile> {
    const v = input.valores;
    const { data, error } = await db
      .from('payroll_profiles')
      .upsert(
        {
          tenant_id: tenantId,
          effective_from: input.effectiveFrom,
          created_by: createdBy,
          fgts_rate_clt: v.fgtsRateClt,
          fgts_rate_apprentice: v.fgtsRateApprentice,
          inss_patronal_rate: v.inssPatronalRate,
          rat_rate: v.ratRate,
          terceiros_rate: v.terceirosRate,
          outros_rate: v.outrosRate,
          inss_patronal_prolabore_rate: v.inssPatronalProlaboreRate,
          fgts_prolabore_rate: v.fgtsProlaboreRate,
          apply_fgts_on_13th: v.applyFgtsOn13th,
          apply_inss_on_13th: v.applyInssOn13th,
          apply_rat_on_13th: v.applyRatOn13th,
          apply_terceiros_on_13th: v.applyTerceirosOn13th,
          apply_outros_on_13th: v.applyOutrosOn13th,
          apply_fgts_on_vacation: v.applyFgtsOnVacation,
          apply_inss_on_vacation: v.applyInssOnVacation,
          apply_rat_on_vacation: v.applyRatOnVacation,
          apply_terceiros_on_vacation: v.applyTerceirosOnVacation,
          apply_outros_on_vacation: v.applyOutrosOnVacation,
        },
        { onConflict: 'tenant_id,effective_from' },
      )
      .select()
      .single();
    if (error) throw error;
    return dbToPayrollProfile(data as PayrollProfileDB);
  },
};
