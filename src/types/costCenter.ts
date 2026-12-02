/** Centro de custo (PUL-217): cadastro-base do tenant, âncora de custo e receita (épico PUL-215). */
export interface CostCenter {
  id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CostCenterFormData {
  name: string;
  description?: string;
}

/** Filtro da lista. Comparar sempre pelo membro. */
export const CostCenterFilter = {
  ACTIVE: 'active',
  ALL: 'all',
} as const;
export type CostCenterFilter = (typeof CostCenterFilter)[keyof typeof CostCenterFilter];

export interface CostCenterFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` = novo centro. */
  costCenter: CostCenter | null;
  /** Todos os centros do tenant, para recusar nome repetido antes de bater no banco. */
  existing: readonly CostCenter[];
  onSubmit: (data: CostCenterFormData) => void;
  isSubmitting: boolean;
}

export interface CostCenterSelectProps {
  /** Id do centro escolhido, ou `undefined` no cadastro novo. */
  value?: string;
  onChange: (costCenterId: string) => void;
  disabled?: boolean;
  id?: string;
}

/** Quantos cadastros usam o centro (releitura): explica por que ele não se exclui. */
export interface UsoDoCentro {
  servicos: number;
  projetos: number;
  atividades: number;
}

export interface CostCenterRowProps {
  costCenter: CostCenter;
  uso?: UsoDoCentro;
  canEdit: boolean;
  onEdit: (costCenter: CostCenter) => void;
  onToggleActive: (costCenter: CostCenter) => void;
}

/** De onde a hora veio. Comparar sempre pelo membro. */
export const CostOrigin = {
  PROJECT: 'project',
  ACTIVITY: 'activity',
} as const;
export type CostOrigin = (typeof CostOrigin)[keyof typeof CostOrigin];

/** Quem apontou as horas de uma origem de custo — o terceiro nivel da tabela. */
export interface CostCenterPersonRow {
  id: string;
  name: string;
  hours: number;
  cost: number;
  /** Fatia do custo da origem (o projeto ou a atividade), em pontos percentuais. */
  sharePct: number;
}

/** Uma origem dentro de um centro: um projeto de cliente ou uma atividade interna. */
export interface CostCenterDetailRow {
  origin: CostOrigin;
  id: string;
  name: string;
  hours: number;
  cost: number;
  /** Fatia do custo do centro, em pontos percentuais. */
  sharePct: number;
  /** Quem apontou, do maior custo para o menor. */
  people: readonly CostCenterPersonRow[];
}

/** Uma linha da tabela de custo por centro de custo (`useCostByCostCenter`). */
export interface CostCenterCostRow {
  /** `null` na linha que agrupa o que ainda não tem centro. */
  costCenterId: string | null;
  costCenterName: string;
  isActive: boolean;
  /** Horas apontadas em projeto de cliente, classificadas pelo serviço do projeto. */
  projectHours: number;
  projectCost: number;
  /** Horas apontadas em atividade interna. */
  internalHours: number;
  internalCost: number;
  totalHours: number;
  totalCost: number;
  /** Fatia do custo total do período, em pontos percentuais. */
  sharePct: number;
  /** Composição do centro: projetos e atividades que geraram o custo, do maior para o menor. */
  details: readonly CostCenterDetailRow[];
}

/**
 * O que não foi possível classificar, separado nos dois casos porque o conserto de cada um
 * é diferente — e um deles reescreve o passado e o outro não (ADR-0031).
 */
export interface CostCenterCoverageGap {
  projectHours: number;
  projectCost: number;
  internalHours: number;
  internalCost: number;
  totalHours: number;
  totalCost: number;
}

export interface CostByCostCenterData {
  rows: readonly CostCenterCostRow[];
  totalCost: number;
  totalHours: number;
  /** Para a tela ser honesta sobre a cobertura em vez de dar um total redondo. */
  unclassified: CostCenterCoverageGap;
}
