import type { BudgetCalculation, BudgetMaterialInput, BudgetRoleInput } from '@/types/budget';
import type { AoBaterOTeto, CargoDaHora, EntradaDaCobrancaPorHora, PercentuaisDoMarkup } from '@/types/cobrancaPorHora';
import { AO_BATER_O_TETO, COBRANCA_POR_HORA } from './cobrancaPorHora.constants';
import { soAsComissoes } from './custosDoOrcamento';

/**
 * Cobrança por hora (US-0061, revista na US-0076): cada cargo traz o Custo da Hora (quanto a hora custa
 * para a empresa) e o preço da hora sai dele com o markup do orçamento, como no escopo fixo. Quem cria
 * só mexe na comissão, na margem e no desconto em reais por hora. A receita do orçamento é a do piso,
 * a garantida: horas do piso × preço enviado, por cargo e mês.
 */

export const eCobrancaPorHora = (formulario: string | null | undefined): boolean => formulario === COBRANCA_POR_HORA;

/** 1 − soma dos percentuais do markup: preço = custo ÷ divisor (a fórmula do escopo fixo). */
export const divisorDoMarkup = (p: PercentuaisDoMarkup): number =>
  1 - (p.impostos + p.administrativas + p.comissao + p.margem) / 100;

/** Sobe ao centavo seguinte: o preço cobrado por hora é em centavos e não pode ficar abaixo da margem pedida. */
const centavoAcima = (valor: number): number => Math.ceil(Math.round(valor * 1e6) / 1e4) / 100;

/**
 * O preço da hora: o Custo da Hora com o markup, em centavos, arredondado para cima (R$ 244,8979… →
 * R$ 244,90), para a margem não ficar abaixo da informada. A exibição continua truncando (ADR-0011).
 * Sem markup possível, o próprio custo.
 */
export const precoDaHora = (custo: number, divisor: number): number => (divisor > 0 ? centavoAcima(custo / divisor) : custo);

/** O preço enviado ao cliente: o preço da hora menos o desconto, nunca negativo. */
export const precoEnviado = (cargo: CargoDaHora, divisor: number): number =>
  Math.max(0, precoDaHora(cargo.hourlyRate, divisor) - (cargo.descontoHora ?? 0));

/** Receita garantida de um mês: soma, por cargo, das horas do piso × preço enviado. */
export const receitaMensalDoPiso = (cargos: readonly CargoDaHora[], divisor: number): number =>
  cargos.reduce((soma, c) => soma + (c.pisoHorasMes ?? 0) * precoEnviado(c, divisor), 0);

/** O que o piso custa por mês: horas do piso × Custo da Hora, por cargo. */
export const custoMensalDoPiso = (cargos: readonly CargoDaHora[]): number =>
  cargos.reduce((soma, c) => soma + (c.pisoHorasMes ?? 0) * c.hourlyRate, 0);

/** O piso não pode passar do teto (o banco recusa). */
export const pisoAcimaDoTeto = (cargo: CargoDaHora): boolean =>
  cargo.pisoHorasMes != null && cargo.tetoHorasMes != null && cargo.pisoHorasMes > cargo.tetoHorasMes;

const soma = (materiais: readonly BudgetMaterialInput[]) => materiais.reduce((t, m) => t + (m.value || 0), 0);

/**
 * O cálculo no formato de todo orçamento. Custo = piso × Custo da Hora, mais as comissões pagas em valor;
 * fornecedores e materiais não entram na cobrança por hora (entram na execução do projeto).
 * `sellingPrice` é a receita sem desconto e `finalTotal` a garantida, com ele.
 */
