import type { CnpjDeFaturamentoDoProjeto } from '@/types/ganhoComProjeto';
export type ProjectType =
  | "fixed_scope"
  | "continuous"
  | "success_fee"
  | "non_revenue";

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  fixed_scope: "Escopo Fechado",
  continuous: "Receita Recorrente",
  success_fee: "Taxa de Sucesso",
  non_revenue: "Sem Receita",
};

export const PROJECT_TYPE_DESCRIPTIONS: Record<ProjectType, string> = {
  fixed_scope: "Projeto com escopo e valor definidos",
  continuous: "Contrato recorrente com faturamento mensal",
  success_fee: "Remuneração atrelada ao resultado",
  non_revenue: "Projeto interno sem geração de receita",
};

/**
 * Coluna antiga, derivada da fase e da marca Cancelado pelo banco desde a US-0095 (sai na
 * contração). A tela não lê nem grava: a situação vem de `portfolio_stage` e `cancelled_at`.
 */
export type ProjectStatus =
  | "planning"
  | "active"
  | "completed"
  | "cancelled";
export type InstallmentStatus = "pending" | "invoiced" | "received" | "overdue";

export interface ProjectDB {
  id: string;
  tenant_id: string;
  /** Nulo só em projeto não faturável — produto interno, por exemplo (ADR-0049). */
  client_id: string | null;
  manager_id: string;
  budget_id: string | null;
  name: string;
  description: string | null;
  start_date: string;
  end_date: string | null;
  completed_date: string | null;
  is_continuous: boolean;
  total_value: number;
  /**
   * Condições comerciais (com `success_fee_percent`): só para quem tem `financeiro:ler`, pela view
   * `projects_condicoes_comerciais` (US-0087). Nulas para os demais e nas listas.
   */
  payment_method: string | null;
  installments_count: number | null;
  first_invoice_date: string | null;
  due_day: number;
  status: ProjectStatus;
  /** Marca Cancelado (US-0095): o dia do cancelamento; nulo = não cancelado. A fase fica. */
  cancelled_at?: string | null;
  /** A pessoa (employees.id) que cancelou. */
  cancelled_by?: string | null;
  cancellation_reason?: string | null;
  cancellation_notes?: string | null;
  /** Quando e quem (employees.id) desfez o último cancelamento. */
  cancelamento_desfeito_em?: string | null;
  cancelamento_desfeito_por?: string | null;
  duration_months: number;
  renewal_date: string | null;
  created_at: string;
  updated_at: string;
  service_line: string | null;
  /** Modelo de receita do projeto, um dos modelos do serviço (US-0046). Opcional nos antigos. */
  service_revenue_model_id?: string | null;
  success_fee_percent: number | null;
  /** Contato da Prospecção que originou o projeto (substituiu `lead_id` em 29/09/2026). */
  prospect_id: string | null;
  value_book_url: string | null;
  /** Dias de antecedência para o lembrete de emissão de NF antes do vencimento. */
  nf_emission_lead_days?: number | null;
  /** Falso = projeto interno (ADR-0035). */
  is_billable?: boolean;
  /** Produto interno: não faturável e sem cliente (ADR-0049). */
  is_internal_product?: boolean;
}

export interface ProjectMemberDB {
  id: string;
  project_id: string;
  employee_id: string;
  role: string;
  seniority: string;
  hours_per_month: number;
  budget_role_id: string | null;
  hourly_rate: number;
  created_at: string;
}

