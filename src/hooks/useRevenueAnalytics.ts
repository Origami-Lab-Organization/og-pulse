import { catalogoService } from '@/services/catalogoService';
import { NENHUM_SERVICO, SEM_SERVICO } from '@/lib/catalogo.constants';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO, differenceInDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { AnalyticsFilters } from './useAnalyticsData';
import { cortesDosProjetos, soParcelasQueContam } from '@/lib/projetoCancelado';

export interface OverdueItem {
  projectId: string;
  projectName: string;
  clientName: string;
  managerName: string;
  installmentNumber: number;
  dueDate: string;
  value: number;
  daysOverdue: number;
}

export interface RevenueByDimension {
  id: string;
  label: string;
  received: number;
  planned: number;
  faturado: number;
}

export interface PeriodInstallmentItem {
  projectId: string;
  projectName: string;
  clientName: string;
  managerName: string;
  installmentNumber: number;
  value: number;
  dueDate: string;
  invoiceDate: string | null;
  status: string;
}

export interface ReceivableBucket {
  monthKey: string;
  label: string;
  value: number;
}

export interface RevenueAnalyticsData {
  overdueNFs: OverdueItem[];
  overdueReceipts: OverdueItem[];
  periodNFs: PeriodInstallmentItem[];
  periodReceivables: PeriodInstallmentItem[];
  byClient: RevenueByDimension[];
  byManager: RevenueByDimension[];
  byServiceLine: RevenueByDimension[];
  // A receber (NF emitida, ainda não paga) agrupado por mês de vencimento futuro
  receivablesByDueMonth: ReceivableBucket[];
  overdueReceivableTotal: number;
  totalReceivable: number;
}

