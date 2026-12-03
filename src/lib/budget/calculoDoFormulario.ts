import type { BudgetCalculation, BudgetRoleInput, BudgetWithDetails, CreateBudgetInput } from '@/types/budget';
import type { EntradaDoOrcamento, ResultadoDoOrcamento, TotaisGravados } from '@/types/calculoDoOrcamento';
import type { EntradaDoCalculo } from '@/types/cobrancaPorHora';
import type { ComissaoPagaDB } from '@/types/custosDoOrcamento';
import { calculateBudgetTotals, calculateRecurringTotals, calculateSuccessFeeTotals } from '@/types/budget';
import { calcularCobrancaPorHora, cargoDaHoraGravado } from './cobrancaPorHora';
import { calcularComissaoPorIndicacao, indicacaoGravada } from './comissaoPorIndicacao';
import { comissaoGravada, custoDasComissoes, materiaisDoCalculo, separarComissoes } from './custosDoOrcamento';

/**
 * A regra única do valor do orçamento (US-0059 a US-0063, US-0076). O formulário mostra, o service
 * grava (`final_total`) e a página do orçamento resume pelo mesmo `calcularOrcamento`: nenhuma tela
 * refaz a conta por conta própria.
 */

/** A cortesia (US-0059) tem custos e não tem receita: grava zero. */
export const CORTESIA = 'no_revenue';
const PERCENTUAL = 'success_fee';

/**
 * Os formulários que não saem do markup: o percentual (receita sobre o benefício), a cobrança por
 * hora (receita do piso, US-0061) e a comissão por indicação (só a receita, US-0062).
 */
