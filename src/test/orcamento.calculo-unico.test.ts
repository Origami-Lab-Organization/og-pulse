import { describe, expect, it } from 'vitest';
import { truncateToCents } from '@/lib/formatters';
import { calcularOrcamento, custosGravados, entradaDoInput, resumoDoOrcamento, totaisGravados } from '@/lib/budget/calculoDoFormulario';
import { categoriaDoCusto } from '@/lib/budget/custosDoOrcamento';
import type { BudgetWithDetails, CreateBudgetInput } from '@/types/budget';
import type { ComissaoPagaDB } from '@/types/custosDoOrcamento';

/**
 * Decisão do Victor (02/12/2026): o Resumo Financeiro da página do orçamento usa a MESMA regra do
 * formulário, em todo formulário. O "Valor Final" do Resumo é o `final_total` gravado.
 *
 * Cada cenário monta o que o formulário manda gravar (CreateBudgetInput), calcula o que o service
 * grava e, com o orçamento como ele volta do banco, o que a página resume.
 */

const MARKUP_51 = { taxesPercent: 14, adminExpensesPercent: 12, commissionPercent: 5, netMarginPercent: 20 };

const base = (extra: Partial<CreateBudgetInput>): CreateBudgetInput => ({
  title: 'Orçamento',
  prospectId: 'p1',
  startDate: '2026-12-01',
  durationMonths: 1,
  ...MARKUP_51,
  discountValue: 0,
  roles: [],
  materials: [],
  suppliers: [],
  ...extra,
});

/** O orçamento como o banco devolve, a partir do que o formulário gravou. */
function gravado(input: CreateBudgetInput): BudgetWithDetails {
  const totais = totaisGravados(calcularOrcamento(entradaDoInput(input, input.durationMonths)).calculo, input.billingType);
  return {
    id: 'b1', tenant_id: 't1', budget_number: 'ORC-1', title: input.title, status: 'draft', valid_until: null, client_id: null,
    lead_name: null, lead_contact: null, start_date: input.startDate, duration_months: input.durationMonths,
    admin_expenses_percent: input.adminExpensesPercent, taxes_percent: input.taxesPercent, commission_percent: input.commissionPercent,
    net_margin_percent: input.netMarginPercent, discount_value: input.discountValue, ...totais,
    is_recurring: !!input.isRecurring, billing_type: input.billingType ?? null,
    success_fee_percent: input.successFeePercent ?? null, expected_revenue_12m: input.expectedRevenue12m ?? null,
    planned_costs: input.plannedCosts ?? null, project_start_date: null, notes: null, created_by: null, created_at: '', updated_at: '',
    is_template: false, template_for_service_id: null,
    valor_do_pleito: input.valorDoPleito ?? null, percentual_do_parceiro: input.percentualDoParceiro ?? null,
    percentual_da_origami: input.percentualDaOrigami ?? null, empresa_atendida_id: input.empresaAtendidaId ?? null,
    roles: input.roles.map((r, i) => ({
      id: `r${i}`, budget_id: 'b1', role_rate_id: null, role_name: r.roleName, seniority: r.seniority, hourly_rate: r.hourlyRate,
      tarifa: r.tarifa ?? null, desconto_hora: r.descontoHora ?? 0, piso_horas_mes: r.pisoHorasMes ?? null, teto_horas_mes: r.tetoHorasMes ?? null,
      created_at: '', months: r.months.map((m, j) => ({ id: `m${i}${j}`, budget_role_id: `r${i}`, month_number: m.monthNumber, hours: m.hours })),
    })),
    materials: input.materials.map((m, i) => ({ id: `x${i}`, budget_id: 'b1', description: m.description, value: m.value, categoria: m.categoria, created_at: '' })),
    suppliers: input.suppliers.map((s, i) => ({ id: `s${i}`, budget_id: 'b1', name: s.name, description: s.description, monthly_value: s.monthlyValue, created_at: '' })),
  };
}

const comissoesGravadas = (input: CreateBudgetInput): ComissaoPagaDB[] =>
  (input.comissoes ?? []).map((c, i) => ({
    id: `c${i}`, budget_id: 'b1', beneficiario: c.beneficiario, empresa_id: c.empresaId, employee_id: c.employeeId, forma: c.forma,
    percentual: c.forma === 'percentual' ? c.percentual : null, valor: c.forma === 'valor' ? c.valor : null, created_at: '',
  }));

function conferir(input: CreateBudgetInput, esperado: number) {
  const orcamento = gravado(input);
  const { calculo } = resumoDoOrcamento(orcamento, comissoesGravadas(input));
  // O que a tela mostra (truncado no centavo, ADR-0011) é o esperado, no gravado e no Resumo.
  expect(truncateToCents(orcamento.final_total)).toBe(esperado);
  expect(truncateToCents(calculo.finalTotal)).toBe(esperado);
  expect(calculo.finalTotal).toBe(orcamento.final_total);
  return calculo;
}

