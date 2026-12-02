export interface TimesheetSubmission {
  id: string;
  tenant_id: string;
  week_start: string;
  status: 'draft' | 'submitted';
  submitted_at: string | null;
  submitted_by: string | null;
  total_hours: number;
  created_at: string;
  updated_at: string;
  // Joined data
  submitted_by_employee?: {
    nome: string;
  } | null;
}

export interface ProjectTimesheetSubmission {
  id: string;
  project_id: string;
  week_start: string;
  status: 'draft' | 'submitted';
  submitted_at: string | null;
  submitted_by: string | null;
  total_hours: number;
  created_at: string;
  updated_at: string;
  submitted_by_employee?: { nome: string } | null;
}

export interface TimesheetEditLog {
  id: string;
  timesheet_id: string;
  previous_hours: number;
  new_hours: number;
  justification: string;
  edited_by: string;
  edited_at: string;
}

export interface SubmitWeekInput {
  weekStart: string;
  totalHours: number;
  tenantId: string;
}

export interface SubmitProjectWeekInput {
  projectId: string;
  weekStart: string;
  totalHours: number;
  memberIds?: string[]; // When provided, only lock entries for these members
}

export interface AdminEditInput {
  timesheetId: string;
  projectId: string;
  projectMemberId: string;
  workDate: string;
  previousHours: number;
  newHours: number;
  justification: string;
}

export interface BatchEditChange {
  timesheetId: string;
  projectId: string;
  projectMemberId: string;
  workDate: string;
  previousHours: number;
  newHours: number;
}

export interface AdminBatchEditInput {
  changes: BatchEditChange[];
  justification: string;
}

export interface AdminBatchEditInput {
  changes: BatchEditChange[];
  justification: string;
}

/** Diferença entre o total enviado e o esperado da semana (US-0071). */
export enum SentidoDaDiferenca {
  ABAIXO = 'abaixo',
  ACIMA = 'acima',
}

export interface DiferencaDaSemana {
  sentido: SentidoDaDiferenca;
  horas: number;
}

export interface SubmitAllProjectsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pendingCount: number;
  /** Quantidade de atividades internas com horas lançadas nesta semana (opcional). */
  activityCount?: number;
  weekStart: Date;
  weekEnd: Date;
  totalHours: number;
  /** Total que se compara com o esperado: sem as horas de dias de férias aprovadas. Padrão: totalHours. */
  totalParaComparar?: number;
  /** Jornada × dias úteis da semana, sem feriados e férias aprovadas; nulo enquanto carrega. */
  esperadoHoras?: number | null;
  onConfirm: () => void;
  isSubmitting: boolean;
}

export interface LinhaDoResumoProps {
  rotulo: string;
  valor: string;
  forte?: boolean;
}

export interface AvisoDeDiferencaProps {
  total: number;
  esperado: number | null | undefined;
}
