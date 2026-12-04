import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

/**
 * US-0088: nas Análises, o projeto cancelado conta com o realizado até o cancelamento (cenário 1),
 * sem as parcelas em aberto nem o planejado depois dele (cenários 2 e 3), e aparece nos filtros de
 * projeto e de gerente (cenário 4). Cancelado em 17/12/2026; o "ativo" é o controle.
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ employee: { id: 'gp-1', tenant_id: 'conta-1', isAdmin: true } }),
}));
vi.mock('@/services/clientService', () => ({ clientService: { comProjetoRecente: async () => [] } }));
vi.mock('@/services/projectCostsService', () => ({
  fetchSuppliersWithActualsAndPlanned: async () => [],
  fetchMaterials: async () => [],
  fetchProjectCostsRealizedByCategory: async () => ({ actuals: [], planned: [], plannedFull: [] }),
}));

import { useAnalyticsFilterOptions } from '@/hooks/useAnalyticsData';
import { useRevenueAnalytics } from '@/hooks/useRevenueAnalytics';
import { useFinancialEvolution } from '@/hooks/useFinancialEvolution';

const PROJETOS = [
  { id: 'cancelado', name: 'Cancelado', start_date: '2026-10-01', portfolio_stage: 'value_delivery', cancelled_at: '2026-12-17T12:00:00+00:00', is_billable: true, service_line: null, client: { id: 'c1', company_name: 'Cliente Um' }, manager: { id: 'gp-1', nome: 'Gerente' } },
  { id: 'ativo', name: 'Ativo', start_date: '2026-10-01', portfolio_stage: 'value_delivery', cancelled_at: null, is_billable: true, service_line: null, client: { id: 'c2', company_name: 'Cliente Dois' }, manager: { id: 'gp-2', nome: 'Outro' } },
];

const PARCELAS = [
  { project_id: 'cancelado', installment_number: 1, value: 100, due_date: '2026-11-10', status: 'received', invoice_date: '2026-11-01', payment_date: '2026-11-10' },
  { project_id: 'cancelado', installment_number: 2, value: 200, due_date: '2026-12-20', status: 'pending', invoice_date: null, payment_date: null },
  { project_id: 'cancelado', installment_number: 3, value: 300, due_date: '2026-11-30', status: 'invoiced', invoice_date: '2026-11-15', payment_date: null },
  { project_id: 'ativo', installment_number: 1, value: 400, due_date: '2026-12-20', status: 'pending', invoice_date: null, payment_date: null },
];

const FILTROS = { startDate: new Date(2026, 10, 1), endDate: new Date(2026, 11, 31) };

function envolver() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
}

/** As parcelas como o PostgREST devolveria a cada consulta (recebidas, faturadas ou todas). */
function parcelasDaConsulta(consulta: Parameters<typeof chamadasDe>[0]) {
  const eq = chamadasDe(consulta, 'eq');
  if (eq.some(([c, v]) => c === 'status' && v === 'received')) return PARCELAS.filter((p) => p.status === 'received');
  if (chamadasDe(consulta, 'in').some(([c]) => c === 'status')) return PARCELAS.filter((p) => ['invoiced', 'received'].includes(p.status));
  return PARCELAS;
}

/**
 * `projects` como o PostgREST de produção responde: `archived` fora do enum `project_status` é 22P02;
 * `employees` sem dica de FK é ambíguo (há `manager_id` e `onedrive_linked_by`), PGRST201.
 */
