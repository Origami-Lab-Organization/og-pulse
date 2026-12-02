import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { usePayrollProfile, usePayrollProfileVersions } from './usePayrollProfile';
import { versaoVigenteEm } from '@/lib/financialSettingsVigencia';
import type { PayrollProfile } from '@/types/payrollProfile';
import { useHolidays } from './useHolidays';
import {
  buildPayrollHistory,
  buildCashPayrollHistory,
  buildYearMonths,
  type EncargosDaFolha,
  type PayrollHistoryEmployeeInput,
  type PayrollMonth,
} from '@/lib/payrollHistory';
import type { EmployeeVersionInput } from '@/lib/payrollAnalysis';
import { employeeVersionService } from '@/services/employeeVersionService';
import type { ContractType } from '@/types/employee';
import type { TerminationType } from '@/types/termination';

function groupVersionsByEmployee(
  versions: Awaited<ReturnType<typeof employeeVersionService.getAllVersionsForTenant>>,
): Map<string, EmployeeVersionInput[]> {
  const byEmployee = new Map<string, EmployeeVersionInput[]>();
  for (const v of versions) {
    const list = byEmployee.get(v.employee_id) ?? [];
    list.push({
      employeeId: v.employee_id,
      effectiveFrom: v.effective_from,
      effectiveUntil: v.effective_until,
      tipoContratacao: (v.tipo_contratacao || 'CLT') as ContractType,
      salarioMensal: Number(v.salario_mensal) || 0,
      proLabore: Number(v.pro_labore) || 0,
      jornadaDiaria: Number(v.jornada_diaria) || 8,
      // `!= null` de propósito: coluna de uma migration ainda não aplicada vem como
      // `undefined`, não `null` — Number(undefined) vira NaN, que nem o `??` em
      // resolveVersionSegments resgata depois (NaN não é "nullish").
      bolsaAuxilio: v.bolsa_auxilio != null ? Number(v.bolsa_auxilio) : null,
      valorContratoPj: v.valor_contrato_pj != null ? Number(v.valor_contrato_pj) : null,
      dividendos: v.dividendos != null ? Number(v.dividendos) : null,
      totalBenefitsCost: v.total_benefits_cost != null ? Number(v.total_benefits_cost) : null,
      totalToolsCost: v.total_tools_cost != null ? Number(v.total_tools_cost) : null,
    });
    byEmployee.set(v.employee_id, list);
  }
  return byEmployee;
}

/**
 * Busca TODOS os colaboradores do tenant (inclusive desligados/arquivados —
 * `useEmployees()` já os exclui) mais desligamentos, ferramentas e benefícios,
 * para reconstruir a composição da folha em cada um dos últimos meses. RLS já
 * escopa por tenant, sem necessidade de filtro explícito (mesmo padrão de
 * `useTurnoverStats`).
 */
