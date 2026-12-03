import { catalogoService } from '@/services/catalogoService';
import { NENHUM_SERVICO, SEM_SERVICO } from '@/lib/catalogo.constants';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO, addMonths, startOfMonth, endOfMonth } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { AnalyticsFilters } from './useAnalyticsData';
import { fetchSuppliersWithActuals, fetchMaterials } from '@/services/projectCostsService';
import { getFallbackHourlyCost } from '@/lib/employeeCost';
import type { Tables } from '@/integrations/supabase/types';
import { todasAsPaginas } from '@/lib/paginacao';
import type { Holiday } from '@/lib/workingDays';
import { comissoesAteOCorte, cortesDosProjetos, fornecedoresAteOCorte, materiaisAteOCorte, soLancadoAteOCorte } from '@/lib/projetoCancelado';
import { leituraComCusto } from '@/services/custoDaHoraService';
import { FonteComCusto } from '@/types/custoDaHora';

/** Hora lançada no projeto, só com o que entra no custo. */
type TimesheetCostRow = Pick<Tables<'project_timesheets'>, 'project_id' | 'project_member_id' | 'work_date' | 'hours' | 'cost_per_hour'>;

export interface ProjectFinancialRow {
  projectId: string;
  projectName: string;
  clientId: string;
  clientName: string;
  managerId: string;
  managerName: string;
  serviceLine: string;
  serviceLineLabel: string;
  revenue: number;
  costs: number;
  grossMargin: number | null;
}

export interface DimensionFinancialRow {
  id: string;
  label: string;
  revenue: number;
  costs: number;
  grossMargin: number | null;
  numProjetos: number;
}

export interface ProjectFinancialsData {
  byProject: ProjectFinancialRow[];
  byClient: DimensionFinancialRow[];
  byManager: DimensionFinancialRow[];
  byServiceLine: DimensionFinancialRow[];
  grossMarginTarget: number | null;
}

function computeMargin(revenue: number, costs: number): number | null {
  if (revenue <= 0) return null;
  return ((revenue - costs) / revenue) * 100;
}

