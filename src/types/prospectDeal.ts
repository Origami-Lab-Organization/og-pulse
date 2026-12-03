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
  /** Quando foi enviado ao cliente (US-0058). */
  enviado_em?: string | null;
  /** Como a versão anterior terminou, na versão nova em Rascunho (US-0092: o aviso da Proposta). */
  estado_da_versao_anterior?: string | null;
  /** As condições que o Ganho mostra para a pessoa conferir (US-0092). */
  billing_type?: string | null;
  parcelas?: number | null;
  duration_months?: number | null;
  /** O serviço do orçamento (US-0058); o da Oportunidade desde a US-0091. Nulo nos antigos. */
  service_id?: string | null;
}

/** O bastante de cada orçamento para o aviso da Proposta no card do quadro (US-0092). */
export interface OrcamentoDoQuadro {
  prospect_id: string;
  status: string;
  estado_da_versao_anterior: string | null;
}

/** Projeto criado a partir do Ganho do contato (`projects.prospect_id`). */
export interface ProspectProjectLite {
  id: string;
  name: string;
  status: string;
}
