import type { SEM_SERVICO } from '@/lib/catalogo.constants';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { clientService } from '@/services/clientService';
import { useAuth } from '@/contexts/AuthContext';
import { addMonths, startOfMonth, endOfMonth, format, parseISO } from 'date-fns';
import { countWorkingDays } from '@/lib/workingDays';
import { getFallbackHourlyCost } from '@/lib/employeeCost';
import type { Tables } from '@/integrations/supabase/types';
import { todasAsPaginas } from '@/lib/paginacao';
import { fetchSuppliersWithActuals, fetchMaterials } from '@/services/projectCostsService';
import {
  comissoesAteOCorte,
  cortesDosProjetos,
  fornecedoresAteOCorte,
  materiaisAteOCorte,
  soLancadoAteOCorte,
  soParcelasQueContam,
} from '@/lib/projetoCancelado';
import { leituraComCusto } from '@/services/custoDaHoraService';
import { FonteComCusto } from '@/types/custoDaHora';

/** Hora lançada no projeto, só com o que entra no custo. */
type TimesheetCostRow = Pick<Tables<'project_timesheets'>, 'project_id' | 'project_member_id' | 'hours' | 'work_date' | 'cost_per_hour'>;

export interface AnalyticsFilters {
  startDate: Date;
  endDate: Date;
  clientId?: string;
  managerId?: string;
  projectId?: string;
  /** Serviços aceitos pelo filtro de linha e serviço (US-0048); nulo = todos. */
  servicos?: string[] | typeof SEM_SERVICO | null;
}

export interface CostByProject {
  projectId: string;
  projectName: string;
  laborCost: number;
  supplierCost: number;
  materialCost: number;
  totalCost: number;
}

export interface EmployeeUtilization {
  employeeId: string;
  employeeName: string;
  cargo: string;
  jornadaDiaria: number;
  capacity: number;
  allocatedHours: number;
  utilization: number;
  status: 'overallocated' | 'adequate' | 'underallocated' | 'idle';
  hourlyCost: number;
}

export interface AnalyticsData {
  revenueActual: number;
  revenueProjected: number;
  revenueDiff: number;
  faturado: number;
  totalCosts: number;
  laborCost: number;
  supplierCost: number;
  materialCost: number;
  commissionValue: number;
  grossMargin: number;
  grossMarginTarget: number | null;
  costsByProject: CostByProject[];
  employeeUtilization: EmployeeUtilization[];
  idleHours: number;
  idleCost: number;
  totalCapacity: number;
}

function getUtilizationStatus(utilization: number, allocatedHours: number): EmployeeUtilization['status'] {
  if (allocatedHours === 0) return 'idle';
  if (utilization > 100) return 'overallocated';
  if (utilization >= 80) return 'adequate';
  return 'underallocated';
}

