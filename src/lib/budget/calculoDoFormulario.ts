import type { BudgetCalculation, CreateBudgetInput } from '@/types/budget';
import type { EntradaDoCalculo } from '@/types/cobrancaPorHora';
import { calculateSuccessFeeTotals } from '@/types/budget';
import { calcularCobrancaPorHora } from './cobrancaPorHora';
import { calcularComissaoPorIndicacao, indicacaoGravada } from './comissaoPorIndicacao';
import { materiaisAoGravar } from './custosDoOrcamento';

/**
 * Os formulários que não saem do markup: o percentual (receita sobre o benefício), a cobrança por
 * hora (receita do piso, US-0061) e a comissão por indicação (só a receita, US-0062).
 */
const FORA_DO_MARKUP: Readonly<Record<string, (e: EntradaDoCalculo) => BudgetCalculation>> = {
  success_fee: (e) =>
    calculateSuccessFeeTotals(e.roles, e.materials, e.suppliers, e.durationMonths, e.successFeePercent, e.expectedRevenue12m, e.plannedCosts, e.adminExpensesPercent, e.taxesPercent),
  hourly: (e) =>
    calcularCobrancaPorHora({
      cargos: e.roles, materiais: e.materials, fornecedores: e.suppliers, meses: e.durationMonths,
      administrativas: e.adminExpensesPercent, impostos: e.taxesPercent, comissao: e.commissionPercent, margem: e.netMarginPercent,
    }),
  indication: (e) => calcularComissaoPorIndicacao(e.indicacao),
};

/** O cálculo dos formulários fora do markup; nulo para os que usam o markup. */
export function calculoForaDoMarkup(e: EntradaDoCalculo): BudgetCalculation | null {
  return FORA_DO_MARKUP[e.formulario]?.(e) ?? null;
}

const totaisDoPercentualAoGravar = (input: CreateBudgetInput, meses: number) =>
  calculateSuccessFeeTotals(
    input.roles, materiaisAoGravar(input), input.suppliers || [], meses, input.successFeePercent ?? 0,
    input.expectedRevenue12m ?? input.estimatedBase ?? 0, input.plannedCosts ?? 0,
  );

const entradaAoGravar = (input: CreateBudgetInput, meses: number): EntradaDoCalculo => ({
  formulario: input.billingType ?? '',
  roles: input.roles,
  materials: materiaisAoGravar(input),
  suppliers: input.suppliers || [],
  durationMonths: meses,
  successFeePercent: 0,
  expectedRevenue12m: 0,
  plannedCosts: 0,
  adminExpensesPercent: input.adminExpensesPercent,
  taxesPercent: input.taxesPercent,
  commissionPercent: input.commissionPercent,
  netMarginPercent: input.netMarginPercent,
  indicacao: indicacaoGravada({
    empresa_atendida_id: input.empresaAtendidaId, valor_do_pleito: input.valorDoPleito,
    percentual_do_parceiro: input.percentualDoParceiro, percentual_da_origami: input.percentualDaOrigami,
  }),
});

/**
 * Os totais gravados pelo service, para os formulários fora do markup; nulo para os que usam o markup.
 * O percentual grava como sempre gravou (sem despesas no cálculo).
 */
export function totaisAoGravarForaDoMarkup(input: CreateBudgetInput, meses: number): BudgetCalculation | null {
  if (input.billingType === 'success_fee') return totaisDoPercentualAoGravar(input, meses);
  return calculoForaDoMarkup(entradaAoGravar(input, meses));
}
