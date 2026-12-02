import { BillingType } from './service';
import { ESTILO_DO_ESTADO, ROTULO_DO_ESTADO } from '@/lib/budget/estadoDoOrcamento.constants';
import { estadoDoOrcamento } from '@/lib/budget/estadoDoOrcamento';
import type { CategoriaDoCusto, ComissaoPaga } from '@/types/custosDoOrcamento';

// Estados do orçamento: os de antes da US-0058 (proposal, negotiation, active) até o de-para.
export type BudgetStatus = 'proposal' | 'negotiation' | 'active' | 'draft' | 'sent' | 'approved' | 'rejected' | 'expired';


export interface BudgetDB {
  id: string;
  tenant_id: string;
  budget_number: string;
  title: string;
  status: BudgetStatus;
  valid_until: string | null;
  client_id: string | null;
  lead_name: string | null;
  lead_contact: string | null;
  start_date: string;
  duration_months: number;
  admin_expenses_percent: number;
  taxes_percent: number;
  commission_percent: number;
  net_margin_percent: number;
  discount_value: number;
  subtotal: number;
  total_with_fees: number;
  final_total: number;
  monthly_value?: number | null;
  is_recurring: boolean;
  billing_type?: string | null;
  success_fee_percent?: number | null;
  expected_revenue_12m?: number | null;
  planned_costs?: number | null;
  success_fee_type?: 'pontual' | 'continuo' | null;
  project_start_date: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  margin_override_pending?: boolean;
  is_template: boolean;
  template_for_service_id: string | null;
  /** US-0061: o combinado ao bater o teto de horas (cobrança por hora). */
  ao_bater_o_teto?: string | null;
  /** A Oportunidade do orçamento (desde 29/09/2026). */
  prospect_id?: string | null;
  /** US-0062: comissão por indicação. */
  empresa_atendida_id?: string | null;
  valor_do_pleito?: number | null;
  percentual_do_parceiro?: number | null;
  percentual_da_origami?: number | null;
}

export interface BudgetRoleDB {
  id: string;
  budget_id: string;
  role_rate_id: string | null;
  role_name: string;
  seniority: string;
  hourly_rate: number;
  /** US-0061/US-0076: o preço da hora enviado ao cliente (Custo da Hora com markup, menos o desconto). */
  tarifa?: number | null;
  /** US-0076: desconto em reais no preço da hora. */
  desconto_hora?: number | null;
  /** US-0061: piso e teto de horas por mês do cargo. */
  piso_horas_mes?: number | null;
  teto_horas_mes?: number | null;
  created_at: string;
}

export interface BudgetRoleMonthDB {
  id: string;
  budget_role_id: string;
  month_number: number;
  hours: number;
}

export interface BudgetMaterialDB {
  id: string;
  budget_id: string;
  description: string;
  value: number;
  /** US-0063: material, viagem ou outros. */
  categoria?: CategoriaDoCusto;
  created_at: string;
}

export interface BudgetSupplierDB {
  id: string;
  budget_id: string;
  name: string;
  description: string | null;
  monthly_value: number;
  created_at: string;
}

export interface BudgetWithDetails extends BudgetDB {
  client?: {
    id: string;
    company_name: string;
    trading_name: string | null;
  } | null;
  roles: BudgetRoleWithMonths[];
  materials: BudgetMaterialDB[];
  suppliers: BudgetSupplierDB[];
}

export interface BudgetRoleWithMonths extends BudgetRoleDB {
  months: BudgetRoleMonthDB[];
}

// Form types for creating/updating budgets
export interface BudgetMaterialInput {
  tempId: string;
  description: string;
  value: number;
  /** US-0063: material, viagem ou outros; ausente = material. */
  categoria?: CategoriaDoCusto;
}

export interface BudgetSupplierInput {
  tempId: string;
  name: string;
  description: string;
  monthlyValue: number;
}

export interface BudgetRoleInput {
  tempId: string;
  roleRateId: string;
  roleName: string;
  seniority: string;
  hourlyRate: number;
  months: { monthNumber: number; hours: number }[];
  /** US-0061/US-0076 (cobrança por hora): o preço da hora enviado, calculado ao gravar. */
  tarifa?: number | null;
  /** US-0076: desconto em reais no preço da hora do cargo. */
  descontoHora?: number | null;
  pisoHorasMes?: number | null;
  tetoHorasMes?: number | null;
}