function projetosDaConsulta(consulta: Parameters<typeof chamadasDe>[0]) {
  const select = String(chamadasDe(consulta, 'select')[0]?.[0] ?? '');
  if (/employees\(/.test(select)) return { data: null, error: { code: 'PGRST201', message: 'more than one relationship' } };
  if (chamadasDe(consulta, 'not').some(([c, , v]) => c === 'status' && String(v).includes('archived'))) {
    return { data: null, error: { code: '22P02', message: 'invalid input value for enum project_status: "archived"' } };
  }
  return { data: PROJETOS };
}

beforeEach(() => {
  supabaseFalso.limpar();
  supabaseFalso.responder('projects', projetosDaConsulta);
  supabaseFalso.responder('project_installments', (c) => ({ data: parcelasDaConsulta(c) }));
});

describe('cenário 4: filtros das Análises', () => {
  it('o cancelado aparece no filtro de projeto e de gerente', async () => {
    const { result } = renderHook(() => useAnalyticsFilterOptions(), { wrapper: envolver() });
    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(result.current.data?.projects.map((p) => p.id)).toContain('cancelado');
    expect(result.current.data?.managers.map((m) => m.id)).toContain('gp-1');
    for (const consulta of supabaseFalso.daTabela('projects')) {
      expect(chamadasDe(consulta, 'not').filter(([c]) => c === 'status')).toEqual([]);
    }
  });

  it('consulta de projetos que falha vira erro na tela, não filtro vazio', async () => {
    supabaseFalso.responder('projects', { data: null, error: { code: '22P02', message: 'enum' } });
    const { result } = renderHook(() => useAnalyticsFilterOptions(), { wrapper: envolver() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});

describe('receita das Análises com projeto cancelado', () => {
  it('do cancelado contam a recebida e a NF emitida (a receber e atrasada); a não emitida não é previsão', async () => {
    supabaseFalso.responder('services', { data: [] });
    supabaseFalso.responder('service_lines', { data: [] });
    const { result } = renderHook(() => useRevenueAnalytics(FILTROS), { wrapper: envolver() });
    await waitFor(() => expect(result.current.data).toBeDefined());
    const receita = result.current.data!;

    expect(chamadasDe(supabaseFalso.daTabela('projects')[0], 'neq')).toEqual([]);
    const cliente1 = receita.byClient.find((c) => c.id === 'c1');
    expect(cliente1).toMatchObject({ received: 100, planned: 400, faturado: 400 });
    expect(receita.byClient.find((c) => c.id === 'c2')).toMatchObject({ received: 0, planned: 400 });
    // A parcela 2 do cancelado (pendente, sem NF) sai; a 3 (NF emitida, não paga) fica.
    expect(receita.periodReceivables.map((p) => `${p.projectId} ${p.installmentNumber}`)).toEqual(['cancelado 3', 'ativo 1']);
    expect(receita.totalReceivable).toBe(300);
    expect(receita.overdueReceipts.map((p) => `${p.projectId} ${p.installmentNumber}`)).toEqual(['cancelado 3']);
    expect(receita.overdueNFs.some((p) => p.projectId === 'cancelado')).toBe(false);
  });
});

describe('evolução financeira com projeto cancelado', () => {
  beforeEach(() => {
    supabaseFalso.responder('financial_settings', { data: [] });
    supabaseFalso.responder('company_holidays', { data: [] });
    supabaseFalso.responder('project_members', { data: [] });
    supabaseFalso.responder('project_commissions', { data: [] });
    supabaseFalso.responder('activity_timesheets', { data: [] });
    supabaseFalso.responder('project_timesheets_com_custo', {
      data: [
        { project_id: 'cancelado', project_member_id: 'm1', work_date: '2026-12-10', hours: 10, cost_per_hour: 10 },
        { project_id: 'cancelado', project_member_id: 'm1', work_date: '2026-12-20', hours: 10, cost_per_hour: 10 },
        { project_id: 'ativo', project_member_id: 'm2', work_date: '2026-12-20', hours: 10, cost_per_hour: 10 },
      ],
    });
    supabaseFalso.responder('project_role_allocations_com_custo', {
      data: [
        { project_id: 'cancelado', employee_id: 'e1', year: 2026, month: 11, planned_hours: 80, cost_per_hour: 1, employee: null },
        { project_id: 'cancelado', employee_id: 'e1', year: 2026, month: 12, planned_hours: 80, cost_per_hour: 1, employee: null },
        { project_id: 'ativo', employee_id: 'e2', year: 2026, month: 12, planned_hours: 80, cost_per_hour: 1, employee: null },
      ],
    });
  });

  it('horas até o cancelamento, parcela recebida e alocação proporcional no mês do cancelamento', async () => {
    const { result } = renderHook(() => useFinancialEvolution(FILTROS), { wrapper: envolver() });
    await waitFor(() => expect(result.current.data).toBeDefined());
    const [novembro, dezembro] = [result.current.data!.months[10], result.current.data!.months[11]];

    // Cenário 1: realizado do cancelado até 17/12 (100) + o do ativo (100).
    expect(dezembro.laborCost).toBe(200);
    expect(novembro.revenueReal).toBe(100);
    expect(novembro.faturado).toBe(400);
    // Cenário 2: a parcela não emitida do cancelado (dezembro) não é prevista; a NF emitida de
    // novembro segue prevista e em aberto; a do ativo, sim.
    expect(novembro.revenueExpected).toBe(400);
    expect(novembro.revenuePlanned).toBe(300);
    expect(dezembro.revenueExpected).toBe(400);
    expect(dezembro.revenuePlanned).toBe(400);
    // Cenário 3: 80 h × 17/31 no mês do cancelamento, mais as 80 h do ativo; novembro inteiro.
    expect(novembro.plannedTotalCostsFull).toBe(80);
    expect(dezembro.plannedTotalCostsFull).toBeCloseTo(80 + (80 * 17) / 31, 6);
  });
});
