import { describe, expect, it } from 'vitest';
import { calculateBudgetTotals } from '@/types/budget';
import {
  camposDoPercentual, margemDaRegra, margemDoConjunto, percentualAdicionalGravado, ponderarPercentual,
} from '@/lib/budget/percentual';
import { custoDasComissoes } from '@/lib/budget/custosDoOrcamento';

/** Percentual no orçamento (US-0060), puro e no modelo "Escopo fixo + Percentual". */

const DESPESAS = { administrativas: 12, impostos: 14 };
const cargo = { tempId: 't', roleRateId: '', roleName: 'Dev', seniority: 'pleno', hourlyRate: 100, months: [{ monthNumber: 1, hours: 1000 }] };
/** Escopo fixo: custo R$ 100.000 com 14% + 12% + 5% + 20% = 51%. */
const fixo = (comissao = 5) => calculateBudgetTotals([cargo], [], [], 1, 12, 14, comissao, 20, 0);

describe('percentual puro (US-0060)', () => {
  it('receita cheia e ponderada pela chance do serviço; a margem é sobre a ponderada', () => {
    // R$ 1 mi × 10% = R$ 100.000 cheia; chance 40% → R$ 40.000; custos R$ 10.000.
    const r = ponderarPercentual(100_000, 40, 10_000, DESPESAS);
    expect(r.cheia).toBe(100_000);
    expect(r.ponderada).toBe(40_000);
    expect(r.margem).toBeCloseTo(40_000 * 0.74 - 10_000, 6);
    expect(r.margemPercent).toBeCloseTo((19_600 / 40_000) * 100, 6);
  });

  it('sem chance no catálogo, a ponderada é a cheia', () => {
    expect(ponderarPercentual(100_000, null, 0, DESPESAS).ponderada).toBe(100_000);
  });

  it('a regra do mínimo confere a margem da ponderada', () => {
    const calculo = { ...fixo(), finalTotal: 100_000, totalCost: 10_000 };
    expect(margemDaRegra({ formulario: 'success_fee', calculo, chance: 40, comPercentual: false, percentualCheio: 0, despesas: DESPESAS }))
      .toBeCloseTo(49, 6);
  });

  it('cortesia e indicação não têm regra de margem', () => {
    for (const formulario of ['no_revenue', 'indication']) {
      expect(margemDaRegra({ formulario, calculo: fixo(), chance: null, comPercentual: false, percentualCheio: 0, despesas: DESPESAS })).toBeNull();
    }
  });

  it('no percentual, as comissões pagas em % viram custo sobre a receita cheia (US-0063)', () => {
    const cincoPorCento = [{ tempId: 'c', beneficiario: 'pessoa' as const, empresaId: null, employeeId: 'e', forma: 'percentual' as const, percentual: 5, valor: 0 }];
    expect(custoDasComissoes('success_fee', cincoPorCento, 100_000)).toBe(5_000);
  });
});

describe('Escopo fixo + Percentual: a comissão em % só incide sobre o fixo (Victor, 02/12/2026)', () => {
  // Fixo: R$ 100.000 ÷ 0,49; percentual: R$ 1 mi × 10% = R$ 100.000 cheio, chance 50% → R$ 50.000.
  const cheio = 100_000;

  it('a comissão do conjunto é a do fixo; o percentual paga só impostos e despesas', () => {
    const calculo = fixo();
    const conjunto = margemDoConjunto(calculo, cheio, 50, DESPESAS);
    const margemDoFixo = calculo.finalTotal - calculo.totalCost - calculo.taxes - calculo.adminExpenses - calculo.commission;
    expect(calculo.commission).toBeCloseTo(calculo.finalTotal * 0.05, 6);
    expect(conjunto.ponderada).toBe(50_000);
    expect(conjunto.receita).toBeCloseTo(calculo.finalTotal + 50_000, 6);
    // Sem comissão sobre os R$ 50.000 do percentual: sobra 74% dele (100% − 14% − 12%).
    expect(conjunto.margem).toBeCloseTo(margemDoFixo + 50_000 * 0.74, 6);
  });

  it('mudar a comissão mexe só no fixo: a parte do percentual na margem é a mesma', () => {
    const parteDoPercentual = (comissao: number) => {
      const calculo = fixo(comissao);
      const margemDoFixo = calculo.finalTotal - calculo.totalCost - calculo.taxes - calculo.adminExpenses - calculo.commission;
      return margemDoConjunto(calculo, cheio, 50, DESPESAS).margem - margemDoFixo;
    };
    expect(parteDoPercentual(0)).toBeCloseTo(37_000, 6);
    expect(parteDoPercentual(5)).toBeCloseTo(37_000, 6);
  });

  it('as comissões pagas em % não viram custo no escopo fixo (vão no markup do fixo)', () => {
    const cincoPorCento = [{ tempId: 'c', beneficiario: 'pessoa' as const, empresaId: null, employeeId: 'e', forma: 'percentual' as const, percentual: 5, valor: 0 }];
    expect(custoDasComissoes('fixed_scope', cincoPorCento, cheio)).toBe(0);
  });

  it('a regra do mínimo confere a margem do conjunto', () => {
    const calculo = fixo();
    const esperado = margemDoConjunto(calculo, cheio, 50, DESPESAS).margemPercent;
    expect(margemDaRegra({ formulario: 'fixed_scope', calculo, chance: 50, comPercentual: true, percentualCheio: cheio, despesas: DESPESAS })).toBe(esperado);
  });

  it('o combinado grava o percentual e a base; o percentual puro grava também os custos previstos', () => {
    const v = { successFeePercent: 10, expectedRevenue12m: 1_000_000, plannedCosts: 3_000 };
    expect(camposDoPercentual('fixed_scope', true, v)).toEqual({ successFeePercent: 10, expectedRevenue12m: 1_000_000, plannedCosts: null });
    expect(camposDoPercentual('success_fee', false, v)).toEqual(v);
    expect(camposDoPercentual('fixed_scope', false, v)).toEqual({ successFeePercent: null, expectedRevenue12m: null, plannedCosts: null });
  });

  it('no gravado, o percentual adicional só existe no escopo fixo', () => {
    expect(percentualAdicionalGravado({ billing_type: 'fixed_scope', success_fee_percent: 10, expected_revenue_12m: 1_000_000 })).toEqual({ percentual: 10, base: 1_000_000 });
    expect(percentualAdicionalGravado({ billing_type: 'success_fee', success_fee_percent: 10, expected_revenue_12m: 1 })).toEqual({ percentual: null, base: null });
  });
});