const FORA_DO_MARKUP: Readonly<Record<string, (e: EntradaDoCalculo) => BudgetCalculation>> = {
  [PERCENTUAL]: (e) =>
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

/** No mensal, cada cargo repete as horas do 1º mês em todos os meses (o editor mostra uma coluna só). */
export const expandirMeses = (roles: readonly BudgetRoleInput[], meses: number): BudgetRoleInput[] =>
  roles.map((r) => ({
    ...r,
    months: Array.from({ length: meses }, (_, i) => ({ monthNumber: i + 1, hours: r.months[0]?.hours ?? 0 })),
  }));

/** Escopo fixo (e recorrente) pelo markup: preço = custo ÷ (1 − Σ%), menos o desconto. */
function calculoPeloMarkup(e: EntradaDoOrcamento): BudgetCalculation {
  const percentuais = [e.adminExpensesPercent, e.taxesPercent, e.commissionPercent, e.netMarginPercent] as const;
  if (!e.mensal) return calculateBudgetTotals(e.roles, e.materials, e.suppliers, e.durationMonths, ...percentuais, e.desconto);
  const descontoMensal = e.durationMonths > 0 ? e.desconto / e.durationMonths : 0;
  return calculateRecurringTotals(expandirMeses(e.roles, e.durationMonths), e.materials, e.suppliers, e.durationMonths, ...percentuais, descontoMensal);
}

/** A receita cheia do percentual (benefício × percentual), base das comissões do percentual. */
const receitaCheiaDoPercentual = (e: EntradaDoOrcamento): number => e.expectedRevenue12m * (e.successFeePercent / 100);

/**
 * O cálculo do orçamento, igual para todos os formulários: as comissões pagas entram no custo
 * (US-0063), o formulário fora do markup usa a regra dele e o resto sai do markup. O custo das
 * comissões volta separado da linha de materiais.
 */
export function calcularOrcamento(e: EntradaDoOrcamento): ResultadoDoOrcamento {
  const custo = custoDasComissoes(e.formulario, e.comissoes, receitaCheiaDoPercentual(e));
  const comCusto: EntradaDoOrcamento = { ...e, materials: materiaisDoCalculo(e.materials, custo) };
  const bruto = calculoForaDoMarkup(comCusto) ?? calculoPeloMarkup(comCusto);
  return { calculo: separarComissoes(bruto, custo), custoDasComissoes: custo };
}

/** O que vale como gravado: a cortesia fica com os custos e sem receita. */
export function comoGravado(calculo: BudgetCalculation, formulario: string | null | undefined): BudgetCalculation {
  if (formulario !== CORTESIA) return calculo;
  return { ...calculo, taxes: 0, adminExpenses: 0, commission: 0, netMargin: 0, sellingPrice: 0, discount: 0, finalTotal: 0, effectiveMarginPercent: 0 };
}

/** As colunas de totais gravadas em `budgets`. */
export function totaisGravados(calculo: BudgetCalculation, formulario: string | null | undefined): TotaisGravados {
  const gravado = comoGravado(calculo, formulario);
  return { subtotal: gravado.laborCost, total_with_fees: gravado.sellingPrice, final_total: gravado.finalTotal };
}

const percentuaisDoInput = (input: CreateBudgetInput) => ({
  adminExpensesPercent: input.adminExpensesPercent,
  taxesPercent: input.taxesPercent,
  commissionPercent: input.commissionPercent,
  netMarginPercent: input.netMarginPercent,
});

const percentualDoInput = (input: CreateBudgetInput) => ({
  successFeePercent: input.successFeePercent ?? 0,
  expectedRevenue12m: input.expectedRevenue12m ?? input.estimatedBase ?? 0,
  plannedCosts: input.plannedCosts ?? 0,
});

/** A entrada do cálculo a partir do que o formulário manda gravar. */
export const entradaDoInput = (input: CreateBudgetInput, meses: number): EntradaDoOrcamento => ({
  formulario: input.billingType ?? '',
  mensal: !!input.isRecurring,
  roles: input.roles,
  materials: input.materials ?? [],
  suppliers: input.suppliers ?? [],
  comissoes: input.comissoes ?? [],
  durationMonths: meses,
  desconto: input.discountValue ?? 0,
  ...percentuaisDoInput(input),
  ...percentualDoInput(input),
  indicacao: indicacaoGravada({
    empresa_atendida_id: input.empresaAtendidaId, valor_do_pleito: input.valorDoPleito,
    percentual_do_parceiro: input.percentualDoParceiro, percentual_da_origami: input.percentualDaOrigami,
  }),
});

const cargosGravados = (budget: BudgetWithDetails): BudgetRoleInput[] =>
  budget.roles.map((r) => ({
    tempId: r.id,
    roleRateId: r.role_rate_id ?? '',
    roleName: r.role_name,
    seniority: r.seniority,
    hourlyRate: r.hourly_rate,
    ...cargoDaHoraGravado(r),
    months: r.months.map((m) => ({ monthNumber: m.month_number, hours: m.hours })),
  }));

/** Os custos gravados como o formulário os edita, com a categoria (material, viagem ou outros). */
export const custosGravados = (budget: Pick<BudgetWithDetails, 'materials' | 'suppliers'>) => ({
  materials: (budget.materials ?? []).map((m) => ({ tempId: m.id, description: m.description, value: m.value, categoria: m.categoria })),
  suppliers: (budget.suppliers ?? []).map((s) => ({ tempId: s.id, name: s.name, description: s.description ?? '', monthlyValue: s.monthly_value })),
});

const percentualGravado = (budget: BudgetWithDetails) => ({
  successFeePercent: Number(budget.success_fee_percent ?? 0),
  expectedRevenue12m: Number(budget.expected_revenue_12m ?? 0),
  plannedCosts: Number(budget.planned_costs ?? 0),
});

/** A entrada do cálculo a partir do orçamento gravado e das comissões pagas dele. */
export const entradaDoOrcamentoGravado = (budget: BudgetWithDetails, comissoes: readonly ComissaoPagaDB[]): EntradaDoOrcamento => ({
  formulario: budget.billing_type ?? '',
  mensal: !!budget.is_recurring,
  roles: cargosGravados(budget),
  ...custosGravados(budget),
  comissoes: comissoes.map(comissaoGravada),
  durationMonths: budget.duration_months,
  desconto: Number(budget.discount_value ?? 0),
  adminExpensesPercent: budget.admin_expenses_percent,
  taxesPercent: budget.taxes_percent,
  commissionPercent: budget.commission_percent,
  netMarginPercent: Number(budget.net_margin_percent ?? 0),
  ...percentualGravado(budget),
  indicacao: indicacaoGravada(budget),
});

/** O resumo da página do orçamento: a mesma regra do formulário, como gravada. */
export function resumoDoOrcamento(budget: BudgetWithDetails, comissoes: readonly ComissaoPagaDB[]): ResultadoDoOrcamento {
  const { calculo, custoDasComissoes: custo } = calcularOrcamento(entradaDoOrcamentoGravado(budget, comissoes));
  return { calculo: comoGravado(calculo, budget.billing_type), custoDasComissoes: custo };
}