const cargo = (hourlyRate: number, horas: number[], extra = {}) => ({
  tempId: 't', roleRateId: '', roleName: 'Desenvolvedor', seniority: 'pleno', hourlyRate,
  months: horas.map((hours, i) => ({ monthNumber: i + 1, hours })), ...extra,
});

describe('Resumo do orçamento = o que o formulário grava', () => {
  it('indicação: pleito de R$ 5 mi, 5% do parceiro e 20% da Origami → R$ 50.000,00 (US-0062)', () => {
    const calculo = conferir(
      base({ billingType: 'indication', empresaAtendidaId: 'e1', valorDoPleito: 5_000_000, percentualDoParceiro: 5, percentualDaOrigami: 20 }),
      50_000,
    );
    expect(calculo.totalCost).toBe(0);
  });

  it('hora: 80 h × R$ 244,90 × 6 meses = R$ 117.552,00 (US-0076, cenário 3)', () => {
    const calculo = conferir(
      base({ billingType: 'hourly', durationMonths: 6, roles: [cargo(120, [80, 80, 80, 80, 80, 80], { pisoHorasMes: 80, tetoHorasMes: 100 })] }),
      117_552,
    );
    expect(calculo.laborCost).toBe(80 * 120 * 6);
    expect(calculo.effectiveMarginPercent).toBeGreaterThanOrEqual(20);
  });

  it('hora com desconto de R$ 4,90 por hora: 80 × R$ 240 × 6 = R$ 115.200,00 (US-0076, cenário 5)', () => {
    const calculo = conferir(
      base({ billingType: 'hourly', durationMonths: 6, roles: [cargo(120, [80], { pisoHorasMes: 80, descontoHora: 4.9 })] }),
      115_200,
    );
    expect(truncateToCents(calculo.discount)).toBe(2_352);
  });

  it('escopo fixo: custo R$ 100.000 + comissão paga de R$ 5.000 em valor, com 51% → R$ 214.285,71 (US-0063)', () => {
    const input = base({
      billingType: 'fixed_scope',
      roles: [cargo(100, [1000])],
      comissoes: [{ tempId: 'c', beneficiario: 'parceiro', empresaId: 'pin', employeeId: null, forma: 'valor', percentual: 0, valor: 5000 }],
    });
    const calculo = conferir(input, 214_285.71);
    expect(calculo.totalCost).toBe(105_000);
    // O custo da comissão não aparece como material.
    expect(calculo.materialsTotal).toBe(0);
    expect(resumoDoOrcamento(gravado(input), comissoesGravadas(input)).custoDasComissoes).toBe(5000);
  });

  it('escopo fixo sem comissão paga: R$ 100.000 ÷ 0,49 com desconto de R$ 4.081,63 → R$ 200.000,00', () => {
    conferir(base({ billingType: 'fixed_scope', roles: [cargo(100, [1000])], discountValue: 4081.63 }), 200_000);
  });

  it('cortesia: custos sem receita, Valor Final zero (US-0059)', () => {
    const calculo = conferir(base({ billingType: 'no_revenue', ...{ taxesPercent: 0, adminExpensesPercent: 0, commissionPercent: 0, netMarginPercent: 0 }, roles: [cargo(100, [10])] }), 0);
    expect(calculo.totalCost).toBe(1000);
  });

  it('percentual: R$ 1 mi × 10% = R$ 100.000,00; a comissão em % vira custo sobre a receita cheia (US-0060, US-0063)', () => {
    const input = base({
      billingType: 'success_fee', successFeePercent: 10, expectedRevenue12m: 1_000_000, roles: [cargo(100, [100])],
      comissoes: [{ tempId: 'c', beneficiario: 'pessoa', empresaId: null, employeeId: 'e1', forma: 'percentual', percentual: 5, valor: 0 }],
    });
    const calculo = conferir(input, 100_000);
    expect(calculo.totalCost).toBe(10_000 + 5_000);
  });

  it('recorrente (orçamento antigo): mensal, com as horas do 1º mês repetidas e o desconto do contrato por mês', () => {
    // Custo mensal: 100 h × R$ 51 = R$ 5.100 → R$ 10.408,16/mês; 3 meses = R$ 31.224,48; desconto R$ 24,48 no contrato.
    const calculo = conferir(
      base({ billingType: 'recurring', isRecurring: true, durationMonths: 3, roles: [cargo(51, [100])], discountValue: 24.48 }),
      31_200,
    );
    expect(calculo.laborCost).toBe(15_300);
  });
});

describe('editar um orçamento gravado', () => {
  it('os custos voltam ao formulário com a categoria: viagem e outros não viram material', () => {
    const { materials } = custosGravados({
      materials: [
        { id: 'a', budget_id: 'b1', description: 'Licença', value: 1000, created_at: '' },
        { id: 'b', budget_id: 'b1', description: 'Visita', value: 300, categoria: 'viagem', created_at: '' },
        { id: 'c', budget_id: 'b1', description: 'Coffee', value: 200, categoria: 'outros', created_at: '' },
      ],
      suppliers: [],
    });
    expect(materials.map(categoriaDoCusto)).toEqual(['material', 'viagem', 'outros']);
  });
});
