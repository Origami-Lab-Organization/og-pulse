import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chamadasDe, supabaseFalso } from './supabaseFalso';
import { camposDoPercentual } from '@/lib/budget/percentual';

/**
 * Quando o modelo deixa de ter o percentual (ex.: "Escopo fixo + Percentual" → "Escopo fixo"), o
 * percentual gravado tem de sair: se os campos não vão, o update não os toca e a página do orçamento
 * continua mostrando o percentual velho.
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));

import { budgetService } from '@/services/budgetService';

const v = { successFeePercent: 10, expectedRevenue12m: 1_000_000, plannedCosts: 3_000 };

beforeEach(() => supabaseFalso.limpar());

describe('o percentual sai do orçamento', () => {
  it('sem percentual no modelo, os campos vão nulos', () => {
    expect(camposDoPercentual('fixed_scope', false, v)).toEqual({ successFeePercent: null, expectedRevenue12m: null, plannedCosts: null });
    expect(camposDoPercentual('hourly', false, v)).toEqual({ successFeePercent: null, expectedRevenue12m: null, plannedCosts: null });
  });

  it('no combinado, o percentual e a base; sem custos previstos', () => {
    expect(camposDoPercentual('fixed_scope', true, v)).toEqual({ successFeePercent: 10, expectedRevenue12m: 1_000_000, plannedCosts: null });
  });

  it('no percentual puro, tudo', () => {
    expect(camposDoPercentual('success_fee', false, v)).toEqual(v);
  });

  it('o update grava nulo nas colunas do percentual', async () => {
    // getById não acha (sem versão a guardar); o update devolve o orçamento.
    supabaseFalso.responder('budgets', (c) => ({ data: c.chamadas.some(([m]) => m === 'update') ? { id: 'b1' } : null }));
    await budgetService.update('b1', { billingType: 'fixed_scope', ...camposDoPercentual('fixed_scope', false, v) });
    const update = supabaseFalso.daTabela('budgets').find((c) => chamadasDe(c, 'update').length > 0);
    expect(chamadasDe(update, 'update')[0][0]).toEqual(
      expect.objectContaining({ success_fee_percent: null, expected_revenue_12m: null, planned_costs: null }),
    );
  });
});
