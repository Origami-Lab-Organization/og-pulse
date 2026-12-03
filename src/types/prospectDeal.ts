import type { BudgetStatus } from '@/types/budget';

/** Orçamento vinculado ao contato (`budgets.prospect_id`, 29/09/2026). */
export interface ProspectBudgetLite {
  id: string;
  budget_number: string;
  title: string;
  final_total: number;
  status: BudgetStatus;
  /** Versão comercial (US-0058). */
  versao: number;
  valid_until: string | null;
  /** Quando foi enviado ao cliente (US-0058); o Ganho aceita o Enviado mais recente (US-0092). */
  enviado_em?: string | null;
}

/** Projeto criado a partir do Ganho do contato (`projects.prospect_id`). */
export interface ProspectProjectLite {
  id: string;
  name: string;
  status: string;
}
