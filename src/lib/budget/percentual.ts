import type { BudgetCalculation } from '@/types/budget';
import { FORMULARIOS_SEM_MARGEM } from './comissaoPorIndicacao.constants';

/**
 * Percentual no orçamento (US-0060): receita cheia (benefício × percentual) e ponderada pela chance
 * padrão do serviço (catálogo). A margem da regra (mínimo da configuração) é a da ponderada. No modelo
 * "Escopo fixo + Percentual", o fixo sai do markup e o percentual vem por cima: a margem é a do
 * conjunto. Sem chance no catálogo, a ponderada é a cheia.
 */

export interface Despesas {
  /** Percentuais sobre a receita: despesas administrativas e impostos. */
  administrativas: number;
  impostos: number;
}

export interface ResultadoDoPercentual {
  cheia: number;
  ponderada: number;
  /** Lucro sobre a ponderada, depois dos custos e das despesas sobre ela. */
  margem: number;
  margemPercent: number;
}

const fatorDaChance = (chance: number | null | undefined) => (chance == null ? 1 : chance / 100);
const sobra = (despesas: Despesas) => 1 - (despesas.administrativas + despesas.impostos) / 100;

export function ponderarPercentual(cheia: number, chance: number | null | undefined, custos: number, despesas: Despesas): ResultadoDoPercentual {
  const ponderada = cheia * fatorDaChance(chance);
  const margem = ponderada * sobra(despesas) - custos;
  return { cheia, ponderada, margem, margemPercent: ponderada > 0 ? (margem / ponderada) * 100 : 0 };
}

/** Fixo pelo markup + percentual ponderado por cima: a margem do conjunto, sobre fixo + ponderada. */
export function margemDoConjunto(fixo: BudgetCalculation, percentualCheio: number, chance: number | null | undefined, despesas: Despesas) {
  const ponderada = percentualCheio * fatorDaChance(chance);
  const margemDoFixo = fixo.finalTotal - fixo.totalCost - fixo.taxes - fixo.adminExpenses - fixo.commission;
  const receita = fixo.finalTotal + ponderada;
  const margem = margemDoFixo + ponderada * sobra(despesas);
  return { ponderada, receita, margem, margemPercent: receita > 0 ? (margem / receita) * 100 : 0 };
}

export interface EntradaDaRegra {
  formulario: string;
  calculo: BudgetCalculation;
  chance: number | null | undefined;
  /** Escopo fixo com o percentual por cima (modelo combinado). */
  comPercentual: boolean;
  percentualCheio: number;
  despesas: Despesas;
}

/**
 * A margem que a regra do mínimo confere (US-0060): no percentual, a da ponderada; no escopo fixo com
 * percentual, a do conjunto; no resto, a de hoje. Cortesia (sem receita) não tem regra: nulo.
 */
export function margemDaRegra(e: EntradaDaRegra): number | null {
  if (FORMULARIOS_SEM_MARGEM.includes(e.formulario)) return null;
  if (e.formulario === 'success_fee') return ponderarPercentual(e.calculo.finalTotal, e.chance, e.calculo.totalCost, e.despesas).margemPercent;
  if (e.comPercentual) return margemDoConjunto(e.calculo, e.percentualCheio, e.chance, e.despesas).margemPercent;
  return e.calculo.effectiveMarginPercent;
}

interface CamposDoPercentual {
  successFeePercent: number | null;
  expectedRevenue12m: number | null;
  plannedCosts: number | null;
}

const SEM_PERCENTUAL: CamposDoPercentual = { successFeePercent: null, expectedRevenue12m: null, plannedCosts: null };

/**
 * O que o orçamento grava do percentual: no percentual puro, tudo; no combinado, percentual e base.
 * Sem percentual no modelo, os campos vão nulos (como na indicação): o update só escreve o que vem, e o
 * percentual de antes ficaria gravado.
 */
export function camposDoPercentual(formulario: string, comPercentual: boolean, v: { [K in keyof CamposDoPercentual]: number }): CamposDoPercentual {
  if (formulario === 'success_fee') return v;
  if (comPercentual) return { ...SEM_PERCENTUAL, successFeePercent: v.successFeePercent, expectedRevenue12m: v.expectedRevenue12m };
  return SEM_PERCENTUAL;
}

/** No orçamento gravado de escopo fixo, o percentual adicional e a base sobre a qual ele incide. */
export function percentualAdicionalGravado(o: { billing_type?: string | null; success_fee_percent?: number | null; expected_revenue_12m?: number | null }) {
  if (o.billing_type !== 'fixed_scope') return { percentual: null, base: null };
  return { percentual: o.success_fee_percent ?? null, base: o.expected_revenue_12m ?? null };
}
