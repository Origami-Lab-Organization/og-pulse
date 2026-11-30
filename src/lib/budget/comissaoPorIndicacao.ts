import { truncateToCents } from '@/lib/formatters';
import type { BudgetCalculation } from '@/types/budget';
import type { DadosDaIndicacao } from '@/types/comissaoPorIndicacao';
import { COMISSAO_POR_INDICACAO } from './comissaoPorIndicacao.constants';

/**
 * Comissão por indicação (US-0062): a Origami recebe um percentual do que o parceiro cobra sobre o
 * pleito. Só a receita cheia, sem chance, equipe, custos nem margem.
 */

export const eComissaoPorIndicacao = (formulario: string | null | undefined): boolean => formulario === COMISSAO_POR_INDICACAO;

export const INDICACAO_VAZIA: DadosDaIndicacao = {
  empresaAtendidaId: null, valorDoPleito: 0, percentualDoParceiro: 0, percentualDaOrigami: 0,
};

/** Pleito × percentual do parceiro × percentual da Origami, truncado no centavo (ADR-0011). */
export const receitaDaIndicacao = (d: DadosDaIndicacao): number =>
  truncateToCents(d.valorDoPleito * (d.percentualDoParceiro / 100) * (d.percentualDaOrigami / 100));

/** O cálculo no formato de todo orçamento: só a receita, sem custo nem margem. */
export function calcularComissaoPorIndicacao(d: DadosDaIndicacao): BudgetCalculation {
  const receita = receitaDaIndicacao(d);
  return {
    laborCost: 0, suppliersTotal: 0, materialsTotal: 0, totalCost: 0, taxes: 0, adminExpenses: 0, commission: 0,
    netMargin: receita, sellingPrice: receita, discount: 0, finalTotal: receita, effectiveMarginPercent: 100,
  };
}

/** Falta a empresa atendida ou algum dos valores. */
export function indicacaoIncompleta(formulario: string, d: DadosDaIndicacao): boolean {
  if (!eComissaoPorIndicacao(formulario)) return false;
  return !d.empresaAtendidaId || receitaDaIndicacao(d) <= 0;
}

/** Na indicação, o orçamento vai só com os dados dela; fora, os campos vão vazios. */
export function camposDaIndicacao(formulario: string, d: DadosDaIndicacao) {
  if (!eComissaoPorIndicacao(formulario)) {
    return { empresaAtendidaId: null, valorDoPleito: null, percentualDoParceiro: null, percentualDaOrigami: null };
  }
  return { ...d, roles: [], materials: [], suppliers: [], comissoes: [] };
}

/** Os dados gravados no orçamento. */
export const indicacaoGravada = (b: {
  empresa_atendida_id?: string | null; valor_do_pleito?: number | null; percentual_do_parceiro?: number | null; percentual_da_origami?: number | null;
}): DadosDaIndicacao => ({
  empresaAtendidaId: b.empresa_atendida_id ?? null,
  valorDoPleito: Number(b.valor_do_pleito ?? 0),
  percentualDoParceiro: Number(b.percentual_do_parceiro ?? 0),
  percentualDaOrigami: Number(b.percentual_da_origami ?? 0),
});

const definido = (v: unknown) => v !== undefined;

/** As colunas ao gravar; nada quando a entrada não traz os campos. */
export function colunasDaIndicacao(input: {
  empresaAtendidaId?: string | null; valorDoPleito?: number | null; percentualDoParceiro?: number | null; percentualDaOrigami?: number | null;
}) {
  if (!definido(input.empresaAtendidaId)) return {};
  return {
    empresa_atendida_id: input.empresaAtendidaId,
    valor_do_pleito: input.valorDoPleito,
    percentual_do_parceiro: input.percentualDoParceiro,
    percentual_da_origami: input.percentualDaOrigami,
  };
}
