import type { BudgetCalculation, BudgetWithDetails } from '@/types/budget';

/** O que o recharts passa ao rótulo de cada fatia. */
export interface RotuloDaFatia {
  cx: number;
  cy: number;
  midAngle: number;
  innerRadius: number;
  outerRadius: number;
  percent: number;
}

export interface BudgetCostBreakdownChartProps {
  budget: BudgetWithDetails;
  calculation: BudgetCalculation;
  /** US-0063: o que as comissões pagas somam ao custo (fora da linha de materiais). */
  custoDasComissoes?: number;
}