export interface ProjectInstallmentDB {
  id: string;
  project_id: string;
  installment_number: number;
  value: number;
  due_date: string;
  status: InstallmentStatus;
  invoice_number: string | null;
  invoice_date: string | null;
  payment_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

// Project Suppliers (recurring external service costs)
export interface ProjectSupplierDB {
  id: string;
  project_id: string;
  supplier_id: string | null;
  budget_supplier_id: string | null;
  name: string;
  description: string | null;
  monthly_value: number;
  start_month: number;
  end_month: number | null;
  created_at: string;
}

// Project Materials (one-off costs)
export interface ProjectMaterialDB {
  id: string;
  project_id: string;
  description: string;
  value: number;
  purchase_date: string | null;
  is_realized: boolean;
  month_number: number;
  created_at: string;
}

// Project Costs (J9-01) — custos em categorias com moeda/conversão
export type ProjectCostCategory =
  | "supplier"
  | "subscription"
  | "equipment_rental"
  | "material"
  | "travel"
  | "reimbursement"
  | "other";

export type CostCurrency = "BRL" | "USD" | "EUR" | "GBP";
export type ProjectCostStatus = "planned" | "paid" | "cancelled";

export interface ProjectCostDB {
  id: string;
  project_id: string;
  category: ProjectCostCategory;
  description: string;
  cost_date: string | null;
  planned_amount: number;
  actual_amount: number | null;
  original_currency: CostCurrency;
  exchange_rate: number;
  planned_amount_brl: number;
  actual_amount_brl: number | null;
  status: ProjectCostStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  /** Veio do orçamento aceito no Ganho (US-0093): o planejado muda só por aditivo. */
  herdado_do_orcamento?: boolean;
  /** Data do pagamento, separada da data do custo (US-0030). Nula enquanto não pago. */
  paid_at?: string | null;
  /** Custo recorrente migrado do modelo legado (ADR-0004); o detalhe mensal fica em `months`. */
  is_recurring?: boolean;
  start_month?: number | null;
  end_month?: number | null;
  /** Mês relativo do projeto de custos avulsos legados (sem `cost_date`). */
  month_number?: number | null;
  months?: ProjectCostMonthDB[];
}

/** Valor mensal de um custo recorrente (`project_cost_months`). */
export interface ProjectCostMonthDB {
  month_number: number;
  planned_value: number | null;
  actual_value: number | null;
  invoice_date: string | null;
}

export interface CreateProjectCostInput {
  projectId: string;
  category: ProjectCostCategory;
  description: string;
  costDate: string;
  plannedAmount: number;
  actualAmount?: number | null;
  currency: CostCurrency;
  exchangeRate: number;
  notes?: string | null;
  status?: ProjectCostStatus;
  /** Data do pagamento (custo já pago). A data do custo continua em `costDate`. */
  paidAt?: string | null;
}

export interface UpdateProjectCostInput {
  id: string;
  projectId: string;
  category?: ProjectCostCategory;
  description?: string;
  costDate?: string;
  plannedAmount?: number;
  actualAmount?: number | null;
  currency?: CostCurrency;
  exchangeRate?: number;
  notes?: string | null;
  status?: ProjectCostStatus;
  paidAt?: string | null;
}

export interface CreateProjectInput {
  /** Obrigatório em projeto de cliente; nulo em produto interno (ADR-0049). */
  clientId: string | null;
  managerId: string;
  budgetId?: string;
  name: string;
  description?: string;
  startDate: string;
  endDate?: string;
  isContinuous?: boolean;
  totalValue: number;
  paymentMethod: string;
  installmentsCount: number;
  firstInvoiceDate?: string;
  dueDay: number;
  durationMonths?: number;
  renewalDate?: string;
  serviceLine?: string;
  /** Modelo de receita do serviço escolhido (US-0046); `null` limpa. */
  serviceRevenueModelId?: string | null;
  successFeePercent?: number;
  /** Falso = projeto interno: ninguém paga por ele, e a hora vira custo interno (ADR-0035). */
  isBillable?: boolean;
  /** Obrigatório quando `isBillable` é falso: o centro que recebe o custo (ADR-0035). */
  costCenterId?: string;
  /** Produto que a casa constrói para si (Pulse, Harness): não faturável e sem cliente (ADR-0049). */
  isInternalProduct?: boolean;
  /** Contato da Prospecção que originou o projeto, gravado em `projects.prospect_id`. */
  prospectId?: string;
  valueBookUrl?: string;
  customInstallments?: {
    installmentNumber: number;
    value: number;
    dueDate: string;
    invoiceDate?: string;
  }[];
}

export interface CreateProjectMemberInput {
  projectId: string;
  employeeId?: string; // Optional - allows creating roles without assigned employees
  role: string;
  seniority: string;
  hoursPerMonth: number;
  budgetRoleId?: string;
  hourlyRate?: number;
  monthlyHours?: { monthNumber: number; hours: number }[];
}

export interface CreateProjectSupplierInput {
  projectId: string;
  supplierId?: string;
  budgetSupplierId?: string;
  name: string;
  description?: string;
  monthlyValue: number;
  startMonth: number;
  endMonth?: number;
}

export interface CreateProjectMaterialInput {
  projectId: string;
  description: string;
  value: number;
  purchaseDate?: string;
  isRealized?: boolean;
  monthNumber?: number;
}

export interface CreateInstallmentInput {
  projectId: string;
  value: number;
  dueDate: string;
  notes?: string;
}

export interface UpdateInstallmentInput {
  status?: InstallmentStatus;
  invoiceNumber?: string | null;
  /**
   * `null` APAGA a data; ausente deixa como está — `updateInstallment` pula chave
   * `undefined` de propósito, para a edição de uma parcela não zerar o resto.
   */
  invoiceDate?: string | null;
  paymentDate?: string | null;
  notes?: string;
  value?: number;
  dueDate?: string;
}

// Extended types with relations
export interface ProjectWithRelations extends ProjectDB, CnpjDeFaturamentoDoProjeto {
  portfolio_stage?: string | null;
  /** A forma de receita herdada do orçamento aceito no Ganho (US-0093). */
  forma_de_receita?: string | null;
  client?: {
    id: string;
    company_name: string;
    trading_name: string | null;
  };
  manager?: {
    id: string;
    nome: string;
    cargo: string;
  };
  members?: (ProjectMemberDB & {
    employee?: {
      id: string;
      nome: string;
      cargo: string;
      foto_url?: string | null;
      total_monthly_cost_estimated: number;
      jornada_diaria: number;
      data_admissao?: string | null;
      termination?: { termination_date: string } | null;
    };
  })[];
  installments?: ProjectInstallmentDB[];
  suppliers?: ProjectSupplierDB[];
  materials?: ProjectMaterialDB[];
  service?: {
    name: string;
    billing_type: string;
  } | null;
}

export const INSTALLMENT_STATUS_LABELS: Record<InstallmentStatus, string> = {
  pending: "Pendente",
  invoiced: "NF Emitida",
  received: "Recebido",
  overdue: "Atrasado",
};

// Project Member Months (hours per month)
export interface ProjectMemberMonthDB {
  id: string;
  project_member_id: string;
  month_number: number;
  hours: number;
  cost_per_hour: number | null;
}

// Project Supplier Months (value per month)
export interface ProjectSupplierMonthDB {
  id: string;
  project_supplier_id: string;
  month_number: number;
  value: number;
}

export interface CreateProjectMemberMonthInput {
  projectMemberId: string;
  monthNumber: number;
  hours: number;
}

export interface CreateProjectSupplierMonthInput {
  projectSupplierId: string;
  monthNumber: number;
  value: number;
}

// Project Commission (commission cost per installment)
export interface ProjectCommissionDB {
  id: string;
  project_id: string;
  installment_id: string;
  planned_value: number;
  is_paid: boolean;
  paid_date: string | null;
  paid_to: string | null;
  notes: string | null;
  created_at: string;
  /** Veio do orçamento aceito no Ganho (US-0093): muda só por aditivo; o pagamento é livre. */
  herdada_do_orcamento?: boolean;
}

export const SENIORITY_OPTIONS = [
  { value: "junior", label: "Júnior" },
  { value: "pleno", label: "Pleno" },
  { value: "senior", label: "Sênior" },
];

export const PAYMENT_METHOD_OPTIONS = [
  { value: "mensal", label: "Mensal" },
  { value: "por_entrega", label: "Por Entrega" },
  { value: "unico", label: "Pagamento Único" },
  { value: "personalizado", label: "Personalizado" },
];
