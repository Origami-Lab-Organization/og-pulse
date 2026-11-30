import type { BudgetCalculation, CreateBudgetInput } from '@/types/budget';
import type { EntradaDoCalculo } from '@/types/cobrancaPorHora';
import { calculateSuccessFeeTotals } from '@/types/budget';
import { calcularCobrancaPorHora, eCobrancaPorHora } from './cobrancaPorHora';

/**
 * Os formulários que não saem do markup: o percentual (receita sobre o benefício) e a cobrança por
 * hora (receita do piso, US-0061). Nulo para os que usam o markup.
 */
export function calculoForaDoMarkup(e: EntradaDoCalculo): BudgetCalculation | null {
  if (e.formulario === 'success_fee') {
    return calculateSuccessFeeTotals(e.roles, e.materials, e.suppliers, e.durationMonths, e.successFeePercent, e.expectedRevenue12m, e.plannedCosts, e.adminExpensesPercent, e.taxesPercent);
  }
  if (!eCobrancaPorHora(e.formulario)) return null;
  return calcularCobrancaPorHora({
    cargos: e.roles, materiais: e.materials, fornecedores: e.suppliers, meses: e.durationMonths,
    administrativas: e.adminExpensesPercent, impostos: e.taxesPercent, comissao: e.commissionPercent,
  });
}

const totaisDoPercentualAoGravar = (input: CreateBudgetInput, meses: number) =>
  calculateSuccessFeeTotals(
    input.roles, input.materials || [], input.suppliers || [], meses, input.successFeePercent ?? 0,
    input.expectedRevenue12m ?? input.estimatedBase ?? 0, input.plannedCosts ?? 0,
  );

/**
 * Os totais gravados pelo service, para os formulários fora do markup; nulo para os que usam o markup.
 * O percentual grava como sempre gravou (sem despesas no cálculo); a cobrança por hora grava a receita do piso.
 */
export function totaisAoGravarForaDoMarkup(input: CreateBudgetInput, meses: number): BudgetCalculation | null {
  const materiais = input.materials || [];
  const fornecedores = input.suppliers || [];
  if (input.billingType === 'success_fee') return totaisDoPercentualAoGravar(input, meses);
  if (!eCobrancaPorHora(input.billingType)) return null;
  return calcularCobrancaPorHora({
    cargos: input.roles, materiais, fornecedores, meses,
    administrativas: input.adminExpensesPercent, impostos: input.taxesPercent, comissao: input.commissionPercent,
  });
}