export function usePayrollHistory() {
  const { employee: currentEmployee } = useAuth();
  const tenantId = currentEmployee?.tenant_id;
  const { data: payrollProfile, isLoading: isLoadingProfile } = usePayrollProfile();
  const { data: versoesDosEncargos, isLoading: isLoadingVersoes } = usePayrollProfileVersions();
  const { data: holidays, isLoading: isLoadingHolidays } = useHolidays();
  const versionsQuery = useQuery({
    queryKey: ['payroll-history-versions', tenantId],
    queryFn: () => employeeVersionService.getAllVersionsForTenant(),
    enabled: !!tenantId,
  });

  const rawQuery = useQuery({
    queryKey: ['payroll-history-raw', tenantId],
    queryFn: async (): Promise<PayrollHistoryEmployeeInput[]> => {
      const [employeesRes, terminationsRes, toolsRes, benefitsRes] = await Promise.all([
        supabase
          .from('employees')
          .select('id, nome, cargo, status, aloca_em_projetos, tipo_contratacao, data_admissao, salario_mensal, bolsa_auxilio, valor_contrato_pj, pro_labore, dividendos, jornada_diaria, fgts, contrato_experiencia, experiencia_periodo1_fim, experiencia_periodo2_fim'),
        supabase
          .from('employee_terminations')
          .select('employee_id, termination_date, status, termination_type, is_just_cause, notice_worked, notice_period_days'),
        supabase.from('employee_tools').select('employee_id, name, monthly_cost, is_active'),
        supabase.from('employee_benefits').select('employee_id, name, monthly_value, is_active'),
      ]);

      if (employeesRes.error) throw employeesRes.error;
      if (terminationsRes.error) throw terminationsRes.error;
      if (toolsRes.error) throw toolsRes.error;
      if (benefitsRes.error) throw benefitsRes.error;

      interface EarliestTermination {
        date: string;
        type: TerminationType;
        isJustCause: boolean;
        noticeWorked: boolean;
        noticePeriodDays: number;
      }
      const terminationsByEmployee = new Map<string, EarliestTermination>();
      for (const t of terminationsRes.data || []) {
        if (t.status === 'cancelled' || !t.termination_date) continue;
        const current = terminationsByEmployee.get(t.employee_id);
        if (!current || t.termination_date < current.date) {
          terminationsByEmployee.set(t.employee_id, {
            date: t.termination_date,
            type: t.termination_type as TerminationType,
            isJustCause: t.is_just_cause ?? false,
            noticeWorked: t.notice_worked ?? false,
            noticePeriodDays: t.notice_period_days ?? 0,
          });
        }
      }

      const toolsByEmployee = new Map<string, number>();
      const toolsBreakdownByEmployee = new Map<string, { name: string; value: number }[]>();
      for (const tool of toolsRes.data || []) {
        if (tool.is_active === false) continue;
        toolsByEmployee.set(tool.employee_id, (toolsByEmployee.get(tool.employee_id) || 0) + Number(tool.monthly_cost));
        const list = toolsBreakdownByEmployee.get(tool.employee_id) ?? [];
        list.push({ name: tool.name, value: Number(tool.monthly_cost) });
        toolsBreakdownByEmployee.set(tool.employee_id, list);
      }

      const benefitsByEmployee = new Map<string, number>();
      const benefitsBreakdownByEmployee = new Map<string, { name: string; value: number }[]>();
      for (const benefit of benefitsRes.data || []) {
        if (benefit.is_active === false) continue;
        benefitsByEmployee.set(
          benefit.employee_id,
          (benefitsByEmployee.get(benefit.employee_id) || 0) + Number(benefit.monthly_value),
        );
        const list = benefitsBreakdownByEmployee.get(benefit.employee_id) ?? [];
        list.push({ name: benefit.name, value: Number(benefit.monthly_value) });
        benefitsBreakdownByEmployee.set(benefit.employee_id, list);
      }

      return (employeesRes.data || []).map((e) => {
        const termination = terminationsByEmployee.get(e.id);
        return {
          id: e.id,
          nome: e.nome,
          cargo: e.cargo,
          status: e.status,
          alocaEmProjetos: e.aloca_em_projetos ?? true,
          tipoContratacao: (e.tipo_contratacao || 'CLT') as ContractType,
          dataAdmissao: e.data_admissao,
          salarioMensal: Number(e.salario_mensal) || 0,
          bolsaAuxilio: Number(e.bolsa_auxilio) || 0,
          valorContratoPj: Number(e.valor_contrato_pj) || 0,
          proLabore: Number(e.pro_labore) || 0,
          dividendos: Number(e.dividendos) || 0,
          jornadaDiaria: Number(e.jornada_diaria) || 8,
          totalBenefitsCost: benefitsByEmployee.get(e.id) || 0,
          totalToolsCost: toolsByEmployee.get(e.id) || 0,
          benefitsBreakdown: benefitsBreakdownByEmployee.get(e.id) ?? [],
          toolsBreakdown: toolsBreakdownByEmployee.get(e.id) ?? [],
          terminationDate: termination?.date || null,
          fgts: Number(e.fgts) || 0,
          contratoExperiencia: e.contrato_experiencia ?? false,
          experienciaPeriodo1Fim: e.experiencia_periodo1_fim ?? null,
          experienciaPeriodo2Fim: e.experiencia_periodo2_fim ?? null,
          terminationType: termination?.type ?? null,
          isJustCause: termination?.isJustCause ?? false,
          noticeWorked: termination?.noticeWorked ?? false,
          noticePeriodDays: termination?.noticePeriodDays ?? 0,
        };
      });
    },
    enabled: !!tenantId,
  });

  const referenceDate = useMemo(() => new Date(), []);
  const months = useMemo(() => buildYearMonths(referenceDate), [referenceDate]);

  const versionsByEmployee = useMemo(
    () => groupVersionsByEmployee(versionsQuery.data ?? []),
    [versionsQuery.data],
  );

  // Encargos de cada mês: a versão vigente no último dia do mês (US-0070); sem versão, a de hoje.
  const encargos = useMemo<EncargosDaFolha | null>(() => {
    if (!payrollProfile) return null;
    const versoes = (versoesDosEncargos ?? []).map((v) => ({ ...v, effective_from: v.effectiveFrom }));
    return (month: PayrollMonth): Partial<PayrollProfile> => versaoVigenteEm(versoes, month.end) ?? payrollProfile;
  }, [payrollProfile, versoesDosEncargos]);

  // Regime de competência (custo do mês corrente) — usado por Custo x Hora.
  const history = useMemo(() => {
    if (!rawQuery.data || !encargos || !holidays) return [];
    return buildPayrollHistory(rawQuery.data, encargos, months, holidays, versionsByEmployee);
  }, [rawQuery.data, encargos, months, holidays, versionsByEmployee]);

  // Regime de caixa (o que é efetivamente pago no mês) — usado pela Folha de Pagamento.
  const cashHistory = useMemo(() => {
    if (!rawQuery.data || !encargos || !holidays) return [];
    return buildCashPayrollHistory(rawQuery.data, encargos, months, holidays, referenceDate, versionsByEmployee);
  }, [rawQuery.data, encargos, months, holidays, referenceDate, versionsByEmployee]);

  return {
    history,
    cashHistory,
    isLoading: rawQuery.isLoading || isLoadingProfile || isLoadingVersoes || isLoadingHolidays || versionsQuery.isLoading,
  };
}
