import type { FitFront } from '@/types/receita';
export type BillingType = 'fixed_scope' | 'recurring' | 'success_fee' | 'no_revenue' | 'hourly' | 'indication';

export const BILLING_TYPE_LABELS: Record<BillingType, string> = {
  fixed_scope: 'Escopo Fixo',
  recurring: 'Receita Recorrente',
  success_fee: 'Taxa de Sucesso',
  no_revenue: 'Sem Receita',
  hourly: 'Cobrança por hora',
  indication: 'Comissão por indicação',
};

// Backward-compat alias (used in some older components)
export const PROJECT_TYPE_LABELS = BILLING_TYPE_LABELS;
export type ProjectType = BillingType;

export interface ServiceDB {
  id: string;
  tenant_id: string;
  service_line_id: string | null;
  /** Centro de custo do serviço (PUL-221). Nulo só nos itens anteriores à migração. */
  cost_center_id: string | null;
  name: string;
  billing_type: BillingType;
  description: string | null;
  default_value: number | null;
  billing_unit: string | null;
  has_default_value: boolean;
  /** Pode ser escolhido. Derivado pelo banco: NOT desativado AND tem modelo de receita (US-0046). */
  is_active: boolean;
  /** Desativado por alguém do catálogo (US-0046). */
  desativado?: boolean;
  /** Regra de fit que o serviço usa na Prospecção; nula = sem fit (US-0047). */
  regra_de_fit?: string | null;
  template_budget_id: string | null;
  /** Chance padrão de realização (%) da receita do percentual (US-0046). */
  chance_padrao_percent?: number | null;
  created_at: string;
  updated_at: string;
}

export interface Service {
  id: string;
  tenantId: string;
  serviceLineId: string | null;
  costCenterId: string | null;
  name: string;
  billingType: BillingType;
  description: string | null;
  defaultValue: number | null;
  billingUnit: string | null;
  hasDefaultValue: boolean;
  /** Pode ser escolhido em registros novos: não desativado e com modelo de receita (US-0046). */
  isActive: boolean;
  /** Desativado por alguém do catálogo (US-0046). */
  desativado: boolean;
  /** Regra de fit que o serviço usa na Prospecção; nula = sem fit (US-0047). */
  regraDeFit: FitFront | null;
  templateBudgetId: string | null;
  /** Chance padrão de realização (%) da receita do percentual (US-0046); nula = não informada. */
  chancePadraoPercent: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateServiceInput {
  serviceLineId: string;
  /** Obrigatório no cadastro (PUL-219); a hora lançada no serviço herda este centro. */
  costCenterId: string;
  name: string;
  description?: string;
  /** Chance padrão de realização (%), só para serviço com modelo de receita com Percentual (US-0046). */
  chancePadraoPercent?: number | null;
  /** Regra de fit na Prospecção; `null` = sem fit (US-0047). */
  regraDeFit?: FitFront | null;
  // Campos legados (billing_type/project_type): o valor de cobrança migrou para
  // service_revenue_models. Mantidos opcionais por back-compat das colunas NOT NULL.
  billingType?: BillingType;
  hasDefaultValue?: boolean;
  defaultValue?: number;
  billingUnit?: string;
}

export const dbToService = (db: ServiceDB): Service => ({
  id: db.id,
  tenantId: db.tenant_id,
  serviceLineId: db.service_line_id ?? null,
  costCenterId: db.cost_center_id ?? null,
  name: db.name,
  billingType: db.billing_type,
  description: db.description,
  defaultValue: db.default_value,
  billingUnit: db.billing_unit,
  hasDefaultValue: db.has_default_value,
  isActive: db.is_active,
  desativado: db.desativado ?? !db.is_active,
  regraDeFit: (db.regra_de_fit as FitFront | null | undefined) ?? null,
  templateBudgetId: db.template_budget_id ?? null,
  chancePadraoPercent: db.chance_padrao_percent ?? null,
  createdAt: db.created_at,
  updatedAt: db.updated_at,
});

// Seed templates não carregam serviceLineId nem costCenterId — linha e centro são
// resolvidos no momento do seed.
export type DefaultServiceTemplate = Omit<CreateServiceInput, 'serviceLineId' | 'costCenterId'>;

export const DEFAULT_SERVICES: DefaultServiceTemplate[] = [
  { name: 'Consultoria de Projeto', billingType: 'fixed_scope', hasDefaultValue: false },
  { name: 'Desenvolvimento de Software', billingType: 'fixed_scope', hasDefaultValue: false },
  { name: 'Suporte Técnico Mensal', billingType: 'recurring', hasDefaultValue: false },
  { name: 'Gestão Contínua', billingType: 'recurring', hasDefaultValue: false },
  { name: 'Consultoria em Incentivos Fiscais (Lei do Bem)', billingType: 'success_fee', hasDefaultValue: false },
  { name: 'Captação de Recursos', billingType: 'success_fee', hasDefaultValue: false },
  { name: 'Discovery / Pré-venda', billingType: 'no_revenue', hasDefaultValue: false },
  { name: 'Prospecção', billingType: 'no_revenue', hasDefaultValue: false },
];