export function useProjectFinancials(
  filters: AnalyticsFilters,
  options?: { enabled?: boolean },
) {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  const isAdmin = employee?.isAdmin ?? false;
  const currentEmployeeId = employee?.id;

  const startStr = format(filters.startDate, 'yyyy-MM-dd');
  const endStr = format(filters.endDate, 'yyyy-MM-dd');

  return useQuery({
    queryKey: [
      'project-financials',
      tenantId,
      startStr,
      endStr,
      filters.clientId,
      filters.managerId,
      filters.projectId,
      filters.servicos ?? null,
      isAdmin,
      currentEmployeeId,
    ],
    queryFn: async (): Promise<ProjectFinancialsData> => {
      if (!tenantId) throw new Error('No tenant');

      // A configuração financeira tem vigência (PUL-260): a meta que julga um período é a
      // que valia no FIM dele, não a decidida depois. Sem o `lte`, mudar a meta hoje
      // reescreveria o veredito de todo mês passado.
      const settingsRes = await supabase
        .from('financial_settings')
        .select('gross_margin_target_percent')
        .eq('tenant_id', tenantId)
        .lte('effective_from', endStr)
        .order('effective_from', { ascending: false })
        .limit(1);

      const grossMarginTarget = settingsRes.data?.[0]?.gross_margin_target_percent ?? null;

      // US-0048: o relatório agrupa pela linha de serviço do projeto, não pelo serviço.
      const { linhaDe, linhasAtivas } = await catalogoService.resolvedorDeLinha(tenantId);

      let projectsQuery = supabase
        .from('projects')
        .select('id, name, start_date, service_line, status, cancelled_at, client:clients(id, company_name), manager:employees!projects_manager_id_fkey(id, nome)')
        .eq('tenant_id', tenantId);

      if (!isAdmin && currentEmployeeId) projectsQuery = projectsQuery.eq('manager_id', currentEmployeeId);
      if (filters.clientId) projectsQuery = projectsQuery.eq('client_id', filters.clientId);
      if (filters.managerId) projectsQuery = projectsQuery.eq('manager_id', filters.managerId);
      if (filters.projectId) projectsQuery = projectsQuery.eq('id', filters.projectId);
      // US-0048: linha e serviço; linha sem serviço não traz projeto nenhum.
      if (filters.servicos === SEM_SERVICO) projectsQuery = projectsQuery.is('service_line', null);
      else if (filters.servicos) projectsQuery = projectsQuery.in('service_line', filters.servicos.length ? filters.servicos : [NENHUM_SERVICO]);

      const { data: projects, error: projErr } = await projectsQuery;
      if (projErr) throw projErr;

      const empty: ProjectFinancialsData = {
        byProject: [], byClient: [], byManager: [], byServiceLine: [],
        grossMarginTarget,
      };
      if (!projects || projects.length === 0) return empty;

      const projectIds = projects.map((p: any) => p.id);
      const projectMap = new Map(projects.map((p: any) => [p.id, p]));

      const [receivedRes, timesheetsRes, membersRes, suppliersRes, materialsRes, commissionsRes, holidaysRes] = await Promise.all([
        supabase
          .from('project_installments')
          .select('project_id, value')
          .in('project_id', projectIds)
          .eq('status', 'received')
          .gte('payment_date', startStr)
          .lte('payment_date', endStr),

        todasAsPaginas<TimesheetCostRow>((de, ate) =>
          leituraComCusto(FonteComCusto.LANCAMENTOS)
            .select('project_id, project_member_id, work_date, hours, cost_per_hour')
            .in('project_id', projectIds)
            .gte('work_date', startStr)
            .lte('work_date', endStr)
            .order('id')
            .range(de, ate),
        ),

        supabase
          .from('project_members')
          .select('id, project_id, employee:employees(total_monthly_cost_estimated, jornada_diaria)')
          .in('project_id', projectIds),

        fetchSuppliersWithActuals(projectIds),

        fetchMaterials(projectIds, { realizedOnly: true }),

        supabase
          .from('project_commissions')
          .select('project_id, planned_value, paid_date')
          .in('project_id', projectIds)
          .eq('is_paid', true)
          .gte('paid_date', startStr)
          .lte('paid_date', endStr),

        supabase
          .from('company_holidays')
          .select('holiday_type, fixed_day, fixed_month, specific_date')
          .eq('tenant_id', tenantId)
          .eq('is_active', true),
      ]);
      const holidays = (holidaysRes.data || []) as Holiday[];

      // US-0088: do cancelado, só o realizado até o cancelamento.
      const corteDe = cortesDosProjetos(projects);
      const inicioDe = (id: string) => (projectMap.get(id) as { start_date?: string } | undefined)?.start_date;
      const timesheets = soLancadoAteOCorte(timesheetsRes, corteDe, (t) => t.work_date);
      const suppliers = fornecedoresAteOCorte(suppliersRes, corteDe, inicioDe);
      const materials = materiaisAteOCorte(materialsRes, corteDe, inicioDe);
      const commissions = comissoesAteOCorte(commissionsRes.data || [], corteDe);

      const revenue = new Map<string, number>();
      const costs = new Map<string, number>();
      const add = (map: Map<string, number>, key: string, val: number) =>
        map.set(key, (map.get(key) ?? 0) + val);

      for (const r of (receivedRes.data || []) as any[]) add(revenue, r.project_id, Number(r.value));

      const memberCostMap = new Map<string, { jornadaDiaria: number; monthlyCostEstimated: number }>();
      for (const m of (membersRes.data || []) as any[]) {
        if (!m.employee) continue;
        memberCostMap.set(m.id, {
          jornadaDiaria: Number(m.employee.jornada_diaria) || 8,
          monthlyCostEstimated: Number(m.employee.total_monthly_cost_estimated) || 0,
        });
      }
      for (const ts of timesheets) {
        let hourlyCost = 0;
        if (ts.cost_per_hour != null) {
          hourlyCost = Number(ts.cost_per_hour);
        } else {
          const info = memberCostMap.get(ts.project_member_id);
          if (info) {
            const d = parseISO(ts.work_date);
            hourlyCost = getFallbackHourlyCost(info.monthlyCostEstimated, info.jornadaDiaria, d.getFullYear(), d.getMonth(), holidays);
          }
        }
        add(costs, ts.project_id, Number(ts.hours) * hourlyCost);
      }

      for (const ps of suppliers) {
        const proj = projectMap.get(ps.project_id) as any;
        if (!proj?.start_date) continue;
        const projStart = parseISO(proj.start_date);
        for (const actual of (ps.actuals || [])) {
          const actualDate = addMonths(startOfMonth(projStart), actual.month_number - 1);
          if (actualDate >= startOfMonth(filters.startDate) && actualDate <= endOfMonth(filters.endDate)) {
            add(costs, ps.project_id, Number(actual.value));
          }
        }
      }

      for (const mat of materials) {
        if (!mat.month_number) continue;
        const proj = projectMap.get(mat.project_id) as any;
        if (!proj?.start_date) continue;
        const projStart = parseISO(proj.start_date);
        const actualDate = addMonths(startOfMonth(projStart), mat.month_number - 1);
        if (actualDate >= startOfMonth(filters.startDate) && actualDate <= endOfMonth(filters.endDate)) {
          add(costs, mat.project_id, Number(mat.value));
        }
      }

      for (const c of commissions) add(costs, c.project_id, Number(c.planned_value) || 0);

      const byProject: ProjectFinancialRow[] = [];
      const clientMap = new Map<string, DimensionFinancialRow>();
      const managerMap = new Map<string, DimensionFinancialRow>();
      const serviceLineMap = new Map<string, DimensionFinancialRow>();

      const addDim = (map: Map<string, DimensionFinancialRow>, key: string, label: string, rev: number, cost: number) => {
        if (!map.has(key)) map.set(key, { id: key, label, revenue: 0, costs: 0, grossMargin: null, numProjetos: 0 });
        const e = map.get(key)!;
        e.revenue += rev;
        e.costs += cost;
        e.grossMargin = computeMargin(e.revenue, e.costs);
        e.numProjetos += 1;
      };

      for (const proj of projects as any[]) {
        const rev = revenue.get(proj.id) ?? 0;
        const cost = costs.get(proj.id) ?? 0;
        const margin = computeMargin(rev, cost);

        const clientId = proj.client?.id || 'sem-cliente';
        // Sem cliente desde o ADR-0049 é projeto interno ou produto, não cadastro incompleto.
        const clientName = proj.client?.company_name || 'Interno (sem cliente)';
        const managerId = proj.manager?.id || 'sem-gerente';
        const managerName = proj.manager?.nome || 'Sem gerente';
        const { chave: serviceLine, rotulo: serviceLineLabel } = linhaDe(proj.service_line);

        byProject.push({
          projectId: proj.id, projectName: proj.name,
          clientId, clientName, managerId, managerName,
          serviceLine, serviceLineLabel,
          revenue: rev, costs: cost, grossMargin: margin,
        });

        addDim(clientMap, clientId, clientName, rev, cost);
        addDim(managerMap, managerId, managerName, rev, cost);
        addDim(serviceLineMap, serviceLine, serviceLineLabel, rev, cost);
      }

      // Decisão #12: garante que todas as linhas ativas apareçam, mesmo sem projetos no período (US-0048).
      for (const linha of linhasAtivas) {
        if (!serviceLineMap.has(linha.chave)) {
          serviceLineMap.set(linha.chave, { id: linha.chave, label: linha.rotulo, revenue: 0, costs: 0, grossMargin: null, numProjetos: 0 });
        }
      }

      return {
        byProject: byProject.sort((a, b) => b.revenue - a.revenue),
        byClient: [...clientMap.values()].sort((a, b) => b.revenue - a.revenue),
        byManager: [...managerMap.values()].sort((a, b) => b.revenue - a.revenue),
        byServiceLine: [...serviceLineMap.values()].sort((a, b) => b.revenue - a.revenue),
        grossMarginTarget,
      };
    },
    enabled: !!tenantId && (options?.enabled ?? true),
  });
}
