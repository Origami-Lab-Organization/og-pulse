import type { BudgetCalculation, BudgetMaterialInput } from '@/types/budget';
import type { EntradaDoCalculo } from '@/types/cobrancaPorHora';
import type { ComissaoPaga } from '@/types/custosDoOrcamento';

/**
 * Tudo o que o cálculo do orçamento lê, em qualquer formulário (escopo fixo, recorrente, percentual,
 * cobrança por hora, indicação e cortesia). O formulário, o service (ao gravar) e a página do
 * orçamento montam esta entrada e chamam a mesma regra (`calcularOrcamento`).
 */
export interface EntradaDoOrcamento extends EntradaDoCalculo {
  /** Os custos pontuais do orçamento (materiais, viagem e outros), sem o custo das comissões. */
  materials: BudgetMaterialInput[];
  /** US-0063: comissões pagas; as em valor (e, no percentual, todas) entram no custo. */
  comissoes: readonly ComissaoPaga[];
  /** Recorrente ou cortesia contínua: o markup é mensal, e os cargos repetem as horas do 1º mês. */
  mensal: boolean;
  /** Desconto em reais sobre o contrato inteiro (no mensal, o total dos meses). */
  desconto: number;
}

export interface ResultadoDoOrcamento {
  /** O cálculo, com o custo das comissões fora da linha de materiais (ele continua no custo total). */
  calculo: BudgetCalculation;
  /** O que as comissões pagas somam ao custo. */
  custoDasComissoes: number;
}

/** As colunas de totais que o orçamento grava. */
export interface TotaisGravados {
  subtotal: number;
  total_with_fees: number;
  final_total: number;
}