export function calcularCobrancaPorHora(e: EntradaDaCobrancaPorHora): BudgetCalculation {
  const divisor = divisorDoMarkup(e);
  const laborCost = custoMensalDoPiso(e.cargos) * e.meses;
  const materialsTotal = soma(soAsComissoes(e.materiais));
  const totalCost = laborCost + materialsTotal;
  const sellingPrice = e.cargos.reduce((t, c) => t + (c.pisoHorasMes ?? 0) * precoDaHora(c.hourlyRate, divisor), 0) * e.meses;
  const receita = receitaMensalDoPiso(e.cargos, divisor) * e.meses;
  const taxes = receita * (e.impostos / 100);
  const adminExpenses = receita * (e.administrativas / 100);
  const commission = receita * (e.comissao / 100);
  const netMargin = receita - totalCost - taxes - adminExpenses - commission;
  return {
    laborCost, suppliersTotal: 0, materialsTotal, totalCost,
    taxes, adminExpenses, commission, netMargin,
    sellingPrice, discount: sellingPrice - receita, finalTotal: receita,
    effectiveMarginPercent: receita > 0 ? (netMargin / receita) * 100 : 0,
  };
}

/** Falta escolher o combinado do teto ou há cargo com piso acima do teto. */
export function cobrancaPorHoraIncompleta(formulario: string, cargos: readonly CargoDaHora[], aoBater: AoBaterOTeto | null): boolean {
  if (!eCobrancaPorHora(formulario)) return false;
  return aoBater == null || cargos.some(pisoAcimaDoTeto);
}

/** Os campos da cobrança por hora de um cargo gravado. */
export const cargoDaHoraGravado = (r: { tarifa?: number | null; desconto_hora?: number | null; piso_horas_mes?: number | null; teto_horas_mes?: number | null }) => ({
  tarifa: r.tarifa ?? null,
  descontoHora: r.desconto_hora ?? null,
  pisoHorasMes: r.piso_horas_mes ?? null,
  tetoHorasMes: r.teto_horas_mes ?? null,
});

/** As colunas da cobrança por hora ao gravar um cargo. */
export const colunasDaHora = (c: Pick<BudgetRoleInput, 'tarifa' | 'descontoHora' | 'pisoHorasMes' | 'tetoHorasMes'>) => ({
  tarifa: c.tarifa ?? null,
  desconto_hora: c.descontoHora ?? 0,
  piso_horas_mes: c.pisoHorasMes ?? null,
  teto_horas_mes: c.tetoHorasMes ?? null,
});

/**
 * Na cobrança por hora, cada cargo grava o preço enviado (`tarifa`), calculado pelo markup; fora dela,
 * os cargos vão sem tarifa, desconto, piso e teto, e sem o combinado do teto. Sem fornecedores e
 * materiais na cobrança por hora (US-0076).
 */
export function camposDaCobrancaPorHora(formulario: string, cargos: BudgetRoleInput[], aoBater: AoBaterOTeto | null, markup: PercentuaisDoMarkup) {
  if (eCobrancaPorHora(formulario)) {
    const divisor = divisorDoMarkup(markup);
    return { roles: cargos.map((c) => ({ ...c, tarifa: precoEnviado(c, divisor) })), aoBaterOTeto: aoBater, suppliers: [], materials: [] };
  }
  return {
    roles: cargos.map((c) => ({ ...c, tarifa: null, descontoHora: null, pisoHorasMes: null, tetoHorasMes: null })),
    aoBaterOTeto: null,
  };
}

const VALORES = Object.values(AO_BATER_O_TETO) as string[];

/** O combinado gravado, ou nulo quando não há (ou não é um valor conhecido). */
export const aoBaterOTetoGravado = (valor: string | null | undefined): AoBaterOTeto | null =>
  valor && VALORES.includes(valor) ? (valor as AoBaterOTeto) : null;

/** Horas digitadas: vazio = não informado; negativo vira zero. */
export const horasDigitadas = (texto: string): number | null => (texto.trim() === '' ? null : Math.max(0, Number(texto) || 0));

/** Cargo: "Dev (Pleno)", com a senioridade pelo rótulo do Custo da Hora. */
export const nomeDoCargo = (nome: string, senioridade: string, opcoes: ReadonlyArray<{ value: string; label: string }>): string =>
  `${nome} (${opcoes.find((o) => o.value === senioridade)?.label ?? senioridade})`;

/** A coluna do combinado do teto ao gravar o orçamento; nada quando a entrada não traz o campo. */
export const colunaDoTeto = (input: { aoBaterOTeto?: string | null }) =>
  input.aoBaterOTeto === undefined ? {} : { ao_bater_o_teto: input.aoBaterOTeto };