export function useAnalyticsData(filters: AnalyticsFilters) {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  const isAdmin = employee?.isAdmin ?? false;
  const currentEmployeeId = employee?.id;

  const startStr = format(filters.startDate, 'yyyy-MM-dd');
  const endStr = format(filters.endDate, 'yyyy-MM-dd');

  return useQuery({
    queryKey: ['analytics', tenantId, startStr, endStr, filters.clientId, filters.managerId, filters.projectId, isAdmin, currentEmployeeId],
    queryFn: async () => {
      if (!tenantId) throw new Error('No tenant');

      let projectsQuery = supabase
        .from('projects')
        .select('id, name, start_date, client_id, manager_id, status, cancelled_at')
        .eq('tenant_id', tenantId);

      if (!isAdmin && currentEmployeeId) {
        projectsQuery = projectsQuery.eq('manager_id', currentEmployeeId);
      }
      if (filters.clientId) {
        projectsQuery = projectsQuery.eq('client_id', filters.clientId);
      }
      if (filters.managerId) {
        projectsQuery = projectsQuery.eq('manager_id', filters.managerId);
      }
      if (filters.projectId) {
        projectsQuery = projectsQuery.eq('id', filters.projectId);
      }

      const { data: projects, error: projErr } = await projectsQuery;
      if (projErr) throw projErr;
      if (!projects || projects.length === 0) {
        return {
          revenueActual: 0, revenueProjected: 0, revenueDiff: 0,
          totalCosts: 0, laborCost: 0, supplierCost: 0, materialCost: 0,
          commissionValue: 0,
          grossMargin: 0, grossMarginTarget: null, costsByProject: [], employeeUtilization: [],
          idleHours: 0, idleCost: 0, totalCapacity: 0,
        } as AnalyticsData;
      }

      const projectIds = projects.map(p => p.id);

      const [installmentsRes, projectedInstallmentsRes, faturadoRes, timesheetsRes, membersRes, suppliersRes, materialsRes, settingsRes, holidaysRes, commissionsRes] = await Promise.all([
        supabase
          .from('project_installments')
          .select('project_id, value, payment_date')
          .in('project_id', projectIds)
          .eq('status', 'received')
          .gte('payment_date', startStr)
          .lte('payment_date', endStr),
        supabase
          .from('project_installments')
          .select('project_id, value, due_date, status, invoice_date')
          .in('project_id', projectIds)
          .gte('due_date', startStr)
          .lte('due_date', endStr),
        supabase
          .from('project_installments')
          .select('project_id, value, invoice_date, status')
          .in('project_id', projectIds)
          .in('status', ['invoiced', 'received'])
          .not('invoice_date', 'is', null)
          .gte('invoice_date', startStr)
          .lte('invoice_date', endStr),
        todasAsPaginas<TimesheetCostRow>((de, ate) =>
          leituraComCusto(FonteComCusto.LANCAMENTOS)
            .select('project_id, project_member_id, hours, work_date, cost_per_hour')
            .in('project_id', projectIds)
            .gte('work_date', startStr)
            .lte('work_date', endStr)
            .order('id')
            .range(de, ate),
        ),
        supabase
          .from('project_members')
          .select('id, project_id, employee_id, employee:employees(id, nome, cargo, total_monthly_cost_estimated, jornada_diaria, data_admissao, termination:employee_terminations(termination_date))')
          .in('project_id', projectIds),
        fetchSuppliersWithActuals(projectIds),
        fetchMaterials(projectIds, { realizedOnly: true }),
        // Versão vigente no fim do período analisado (PUL-260).
        supabase
          .from('financial_settings')
          .select('gross_margin_target_percent')
          .eq('tenant_id', tenantId)
          .lte('effective_from', endStr)
          .order('effective_from', { ascending: false })
          .limit(1),
        supabase
          .from('company_holidays')
          .select('holiday_type, fixed_day, fixed_month, specific_date')
          .eq('tenant_id', tenantId)
          .eq('is_active', true),
        supabase
          .from('project_commissions')
          .select('project_id, planned_value, paid_date')
          .in('project_id', projectIds)
          .eq('is_paid', true)
          .gte('paid_date', startStr)
          .lte('paid_date', endStr),
      ]);

      // US-0088: do cancelado, só o realizado até o cancelamento e as parcelas emitidas.
      const corteDe = cortesDosProjetos(projects);
      const inicioDe = (id: string) => projects.find((p) => p.id === id)?.start_date;
      const installments = installmentsRes.data || [];
      const projectedInstallments = soParcelasQueContam(projectedInstallmentsRes.data || [], corteDe);
      const faturadoInstallments = soParcelasQueContam(faturadoRes.data || [], corteDe);
      const faturado = faturadoInstallments.reduce((sum: number, i) => sum + Number(i.value), 0);
      const timesheets = soLancadoAteOCorte(timesheetsRes, corteDe, (t) => t.work_date);
      const members = (membersRes.data || []) as any[];
      const projectSuppliersWithActuals = fornecedoresAteOCorte(suppliersRes, corteDe, inicioDe);
      const materials = materiaisAteOCorte(materialsRes, corteDe, inicioDe);
      const grossMarginTarget = settingsRes.data?.[0]?.gross_margin_target_percent ?? null;
      const holidays = holidaysRes.data || [];
      const commissions = comissoesAteOCorte(commissionsRes.data || [], corteDe);
      const workingDays = countWorkingDays(filters.startDate, filters.endDate, holidays);

      const projectMap = new Map(projects.map(p => [p.id, p]));
      const memberMap = new Map(members.map(m => [m.id, m]));

      const filterStartMonth = filters.startDate.getMonth();
      const filterStartYear = filters.startDate.getFullYear();

      function isMonthInPeriod(projectStartDate: string, monthNumber: number): boolean {
        const projStart = parseISO(projectStartDate);
        const actualDate = addMonths(startOfMonth(projStart), monthNumber - 1);
        const actualMonth = actualDate.getMonth();
        const actualYear = actualDate.getFullYear();
        return actualMonth === filterStartMonth && actualYear === filterStartYear;
      }

      const revenueActual = installments.reduce((sum, i) => sum + Number(i.value), 0);
      const revenueProjected = projectedInstallments.reduce((sum, i) => sum + Number(i.value), 0);
      const revenueDiff = revenueActual - revenueProjected;

      const costsByProjectMap = new Map<string, CostByProject>();
      const employeeHoursMap = new Map<string, { employee: any; hours: number }>();

      projects.forEach(p => {
        costsByProjectMap.set(p.id, {
          projectId: p.id,
          projectName: p.name,
          laborCost: 0,
          supplierCost: 0,
          materialCost: 0,
          totalCost: 0,
        });
      });

      for (const ts of timesheets) {
        const member = memberMap.get(ts.project_member_id);
        if (!member?.employee) continue;

        const emp = member.employee;
        const tsDate = parseISO(ts.work_date);
        const dynamicCost = getFallbackHourlyCost(
          Number(emp.total_monthly_cost_estimated) || 0,
          Number(emp.jornada_diaria) || 8,
          tsDate.getFullYear(),
          tsDate.getMonth(),
          holidays,
        );
        const hourlyCost = (ts as any).cost_per_hour != null ? Number((ts as any).cost_per_hour) : dynamicCost;
        const cost = Number(ts.hours) * hourlyCost;

        const projCost = costsByProjectMap.get(ts.project_id);
        if (projCost) {
          projCost.laborCost += cost;
        }

        const empId = emp.id;
        if (!employeeHoursMap.has(empId)) {
          employeeHoursMap.set(empId, { employee: emp, hours: 0 });
        }
        employeeHoursMap.get(empId)!.hours += Number(ts.hours);
      }

      for (const ps of projectSuppliersWithActuals) {
        const project = projectMap.get(ps.project_id);
        if (!project) continue;
        for (const actual of (ps.actuals || [])) {
          if (isMonthInPeriod(project.start_date, actual.month_number)) {
            const projCost = costsByProjectMap.get(ps.project_id);
            if (projCost) {
              projCost.supplierCost += Number(actual.value);
            }
          }
        }
      }

      for (const mat of materials) {
        const project = projectMap.get(mat.project_id);
        if (!project || !mat.month_number) continue;

        if (isMonthInPeriod(project.start_date, mat.month_number)) {
          const projCost = costsByProjectMap.get(mat.project_id);
          if (projCost) {
            projCost.materialCost += Number(mat.value);
          }
        }
      }

      let totalLaborCost = 0;
      let totalSupplierCost = 0;
      let totalMaterialCost = 0;

      const costsByProject: CostByProject[] = [];
      costsByProjectMap.forEach(pc => {
        pc.totalCost = pc.laborCost + pc.supplierCost + pc.materialCost;
        totalLaborCost += pc.laborCost;
        totalSupplierCost += pc.supplierCost;
        totalMaterialCost += pc.materialCost;
        if (pc.totalCost > 0) {
          costsByProject.push(pc);
        }
      });

      costsByProject.sort((a, b) => b.totalCost - a.totalCost);

      const totalCosts = totalLaborCost + totalSupplierCost + totalMaterialCost;

      const totalCommissions = commissions
        .filter((c: any) => !c.approval_status || c.approval_status === 'approved')
        .reduce((sum, c) => sum + (Number(c.planned_value) || 0), 0);
      const grossMargin = revenueActual > 0 ? ((revenueActual - totalCommissions - totalCosts) / revenueActual) * 100 : 0;

      const employeeUtilization: EmployeeUtilization[] = [];
      const processedEmployees = new Set<string>();

      employeeHoursMap.forEach(({ employee: emp, hours }) => {
        const admDate = emp.data_admissao ? parseISO(emp.data_admissao) : null;
        if (admDate && admDate > filters.endDate) return;

        const termDate = emp.termination?.termination_date ? parseISO(emp.termination.termination_date) : null;
        if (termDate && termDate < filters.startDate) return;

        const jornadaDiaria = Number(emp.jornada_diaria) || 8;
        const effectiveStart = admDate && admDate > filters.startDate ? admDate : filters.startDate;
        const effectiveEnd = termDate && termDate < filters.endDate ? termDate : filters.endDate;
        const effectiveWorkingDays = countWorkingDays(effectiveStart, effectiveEnd, holidays);
        const capacity = jornadaDiaria * effectiveWorkingDays;
        const utilization = capacity > 0 ? (hours / capacity) * 100 : 0;
        const hourlyCost = getFallbackHourlyCost(
          Number(emp.total_monthly_cost_estimated) || 0,
          jornadaDiaria,
          filters.startDate.getFullYear(),
          filters.startDate.getMonth(),
          holidays,
        );
        employeeUtilization.push({
          employeeId: emp.id,
          employeeName: emp.nome,
          cargo: emp.cargo,
          jornadaDiaria,
          capacity,
          allocatedHours: hours,
          utilization,
          status: getUtilizationStatus(utilization, hours),
          hourlyCost,
        });
        processedEmployees.add(emp.id);
      });

      members.forEach(m => {
        if (m.employee && !processedEmployees.has(m.employee.id)) {
          const emp = m.employee;
          const admDate = emp.data_admissao ? parseISO(emp.data_admissao) : null;
          if (admDate && admDate > filters.endDate) return;

          const termDate = emp.termination?.termination_date ? parseISO(emp.termination.termination_date) : null;
          if (termDate && termDate < filters.startDate) return;

          const jornadaDiaria = Number(emp.jornada_diaria) || 8;
          const effectiveStart = admDate && admDate > filters.startDate ? admDate : filters.startDate;
          const effectiveEnd = termDate && termDate < filters.endDate ? termDate : filters.endDate;
          const effectiveWorkingDays = countWorkingDays(effectiveStart, effectiveEnd, holidays);
          const capacity = jornadaDiaria * effectiveWorkingDays;
          const hourlyCost = getFallbackHourlyCost(
            Number(emp.total_monthly_cost_estimated) || 0,
            jornadaDiaria,
            filters.startDate.getFullYear(),
            filters.startDate.getMonth(),
            holidays,
          );
          employeeUtilization.push({
            employeeId: emp.id,
            employeeName: emp.nome,
            cargo: emp.cargo,
            jornadaDiaria,
            capacity,
            allocatedHours: 0,
            utilization: 0,
            status: 'idle',
            hourlyCost,
          });
          processedEmployees.add(emp.id);
        }
      });

      employeeUtilization.sort((a, b) => b.utilization - a.utilization);

      let totalIdleHours = 0;
      let totalIdleCost = 0;
      let totalCapacity = 0;
      employeeUtilization.forEach(eu => {
        totalCapacity += eu.capacity;
        const idle = Math.max(0, eu.capacity - eu.allocatedHours);
        totalIdleHours += idle;
        totalIdleCost += idle * eu.hourlyCost;
      });

      return {
        revenueActual,
        revenueProjected,
        revenueDiff,
        faturado,
        totalCosts,
        laborCost: totalLaborCost,
        supplierCost: totalSupplierCost,
        materialCost: totalMaterialCost,
        commissionValue: totalCommissions,
        grossMargin,
        grossMarginTarget,
        costsByProject,
        employeeUtilization,
        idleHours: totalIdleHours,
        idleCost: totalIdleCost,
        totalCapacity,
      } satisfies AnalyticsData;
    },
    enabled: !!tenantId,
  });
}

