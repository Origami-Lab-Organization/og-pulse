import type { BudgetCalculation, BudgetRoleInput } from '@/types/budget';
import { calculateBudgetTotals } from '@/types/budget';
import type { AoBaterOTeto, CargoDaHora, EntradaDaCobrancaPorHora } from '@/types/cobrancaPorHora';
import { AO_BATER_O_TETO, COBRANCA_POR_HORA } from './cobrancaPorHora.constants';

/**
 * Cobrança por hora (US-0061): cada cargo tem a tarifa negociada (vazia = a da Tabela de preços), o
 * piso e o teto de horas por mês. A receita do orçamento é só a do piso, a garantida: horas do piso ×
 * tarifa, por cargo e mês. O custo é o de todo orçamento (equipe, fornecedores e materiais).
 */

export const eCobrancaPorHora = (formulario: string | null | undefined): boolean => formulario === COBRANCA_POR_HORA;

/** A tarifa cobrada do cliente: a negociada ou, sem ela, a da Tabela de preços. */
export const tarifaDoCargo = (cargo: CargoDaHora): number => cargo.tarifa ?? cargo.hourlyRate;

/** Receita garantida de um mês: soma, por cargo, das horas do piso × tarifa. */
export const receitaMensalDoPiso = (cargos: readonly CargoDaHora[]): number =>
  cargos.reduce((soma, c) => soma + (c.pisoHorasMes ?? 0) * tarifaDoCargo(c), 0);

/** O piso não pode passar do teto (o banco recusa). */
export const pisoAcimaDoTeto = (cargo: CargoDaHora): boolean =>
  cargo.pisoHorasMes != null && cargo.tetoHorasMes != null && cargo.pisoHorasMes > cargo.tetoHorasMes;

/**
 * O cálculo no formato de todo orçamento: `finalTotal` é a receita do piso no período e
 * `effectiveMarginPercent` a margem líquida sobre ela (para a margem mínima e a aprovação).
 */
export function calcularCobrancaPorHora(e: EntradaDaCobrancaPorHora): BudgetCalculation {
  const custos = calculateBudgetTotals(e.cargos, e.materiais, e.fornecedores, e.meses, 0, 0, 0, 0, 0);
  const receita = receitaMensalDoPiso(e.cargos) * e.meses;
  const taxes = receita * (e.impostos / 100);
  const adminExpenses = receita * (e.administrativas / 100);
  const commission = receita * (e.comissao / 100);
  const netMargin = receita - custos.totalCost - taxes - adminExpenses - commission;
  return {
    ...custos,
    taxes,
    adminExpenses,
    commission,
    netMargin,
    sellingPrice: receita,
    discount: 0,
    finalTotal: receita,
    effectiveMarginPercent: receita > 0 ? (netMargin / receita) * 100 : 0,
  };
}

/** Falta escolher o combinado do teto ou há cargo com piso acima do teto. */
export function cobrancaPorHoraIncompleta(formulario: string, cargos: readonly CargoDaHora[], aoBater: AoBaterOTeto | null): boolean {
  if (!eCobrancaPorHora(formulario)) return false;
  return aoBater == null || cargos.some(pisoAcimaDoTeto);
}

/** Os campos da cobrança por hora de um cargo gravado. */
export const cargoDaHoraGravado = (r: { tarifa?: number | null; piso_horas_mes?: number | null; teto_horas_mes?: number | null }) => ({
  tarifa: r.tarifa ?? null,
  pisoHorasMes: r.piso_horas_mes ?? null,
  tetoHorasMes: r.teto_horas_mes ?? null,
});

/** As colunas da cobrança por hora ao gravar um cargo. */
export const colunasDaHora = (c: Pick<BudgetRoleInput, 'tarifa' | 'pisoHorasMes' | 'tetoHorasMes'>) => ({
  tarifa: c.tarifa ?? null,
  piso_horas_mes: c.pisoHorasMes ?? null,
  teto_horas_mes: c.tetoHorasMes ?? null,
});

/** Fora da cobrança por hora, os cargos vão sem tarifa, piso e teto, e sem o combinado do teto. */
export function camposDaCobrancaPorHora(formulario: string, cargos: BudgetRoleInput[], aoBater: AoBaterOTeto | null) {
  if (eCobrancaPorHora(formulario)) return { roles: cargos, aoBaterOTeto: aoBater };
  return {
    roles: cargos.map((c) => ({ ...c, tarifa: null, pisoHorasMes: null, tetoHorasMes: null })),
    aoBaterOTeto: null,
  };
}

const VALORES = Object.values(AO_BATER_O_TETO) as string[];

/** O combinado gravado, ou nulo quando não há (ou não é um valor conhecido). */
export const aoBaterOTetoGravado = (valor: string | null | undefined): AoBaterOTeto | null =>
  valor && VALORES.includes(valor) ? (valor as AoBaterOTeto) : null;

/** Horas digitadas: vazio = não informado; negativo vira zero. */
export const horasDigitadas = (texto: string): number | null => (texto.trim() === '' ? null : Math.max(0, Number(texto) || 0));

/** Cargo: "Dev (Pleno)", com a senioridade pelo rótulo da Tabela de preços. */
export const nomeDoCargo = (nome: string, senioridade: string, opcoes: ReadonlyArray<{ value: string; label: string }>): string =>
  `${nome} (${opcoes.find((o) => o.value === senioridade)?.label ?? senioridade})`;

/** A coluna do combinado do teto ao gravar o orçamento; nada quando a entrada não traz o campo. */
export const colunaDoTeto = (input: { aoBaterOTeto?: string | null }) =>
  input.aoBaterOTeto === undefined ? {} : { ao_bater_o_teto: input.aoBaterOTeto };

/** Salvar fica bloqueado com margem abaixo do mínimo sem a confirmação do admin, ou com a cobrança por hora incompleta. */
export function salvarBloqueado(e: {
  abaixo: boolean; isAdmin: boolean; confirmado: boolean; formulario: string; cargos: readonly CargoDaHora[]; aoBater: AoBaterOTeto | null;
}): boolean {
  if (e.abaixo && e.isAdmin && !e.confirmado) return true;
  return cobrancaPorHoraIncompleta(e.formulario, e.cargos, e.aoBater);
}