export function useRevenueAnalytics(
  filters: AnalyticsFilters,
  options?: { enabled?: boolean },
) {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  const isAdmin = employee?.isAdmin ?? false;
  const currentEmployeeId = employee?.id;

  const startStr = format(filters.startDate, 'yyyy-MM-dd');
  const endStr = format(filters.endDate, 'yyyy-MM-dd');
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  return useQuery({
    queryKey: [
      'revenue-analytics',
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
    queryFn: async (): Promise<RevenueAnalyticsData> => {
      if (!tenantId) throw new Error('No tenant');

      // US-0048: o relatório agrupa pela linha de serviço do projeto, não pelo serviço.
      const { linhaDe } = await catalogoService.resolvedorDeLinha(tenantId);

      let projectsQuery = supabase
        .from('projects')
        .select('id, name, service_line, status, cancelled_at, client:clients(id, company_name), manager:employees!projects_manager_id_fkey(id, nome)')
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

      const empty: RevenueAnalyticsData = {
        overdueNFs: [], overdueReceipts: [],
        periodNFs: [], periodReceivables: [],
        byClient: [], byManager: [], byServiceLine: [],
        receivablesByDueMonth: [], overdueReceivableTotal: 0, totalReceivable: 0,
      };
      if (!projects || projects.length === 0) return empty;

      const projectIds = projects.map((p: any) => p.id);
      const projectMap = new Map(projects.map((p: any) => [p.id, p]));

      const [overdueRes, allRes] = await Promise.all([
        // All past-due installments (for overdue detection)
        supabase
          .from('project_installments')
          .select('id, project_id, installment_number, value, due_date, status, invoice_date')
          .in('project_id', projectIds)
          .lt('due_date', todayStr),

        // All installments (rankings are filtered in JS to quarter range)
        supabase
          .from('project_installments')
          .select('project_id, installment_number, value, due_date, status, invoice_date, payment_date')
          .in('project_id', projectIds),
      ]);

      if (overdueRes.error) throw overdueRes.error;
      if (allRes.error) throw allRes.error;

      // US-0088: do cancelado, só a parcela emitida conta (a NF não recebida segue a receber e atrasada:
      // o cliente deve); a não emitida não é previsão nem saldo em aberto.
      const corteDe = cortesDosProjetos(projects);
      const overdueData = soParcelasQueContam(overdueRes.data || [], corteDe);
      const allData = soParcelasQueContam(allRes.data || [], corteDe);

      const todayDate = new Date();

      const overdueNFs: OverdueItem[] = overdueData
        .filter((i: any) => !['invoiced', 'received'].includes(i.status) && !i.invoice_date && Number(i.value) > 0)
        .map((i: any) => {
          const proj = projectMap.get(i.project_id) as any;
          return {
            projectId: i.project_id,
            projectName: proj?.name || '',
            clientName: proj?.client?.company_name || '',
            managerName: proj?.manager?.nome || '',
            installmentNumber: i.installment_number,
            dueDate: i.due_date,
            value: Number(i.value),
            daysOverdue: differenceInDays(todayDate, parseISO(i.due_date)),
          };
        })
        .sort((a: OverdueItem, b: OverdueItem) => b.daysOverdue - a.daysOverdue);

      const overdueReceipts: OverdueItem[] = overdueData
        .filter((i: any) => i.status !== 'received' && (i.status === 'invoiced' || !!i.invoice_date) && Number(i.value) > 0)
        .map((i: any) => {
          const proj = projectMap.get(i.project_id) as any;
          return {
            projectId: i.project_id,
            projectName: proj?.name || '',
            clientName: proj?.client?.company_name || '',
            managerName: proj?.manager?.nome || '',
            installmentNumber: i.installment_number,
            dueDate: i.due_date,
            value: Number(i.value),
            daysOverdue: differenceInDays(todayDate, parseISO(i.due_date)),
          };
        })
        .sort((a: OverdueItem, b: OverdueItem) => b.daysOverdue - a.daysOverdue);

      // Period-scoped rankings
      const clientMap = new Map<string, RevenueByDimension>();
      const managerMap = new Map<string, RevenueByDimension>();
      const serviceLineMap = new Map<string, RevenueByDimension>();

      const addTo = (
        map: Map<string, RevenueByDimension>,
        key: string,
        label: string,
        received: number,
        planned: number,
        faturado: number,
      ) => {
        if (!map.has(key)) map.set(key, { id: key, label, received: 0, planned: 0, faturado: 0 });
        const e = map.get(key)!;
        e.received += received;
        e.planned += planned;
        e.faturado += faturado;
      };

      for (const inst of allData) {
        const proj = projectMap.get(inst.project_id) as any;
        if (!proj) continue;

        const value = Number(inst.value);
        const inPeriodByDue = inst.due_date >= startStr && inst.due_date <= endStr;
        const inPeriodByPayment = inst.payment_date && inst.payment_date >= startStr && inst.payment_date <= endStr;
        const inPeriodByInvoice = inst.invoice_date && inst.invoice_date >= startStr && inst.invoice_date <= endStr;

        const received = inst.status === 'received' && inPeriodByPayment ? value : 0;
        const planned = inPeriodByDue ? value : 0;
        const faturado = ['invoiced', 'received'].includes(inst.status) && inst.invoice_date && inPeriodByInvoice ? value : 0;

        if (received === 0 && planned === 0 && faturado === 0) continue;

        const clientId = proj.client?.id || 'sem-cliente';
        // Sem cliente desde o ADR-0049 é projeto interno ou produto, não cadastro incompleto.
        const clientName = proj.client?.company_name || 'Interno (sem cliente)';
        const managerId = proj.manager?.id || 'sem-gerente';
        const managerName = proj.manager?.nome || 'Sem gerente';
        const { chave: serviceLine, rotulo: serviceLineLabel } = linhaDe(proj.service_line);

        addTo(clientMap, clientId, clientName, received, planned, faturado);
        addTo(managerMap, managerId, managerName, received, planned, faturado);
        addTo(serviceLineMap, serviceLine, serviceLineLabel, received, planned, faturado);
      }

      const toPeriodItem = (i: any): PeriodInstallmentItem => {
        const proj = projectMap.get(i.project_id) as any;
        return {
          projectId: i.project_id,
          projectName: proj?.name || '',
          clientName: proj?.client?.company_name || '',
          managerName: proj?.manager?.nome || '',
          installmentNumber: i.installment_number,
          value: Number(i.value),
          dueDate: i.due_date,
          invoiceDate: i.invoice_date ?? null,
          status: i.status,
        };
      };

      const periodNFs: PeriodInstallmentItem[] = allData
        .filter((i: any) =>
          ['invoiced', 'received'].includes(i.status) &&
          i.invoice_date &&
          i.invoice_date >= startStr &&
          i.invoice_date <= endStr &&
          Number(i.value) > 0,
        )
        .map(toPeriodItem)
        .sort((a: PeriodInstallmentItem, b: PeriodInstallmentItem) =>
          (a.invoiceDate || '').localeCompare(b.invoiceDate || ''),
        );

      const periodReceivables: PeriodInstallmentItem[] = allData
        .filter((i: any) =>
          i.status !== 'received' &&
          i.due_date >= startStr &&
          i.due_date <= endStr &&
          Number(i.value) > 0,
        )
        .map(toPeriodItem)
        .sort((a: PeriodInstallmentItem, b: PeriodInstallmentItem) =>
          a.dueDate.localeCompare(b.dueDate),
        );

      // A receber = NF emitida (invoiced / com invoice_date) e ainda não paga.
      const receivable = allData.filter((i) =>
        i.status !== 'received' &&
        (i.status === 'invoiced' || !!i.invoice_date) &&
        Number(i.value) > 0,
      );
      let overdueReceivableTotal = 0;
      const futureByMonth = new Map<string, number>();
      for (const i of receivable as any[]) {
        const value = Number(i.value);
        if (i.due_date < todayStr) {
          overdueReceivableTotal += value;
        } else {
          const key = String(i.due_date).slice(0, 7); // yyyy-MM
          futureByMonth.set(key, (futureByMonth.get(key) || 0) + value);
        }
      }
      const receivablesByDueMonth: ReceivableBucket[] = [...futureByMonth.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([monthKey, value]) => ({
          monthKey,
          label: format(parseISO(`${monthKey}-01`), 'MMMM yyyy', { locale: ptBR }),
          value,
        }));
      const totalReceivable = overdueReceivableTotal + [...futureByMonth.values()].reduce((s, v) => s + v, 0);

      return {
        overdueNFs,
        overdueReceipts,
        periodNFs,
        periodReceivables,
        byClient: [...clientMap.values()].sort((a, b) => b.received - a.received),
        byManager: [...managerMap.values()].sort((a, b) => b.received - a.received),
        byServiceLine: [...serviceLineMap.values()].sort((a, b) => b.received - a.received),
        receivablesByDueMonth,
        overdueReceivableTotal,
        totalReceivable,
      };
    },
    enabled: !!tenantId && (options?.enabled ?? true),
  });
}
