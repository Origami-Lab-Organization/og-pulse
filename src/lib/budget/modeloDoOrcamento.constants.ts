import type { BillingType } from '@/types/service';
import type { FormaQualquer } from '@/types/serviceRevenueModel';

/**
 * Que formulário cada forma de receita abre no orçamento (US-0058, 30/11/2026): o modelo de receita
 * decide, no lugar do antigo "Tipo de orçamento". Só as formas que já têm formulário; a cobrança por
 * hora entrou com a US-0061 e a comissão por indicação com a US-0062.
 */
export const FORMULARIO_DA_FORMA: Readonly<Partial<Record<FormaQualquer, BillingType>>> = {
  fixed: 'fixed_scope',
  success_fee: 'success_fee',
  courtesy: 'no_revenue',
  hourly: 'hourly',
  indication: 'indication',
};

/** Modelos combinados que já têm formulário (US-0060): escopo fixo pelo markup, com o percentual por cima. */
export const COMBINADOS_COM_FORMULARIO: ReadonlyArray<{ formas: readonly FormaQualquer[]; formulario: BillingType }> = [
  { formas: ['fixed', 'success_fee'], formulario: 'fixed_scope' },
];
