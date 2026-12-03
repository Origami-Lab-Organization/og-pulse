import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chamadasDe, supabaseFalso } from './supabaseFalso';
import type { CreateBudgetInput } from '@/types/budget';

/**
 * US-0058: o orçamento nasce da Oportunidade. Desde a migration 20261202230000 o gatilho BEFORE
 * INSERT `budgets_nasce_na_oportunidade` recusa `prospect_id` nulo fora do modelo de serviço; por
 * isso a Oportunidade vai no próprio insert, e não num UPDATE depois.
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));

import { budgetService, ERRO_SEM_OPORTUNIDADE } from '@/services/budgetService';

const entrada = (extra: Partial<CreateBudgetInput> = {}): CreateBudgetInput => ({
  title: 'Proposta — Bry',
  startDate: '2026-12-01',
  durationMonths: 1,
  adminExpensesPercent: 12,
  taxesPercent: 14,
  commissionPercent: 5,
  netMarginPercent: 20,
  discountValue: 0,
  roles: [],
  materials: [],
  suppliers: [],
  ...extra,
});

const insertDoOrcamento = () => chamadasDe(supabaseFalso.daTabela('budgets')[0], 'insert')[0]?.[0] as Record<string, unknown>;

beforeEach(() => {
  supabaseFalso.limpar();
  supabaseFalso.responder('rpc:generate_budget_number', { data: 'ORC-0001' });
  supabaseFalso.responder('budgets', { data: { id: 'b1' } });
});

describe('criar orçamento (US-0058)', () => {
  it('o insert de budgets leva o prospect_id da Oportunidade', async () => {
    await budgetService.create(entrada({ prospectId: 'p1' }), 't1', 'e1');
    expect(insertDoOrcamento()).toEqual(expect.objectContaining({ prospect_id: 'p1', tenant_id: 't1', status: 'draft' }));
    // Um insert só; nenhum UPDATE para ligar depois.
    expect(supabaseFalso.daTabela('budgets')).toHaveLength(1);
    expect(chamadasDe(supabaseFalso.daTabela('budgets')[0], 'update')).toHaveLength(0);
  });

  it('sem Oportunidade e fora do modelo, recusa antes de gastar o número', async () => {
    await expect(budgetService.create(entrada(), 't1', 'e1')).rejects.toThrow(ERRO_SEM_OPORTUNIDADE);
    expect(supabaseFalso.rpcs).toHaveLength(0);
    expect(supabaseFalso.daTabela('budgets')).toHaveLength(0);
  });

  it('o modelo de serviço (template) nasce sem Oportunidade', async () => {
    await budgetService.create(entrada(), 't1', 'e1', { isTemplate: true, templateForServiceId: 's1' });
    expect(insertDoOrcamento()).toEqual(expect.objectContaining({ prospect_id: null, is_template: true, template_for_service_id: 's1' }));
  });

  it('o modelo de serviço nasce Rascunho, e não com o padrão do banco (proposal = Enviado)', async () => {
    await budgetService.create(entrada(), 't1', 'e1', { isTemplate: true, templateForServiceId: 's1' });
    expect(insertDoOrcamento()).toEqual(expect.objectContaining({ status: 'draft' }));
  });
});
