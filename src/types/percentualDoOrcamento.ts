import type { Despesas } from '@/lib/budget/percentual';
import type { BudgetCalculation } from '@/types/budget';

/** Contratos do percentual no orçamento (US-0060). */

export interface PropsDaReceitaPonderada {
  cheia: number;
  chance: number | null;
  custos: number;
  despesas: Despesas;
  minimo: number;
}

export interface PropsDoPercentualAdicional {
  /** Só no modelo "Escopo fixo + Percentual". */
  ativo: boolean;
  percentual: number;
  base: number;
  onPercentual: (v: number) => void;
  onBase: (v: number) => void;
  chance: number | null;
  calculo: BudgetCalculation;
  despesas: Despesas;
  minimo: number;
}

/** Os campos do orçamento gravado que o detalhe do percentual lê. */
export interface OrcamentoDoPercentual {
  billing_type?: string | null;
  success_fee_percent?: number | null;
  expected_revenue_12m?: number | null;
  service_id?: string | null;
}

export interface PropsDoPercentualNoDetalhe {
  orcamento: OrcamentoDoPercentual;
}
