import type { AO_BATER_O_TETO } from '@/lib/budget/cobrancaPorHora.constants';
import type { DadosDaIndicacao } from '@/types/comissaoPorIndicacao';
import type { BudgetCalculation, BudgetMaterialInput, BudgetRoleInput, BudgetSupplierInput } from '@/types/budget';

/** O combinado com o cliente ao bater o teto de horas (US-0061). */
export type AoBaterOTeto = (typeof AO_BATER_O_TETO)[keyof typeof AO_BATER_O_TETO];

/** O que a cobrança por hora lê de um cargo. */
export type CargoDaHora = Pick<BudgetRoleInput, 'hourlyRate' | 'tarifa' | 'pisoHorasMes' | 'tetoHorasMes'>;

export interface EntradaDaCobrancaPorHora {
  cargos: BudgetRoleInput[];
  materiais: BudgetMaterialInput[];
  fornecedores: BudgetSupplierInput[];
  meses: number;
  administrativas: number;
  impostos: number;
  comissao: number;
}

export interface PropsDaCobrancaPorHora {
  cargos: BudgetRoleInput[];
  onCargos: (cargos: BudgetRoleInput[]) => void;
  aoBaterOTeto: AoBaterOTeto | null;
  onAoBaterOTeto: (v: AoBaterOTeto) => void;
  calculo: BudgetCalculation;
  meses: number;
  administrativas: number;
  impostos: number;
  comissao: number;
  comissaoMaxima: number;
  onComissao: (v: number) => void;
  minimo: number;
}

export interface PropsDoCargoDaHora {
  cargo: BudgetRoleInput;
  onCargo: (cargo: BudgetRoleInput) => void;
}

/** Os campos do orçamento gravado que o detalhe da cobrança por hora lê. */
export interface OrcamentoDaHora {
  billing_type?: string | null;
  ao_bater_o_teto?: string | null;
  final_total: number;
  duration_months: number;
  roles?: Array<{ id: string; role_name: string; seniority: string; hourly_rate: number; tarifa?: number | null; piso_horas_mes?: number | null; teto_horas_mes?: number | null }>;
}

export interface PropsDaCobrancaPorHoraNoDetalhe {
  orcamento: OrcamentoDaHora;
}

/** O que o cálculo dos formulários fora do markup lê (percentual e cobrança por hora). */
export interface EntradaDoCalculo {
  formulario: string;
  roles: BudgetRoleInput[];
  materials: BudgetMaterialInput[];
  suppliers: BudgetSupplierInput[];
  durationMonths: number;
  successFeePercent: number;
  expectedRevenue12m: number;
  plannedCosts: number;
  adminExpensesPercent: number;
  taxesPercent: number;
  commissionPercent: number;
  /** US-0062: os dados da comissão por indicação. */
  indicacao: DadosDaIndicacao;
}