interface GerenteDoProjeto {
  manager: { id: string; nome: string } | null;
}

/** Gerentes dos projetos, um por ID, em ordem de nome. */
function gerentesDosProjetos(linhas: GerenteDoProjeto[]): Array<{ id: string; nome: string }> {
  const porId = new Map<string, string>();
  for (const { manager } of linhas) {
    if (manager?.id && !porId.has(manager.id)) porId.set(manager.id, manager.nome);
  }
  return [...porId].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

export function useAnalyticsFilterOptions() {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;

  return useQuery({
    queryKey: ['analytics-filter-options', tenantId],
    queryFn: async () => {
      if (!tenantId) return { clients: [], managers: [], projects: [] };

      const [clients, managersRawRes, projectsRes] = await Promise.all([
        // US-0048: só clientes com projeto em andamento ou concluído há pouco; US-0090: e o do
        // cancelado no mesmo período, porque o realizado dele conta nas Análises (US-0088).
        clientService.comProjetoRecente(tenantId, { incluirCanceladoRecente: true }),
        // Deriva gerentes diretamente dos projetos — fonte única de verdade, independe do flag is_gerente.
        // US-0088: o cancelado entra, aqui e na lista de projetos, porque o realizado dele conta.
        supabase
          .from('projects')
          .select('manager_id, manager:employees!projects_manager_id_fkey(id, nome)')
          .eq('tenant_id', tenantId)
          .not('manager_id', 'is', null),
        supabase
          .from('projects')
          .select('id, name')
          .eq('tenant_id', tenantId)
          .order('name'),
      ]);

      // US-0088: consulta que falha lança, para a tela mostrar o erro em vez de filtro vazio.
      if (managersRawRes.error) throw managersRawRes.error;
      if (projectsRes.error) throw projectsRes.error;

      return {
        clients,
        managers: gerentesDosProjetos(managersRawRes.data ?? []),
        projects: projectsRes.data ?? [],
      };
    },
    enabled: !!tenantId,
  });
}
