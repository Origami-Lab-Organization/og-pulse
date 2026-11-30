import type { BillingType } from '@/types/service';
import type { FormaQualquer } from '@/types/serviceRevenueModel';

/**
 * Que formulário cada forma de receita abre no orçamento (US-0058, 30/11/2026): o modelo de receita
 * decide, no lugar do antigo "Tipo de orçamento". Só as formas que já têm formulário; cobrança por
 * hora, comissão por indicação e os modelos combinados entram com as US-0059 a US-0062.
 */
export const FORMULARIO_DA_FORMA: Readonly<Partial<Record<FormaQualquer, BillingType>>> = {
  fixed: 'fixed_scope',
  success_fee: 'success_fee',
  courtesy: 'no_revenue',
};