export interface CreateBudgetInput {
  title: string;
  /**
   * US-0058: a Oportunidade (qualificada ou Ganho) de que o orçamento nasce. Obrigatória fora do
   * modelo de serviço: o gatilho `budgets_nasce_na_oportunidade` (20261202230000) recusa o insert
   * sem ela. Não muda depois de criado.
   */
  prospectId?: string | null;
  /** US-0058: serviço e modelo de receita do catálogo. */
  serviceId?: string | null;
  revenueModelId?: string | null;
  /** US-0059: parcelas iguais do escopo fixo. */
  parcelas?: number | null;
  /** US-0061: o combinado ao bater o teto de horas (cobrança por hora). */
  aoBaterOTeto?: string | null;
  /** US-0062 (comissão por indicação): a empresa atendida, o pleito e os percentuais. */
  empresaAtendidaId?: string | null;
  valorDoPleito?: number | null;
  percentualDoParceiro?: number | null;
  percentualDaOrigami?: number | null;
  /** US-0063: comissões pagas; ausente = não mexe nas gravadas. */
  comissoes?: ComissaoPaga[];
  validUntil?: string;
  clientId?: string;
  leadName?: string;
  leadContact?: string;
  startDate: string;
  durationMonths: number;
  adminExpensesPercent: number;
  taxesPercent: number;
  commissionPercent: number;
  netMarginPercent: number;
  discountValue: number;
  notes?: string;
  roles: BudgetRoleInput[];
  materials: BudgetMaterialInput[];
  suppliers: BudgetSupplierInput[];
  projectStartDate?: string;
  marginOverrideApproved?: boolean;
  marginOverridePending?: boolean;
  billingType?: BillingType;
  successFeePercent?: number | null;
  estimatedBase?: number;
  expectedRevenue12m?: number | null;
  plannedCosts?: number | null;
  successFeeType?: 'pontual' | 'continuo';
  monthlyValue?: number;
  isRecurring?: boolean;
}

export interface UpdateBudgetInput extends Partial<Omit<CreateBudgetInput, 'prospectId'>> {
  status?: BudgetStatus;
}

// Calculation helpers
export interface BudgetCalculation {
  laborCost: number;
  suppliersTotal: number;
  materialsTotal: number;
  totalCost: number;
  taxes: number;
  adminExpenses: number;
  commission: number;
  netMargin: number;
  sellingPrice: number;
  discount: number;
  finalTotal: number;
  effectiveMarginPercent: number;
}

export interface RecurringCalculation extends BudgetCalculation {
  monthlyCost: number;
  monthlySellingPrice: number;
  monthlyFinalPrice: number;
  contractTotal: number;
}

export interface SuccessFeeCalculation extends BudgetCalculation {
  successFeePercent: number;
  estimatedBase: number;
  estimatedRevenue: number;
  estimatedMargin: number;
  estimatedMarginPercent: number;
  plannedCosts: number;
}

/**
 * Calcula os totais do orçamento usando fórmula de markup divisor.
 * Preço de Venda = Custo Total / (1 - soma_percentuais)
 */
export function calculateBudgetTotals(
  roles: BudgetRoleInput[],
  materials: BudgetMaterialInput[],
  suppliers: BudgetSupplierInput[],
  durationMonths: number,
  adminExpensesPercent: number,
  taxesPercent: number,
  commissionPercent: number,
  netMarginPercent: number,
  discountValue: number
): BudgetCalculation {
  // Calculate labor cost from all roles and their hours
  const laborCost = roles.reduce((acc, role) => {
    const roleHours = role.months.reduce((h, m) => h + m.hours, 0);
    return acc + roleHours * role.hourlyRate;
  }, 0);

  // Calculate suppliers total (monthly value * duration)
  const suppliersTotal = suppliers.reduce((acc, s) => acc + (s.monthlyValue || 0) * durationMonths, 0);

  // Calculate materials total
  const materialsTotal = materials.reduce((acc, m) => acc + (m.value || 0), 0);

  // Total cost
  const totalCost = laborCost + suppliersTotal + materialsTotal;

  // Sum of all percentage fees
  const totalPercentages = (taxesPercent + adminExpensesPercent + commissionPercent + netMarginPercent) / 100;

  // Markup formula: Selling Price = Cost / (1 - sum_percentages)
  const markupDivisor = 1 - totalPercentages;
  const sellingPrice = markupDivisor > 0 ? totalCost / markupDivisor : totalCost;

  // Calculate each component based on selling price
  const taxes = sellingPrice * (taxesPercent / 100);
  const adminExpenses = sellingPrice * (adminExpensesPercent / 100);
  const commission = sellingPrice * (commissionPercent / 100);
  const netMargin = sellingPrice * (netMarginPercent / 100);

  // Discount is now an absolute value in BRL
  const discount = discountValue;
  const finalTotal = sellingPrice - discount;

  // Effective margin after discount
  const effectiveMarginPercent = finalTotal > 0
    ? ((finalTotal - totalCost - taxes - adminExpenses - commission) / finalTotal) * 100
    : 0;

  return {
    laborCost,
    suppliersTotal,
    materialsTotal,
    totalCost,
    taxes,
    adminExpenses,
    commission,
    netMargin,
    sellingPrice,
    discount,
    finalTotal,
    effectiveMarginPercent,
  };
}

/**
 * Calcula os totais de um orçamento de receita recorrente.
 * Tudo é calculado em base mensal; os valores totais são projeções do contrato.
 */
