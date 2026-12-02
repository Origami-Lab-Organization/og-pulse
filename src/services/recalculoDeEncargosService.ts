import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { calculateEmployeeCost } from '@/lib/employeeCostCalculator';
import { versaoVigenteEm } from '@/lib/financialSettingsVigencia';
import { todayLocalDateString } from '@/lib/formatters';
import { employeeService } from '@/services/employeeService';
import { payrollProfileService } from '@/services/payrollProfileService';
import { employeeVersionService, type EmployeeVersionDB } from '@/services/employeeVersionService';
import type { ContractType } from '@/types/employee';
import type { PayrollProfile } from '@/types/payrollProfile';
import type { CustoDaVersao, PessoaParaRecalculo, ResultadoDoRecalculo } from '@/types/recalculoDeEncargos';

/**
 * Recálculo do custo das pessoas quando os encargos ganham uma versão (US-0070). O custo novo entra
 * nas versões do funcionário a partir da vigência — a que cobre a vigência é partida nela — e os
 * custos por hora dos projetos são refeitos do mês da vigência em diante (RPC
 * `aplicar_encargos_nas_versoes`). O que veio antes da vigência não muda.
 */
const db = supabase as unknown as SupabaseClient;

function numero(v: number | string | null | undefined, padrao: number): number {
  return v === null || v === undefined ? padrao : Number(v);
}

/** O custo de uma versão do funcionário com os encargos dados. */
function custoDaVersao(
  v: EmployeeVersionDB,
  pessoa: PessoaParaRecalculo,
  totais: { benefitsTotal: number; toolsTotal: number },
  perfil: PayrollProfile,
): CustoDaVersao {
  const b = calculateEmployeeCost({
    tipoContratacao: (v.tipo_contratacao || pessoa.tipo_contratacao) as ContractType,
    salarioBruto: numero(v.salario_mensal, 0),
    bolsaAuxilio: numero(v.bolsa_auxilio, numero(pessoa.bolsa_auxilio, 0)),
    valorContratoPj: numero(v.valor_contrato_pj, numero(pessoa.valor_contrato_pj, 0)),
    proLabore: numero(v.pro_labore, 0),
    dividendos: numero(v.dividendos, numero(pessoa.dividendos, 0)),
    benefitsTotalMonthly: numero(v.total_benefits_cost, totais.benefitsTotal),
    toolsTotalMonthly: numero(v.total_tools_cost, totais.toolsTotal),
    payrollProfile: perfil,
  });
  return {
    versao_id: v.id,
    total_monthly_cost_estimated: b.totalMonthlyCost,
    encargos: b.chargesAmount,
    fgts: b.details.fgts,
    inss_empresa: b.details.inss,
    decimo_terceiro: b.details.provisao13,
    ferias: b.details.provisaoFerias,
  };
}

/** Versões que tocam a vigência ou vêm depois dela; as que acabam antes ficam de fora. */
function versoesDaVigencia(versoes: EmployeeVersionDB[], vigencia: string): EmployeeVersionDB[] {
  return versoes.filter((v) => v.effective_from >= vigencia || v.effective_until === null || v.effective_until > vigencia);
}

/** Encargos de cada versão: os vigentes no início dela, ou na vigência para a que é partida. */
function perfilDaVersao(v: EmployeeVersionDB, vigencia: string, perfis: PayrollProfile[]): PayrollProfile | null {
  const data = v.effective_from > vigencia ? v.effective_from : vigencia;
  return versaoVigenteEm(perfis.map((p) => ({ ...p, effective_from: p.effectiveFrom })), data);
}

function mudou(v: EmployeeVersionDB, c: CustoDaVersao): boolean {
  return Math.abs(numero(v.total_monthly_cost_estimated, 0) - c.total_monthly_cost_estimated) >= 0.01;
}

async function recalcularPessoa(pessoa: PessoaParaRecalculo, vigencia: string, perfis: PayrollProfile[]): Promise<boolean> {
  const versoes = versoesDaVigencia(await employeeVersionService.getVersions(pessoa.id), vigencia);
  if (versoes.length === 0) return false;
  const totais = await employeeService.getBenefitsToolsTotals(pessoa.id);
  const custos = versoes
    .map((v) => {
      const perfil = perfilDaVersao(v, vigencia, perfis);
      return perfil ? { v, c: custoDaVersao(v, pessoa, totais, perfil) } : null;
    })
    .filter((x): x is { v: EmployeeVersionDB; c: CustoDaVersao } => !!x && mudou(x.v, x.c))
    .map((x) => x.c);
  if (custos.length === 0) return false;
  const { error } = await db.rpc('aplicar_encargos_nas_versoes', { p_employee_id: pessoa.id, p_vigencia: vigencia, p_custos: custos });
  if (error) throw error;
  if (vigencia <= todayLocalDateString()) {
    await employeeService.refreshEmployeeCostFields(pessoa.id);
  }
  return true;
}

export const recalculoDeEncargosService = {
  async recalcular(tenantId: string, vigencia: string): Promise<ResultadoDoRecalculo> {
    const [perfis, pessoas] = await Promise.all([
      payrollProfileService.listVersions(tenantId),
      db
        .from('employees')
        .select('id, tipo_contratacao, bolsa_auxilio, valor_contrato_pj, dividendos')
        .eq('tenant_id', tenantId),
    ]);
    if (pessoas.error) throw pessoas.error;
    const resultado: ResultadoDoRecalculo = { recalculadas: 0, falhas: 0 };
    for (const pessoa of (pessoas.data ?? []) as PessoaParaRecalculo[]) {
      try {
        if (await recalcularPessoa(pessoa, vigencia, perfis)) resultado.recalculadas += 1;
      } catch (e) {
        console.error('Recálculo de encargos falhou para uma pessoa:', e);
        resultado.falhas += 1;
      }
    }
    return resultado;
  },
};
