import type { BudgetMaterialInput } from '@/types/budget';

export type CategoriaDoCusto = 'material' | 'viagem' | 'outros';
export type BeneficiarioDaComissao = 'parceiro' | 'pessoa';
export type FormaDaComissao = 'percentual' | 'valor';

/** Uma comissão que a Origami paga (US-0063). */
export interface ComissaoPaga {
  tempId: string;
  beneficiario: BeneficiarioDaComissao;
  empresaId: string | null;
  employeeId: string | null;
  forma: FormaDaComissao;
  percentual: number;
  valor: number;
}

export interface ComissaoPagaDB {
  id: string;
  budget_id: string;
  beneficiario: BeneficiarioDaComissao;
  empresa_id: string | null;
  employee_id: string | null;
  forma: FormaDaComissao;
  percentual: number | null;
  valor: number | null;
  created_at: string;
}

export interface PropsDeViagemEOutros {
  custos: BudgetMaterialInput[];
  onCustos: (custos: BudgetMaterialInput[]) => void;
}

export interface PropsDasComissoesPagas {
  comissoes: ComissaoPaga[];
  onComissoes: (comissoes: ComissaoPaga[]) => void;
  receita: number;
  maximo: number;
}

export interface PropsDaComissaoPaga {
  comissao: ComissaoPaga;
  onComissao: (comissao: ComissaoPaga) => void;
  onRemover: () => void;
  receita: number;
}

export interface PropsDasAbasNovasDaComposicao {
  aba: string;
  materiais: BudgetMaterialInput[];
  onMateriais: (materiais: BudgetMaterialInput[]) => void;
  comissoes: ComissaoPaga[];
  onComissoes: (comissoes: ComissaoPaga[]) => void;
  receita: number;
  maximo: number;
}

export interface PropsDosNovosCustosNoResumo {
  materiais: BudgetMaterialInput[];
  comissoesEmValor: number;
}

/** O que decide se as comissões passam do máximo da configuração. */
export interface EntradaDoMaximoDeComissao {
  percentual: number;
  valores: number;
  receita: number;
  maximo: number;
}

export interface PropsDasColunasDosCustos {
  maoDeObra: number;
  fornecedores: number;
  /** Materiais do cálculo, já sem as comissões em valor (inclui viagem e outros). */
  totalDosMateriais: number;
  materiais: BudgetMaterialInput[];
  comissoesEmValor: number;
}