export function calculateRecurringTotals(
  roles: BudgetRoleInput[],
  materials: BudgetMaterialInput[],
  suppliers: BudgetSupplierInput[],
  durationMonths: number,
  adminExpensesPercent: number,
  taxesPercent: number,
  commissionPercent: number,
  netMarginPercent: number,
  monthlyDiscountValue: number
): RecurringCalculation {
  const laborCost = roles.reduce((acc, role) => {
    const roleHours = role.months.reduce((h, m) => h + m.hours, 0);
    return acc + roleHours * role.hourlyRate;
  }, 0);

  const monthlyLaborCost = durationMonths > 0 ? laborCost / durationMonths : 0;
  const monthlySuppliersCost = suppliers.reduce((acc, s) => acc + (s.monthlyValue || 0), 0);
  const materialsTotal = materials.reduce((acc, m) => acc + (m.value || 0), 0);
  const monthlyMaterialsCost = durationMonths > 0 ? materialsTotal / durationMonths : 0;

  const monthlyCost = monthlyLaborCost + monthlySuppliersCost + monthlyMaterialsCost;

  const totalPercentages = (taxesPercent + adminExpensesPercent + commissionPercent + netMarginPercent) / 100;
  const markupDivisor = 1 - totalPercentages;
  const monthlySellingPrice = markupDivisor > 0 ? monthlyCost / markupDivisor : monthlyCost;

  const taxes = monthlySellingPrice * (taxesPercent / 100);
  const adminExpenses = monthlySellingPrice * (adminExpensesPercent / 100);
  const commission = monthlySellingPrice * (commissionPercent / 100);
  const netMargin = monthlySellingPrice * (netMarginPercent / 100);

  const monthlyFinalPrice = monthlySellingPrice - monthlyDiscountValue;
  const contractTotal = monthlyFinalPrice * durationMonths;

  const effectiveMarginPercent = monthlyFinalPrice > 0
    ? ((monthlyFinalPrice - monthlyCost - taxes - adminExpenses - commission) / monthlyFinalPrice) * 100
    : 0;

  return {
    // BudgetCalculation compatibility (totals for DB persistence)
    laborCost,
    suppliersTotal: monthlySuppliersCost * durationMonths,
    materialsTotal,
    totalCost: monthlyCost * durationMonths,
    taxes: taxes * durationMonths,
    adminExpenses: adminExpenses * durationMonths,
    commission: commission * durationMonths,
    netMargin: netMargin * durationMonths,
    sellingPrice: monthlySellingPrice * durationMonths,
    discount: monthlyDiscountValue * durationMonths,
    finalTotal: contractTotal,
    effectiveMarginPercent,
    // Recurring-specific monthly values
    monthlyCost,
    monthlySellingPrice,
    monthlyFinalPrice,
    contractTotal,
  };
}

/**
 * Calcula os totais de um orçamento de taxa de sucesso.
 * A receita vem de um percentual sobre uma base estimada (resultado externo).
 * Não há markup sobre os custos da equipe de apoio.
 */
export function calculateSuccessFeeTotals(
  roles: BudgetRoleInput[],
  materials: BudgetMaterialInput[],
  suppliers: BudgetSupplierInput[],
  durationMonths: number,
  successFeePercent: number,
  estimatedBase: number,
  plannedCosts: number = 0,
  adminExpensesPercent: number = 0,
  taxesPercent: number = 0
): SuccessFeeCalculation {
  const laborCost = roles.reduce((acc, role) => {
    const roleHours = role.months.reduce((h, m) => h + m.hours, 0);
    return acc + roleHours * role.hourlyRate;
  }, 0);

  const suppliersTotal = suppliers.reduce((acc, s) => acc + (s.monthlyValue || 0) * durationMonths, 0);
  const materialsTotal = materials.reduce((acc, m) => acc + (m.value || 0), 0);
  const directCosts = laborCost + suppliersTotal + materialsTotal + plannedCosts;

  const estimatedRevenue = estimatedBase * (successFeePercent / 100);
  const adminExpenses = estimatedRevenue * (adminExpensesPercent / 100);
  const taxes = estimatedRevenue * (taxesPercent / 100);

  const estimatedMargin = estimatedRevenue - directCosts - adminExpenses - taxes;
  const estimatedMarginPercent = estimatedRevenue > 0
    ? (estimatedMargin / estimatedRevenue) * 100
    : 0;

  return {
    // BudgetCalculation compatibility
    laborCost,
    suppliersTotal,
    materialsTotal,
    totalCost: directCosts,
    taxes,
    adminExpenses,
    commission: 0,
    netMargin: estimatedMargin,
    sellingPrice: estimatedRevenue,
    discount: 0,
    finalTotal: estimatedRevenue,
    effectiveMarginPercent: estimatedMarginPercent,
    // SuccessFee-specific fields
    successFeePercent,
    estimatedBase,
    estimatedRevenue,
    estimatedMargin,
    estimatedMarginPercent,
    plannedCosts,
  };
}

/** Rótulo e cor do estado (US-0058), lendo os de antes do de-para como os novos. */
export function getBudgetStatusOption(status: BudgetStatus) {
  const estado = estadoDoOrcamento(status);
  return { value: estado, label: ROTULO_DO_ESTADO[estado] ?? status, color: ESTILO_DO_ESTADO[estado] ?? '' };
}
