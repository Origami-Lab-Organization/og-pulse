import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

/**
 * Limpar a validade informada (US-0058: sem ela, vale a padrão do tenant no envio) tem de chegar ao
 * banco como nulo. Se o formulário manda `undefined`, o update ignora o campo e a validade fica.
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));
vi.mock('@/hooks/useServiceRevenueModels', () => ({ useServiceRevenueModels: () => ({ data: [] }) }));
vi.mock('@/hooks/useServices', () => ({ useServices: () => ({ data: [] }) }));

import { useDadosComerciaisDoOrcamento } from '@/hooks/useDadosComerciaisDoOrcamento';
import { budgetService } from '@/services/budgetService';

beforeEach(() => supabaseFalso.limpar());

const colunasGravadas = (metodo: string) =>
  chamadasDe(supabaseFalso.daTabela('budgets').find((c) => chamadasDe(c, metodo).length > 0), metodo)[0][0] as Record<string, unknown>;

describe('limpar a validade do orçamento', () => {
  it('o formulário manda a validade vazia, e não undefined', () => {
    const salvo = { id: 'b1', valid_until: '2026-12-20', revenue_model_id: 'm', service_id: 's', parcelas: 1 };
    const { result } = renderHook(() => useDadosComerciaisDoOrcamento(salvo, false));
    expect(result.current.paraSalvar()).toEqual(expect.objectContaining({ validUntil: '2026-12-20' }));
    act(() => result.current.mudar({ validUntil: '' }));
    expect(result.current.paraSalvar()).toHaveProperty('validUntil', '');
  });

  it('o update grava nulo para a validade vazia', async () => {
    supabaseFalso.responder('budgets', (c) => ({ data: c.chamadas.some(([m]) => m === 'update') ? { id: 'b1' } : null }));
    await budgetService.update('b1', { validUntil: '' });
    expect(colunasGravadas('update')).toEqual(expect.objectContaining({ valid_until: null }));
  });

  it('o create grava nulo para a validade vazia', async () => {
    supabaseFalso.responder('rpc:generate_budget_number', { data: 'ORC-1' });
    supabaseFalso.responder('budgets', { data: { id: 'b1' } });
    await budgetService.create(
      { title: 'x', prospectId: 'p1', validUntil: '', startDate: '2026-12-01', durationMonths: 1, adminExpensesPercent: 0, taxesPercent: 0, commissionPercent: 0, netMarginPercent: 0, discountValue: 0, roles: [], materials: [], suppliers: [] },
      't1', 'e1',
    );
    expect(colunasGravadas('insert')).toEqual(expect.objectContaining({ valid_until: null }));
  });
});
