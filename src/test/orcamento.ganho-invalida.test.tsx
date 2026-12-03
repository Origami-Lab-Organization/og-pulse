import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { BudgetWithDetails } from '@/types/budget';

/**
 * O projeto do Ganho nasce do orçamento aceito (o Ganho o aceitou no banco, US-0092). A lista de
 * orçamentos da Oportunidade e a página do orçamento têm de mostrar o estado novo, sem recarregar a tela.
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ employee: { id: 'e1', tenant_id: 't1' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock('@/services/estadoDoOrcamentoService', () => ({ exigirOrcamentoAceito: vi.fn(() => undefined) }));
vi.mock('@/services/projectService', () => ({
  projectService: { create: vi.fn(async () => ({ id: 'proj1', name: 'Projeto' })) },
}));
vi.mock('@/services/prospectService', () => ({ markProspectWon: vi.fn(async () => undefined) }));

import { useCloseBusinessDeal } from '@/hooks/useCloseBusinessDeal';
import { CHAVE_DOS_ORCAMENTOS } from '@/hooks/useEstadoDoOrcamento';

describe('Ganho com orçamento', () => {
  it('invalida os orçamentos da Oportunidade e a página do orçamento', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const invalidar = vi.spyOn(qc, 'invalidateQueries');
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useCloseBusinessDeal(), { wrapper });

    const budget = {
      id: 'b1', title: 'Projeto', client_id: 'c1', final_total: 1000, duration_months: 1, roles: [], materials: [], suppliers: [],
    } as unknown as BudgetWithDetails;
    await act(async () => {
      await result.current.mutateAsync({
        prospectId: 'p1', budget, managerId: 'm1', paymentMethod: 'boleto', installmentsCount: 1, dueDay: 10,
        startDate: '2026-12-01', endDate: '2026-12-31',
      });
    });

    const chaves = invalidar.mock.calls.map(([filtro]) => filtro?.queryKey);
    expect(chaves).toContainEqual([CHAVE_DOS_ORCAMENTOS, 'p1']);
    expect(chaves).toContainEqual(['budget']);
    expect(chaves).toContainEqual(['budgets']);
  });
});
