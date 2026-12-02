export type HolidayType = 'fixed' | 'floating' | 'one_time';

export interface Holiday {
  id: string;
  tenant_id: string;
  name: string;
  holiday_type: HolidayType;
  fixed_day: number | null;
  fixed_month: number | null;
  specific_date: string | null;
  reference_year: number | null;
  is_active: boolean;
  /** Chave do feriado nacional criado pelo Pulse (US-0066): muda a data no ano ou desliga; não se apaga. */
  feriado_nacional?: string | null;
  created_at: string;
  updated_at: string;
}

export interface HolidayFormData {
  name: string;
  holiday_type: HolidayType;
  fixed_day?: number;
  fixed_month?: number;
  specific_date?: string;
  reference_year?: number;
}

export const HOLIDAY_TYPE_LABELS: Record<HolidayType, string> = {
  fixed: 'Fixo',
  floating: 'Móvel',
  one_time: 'Pontual',
};

export const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

export interface LinhaDoFeriadoProps {
  feriado: Holiday;
  onEditar: (feriado: Holiday) => void;
  onRemover: (feriado: Holiday) => void;
}

export interface AcoesDoNacionalProps {
  feriado: Holiday;
  onMudarData: (feriado: Holiday) => void;
}

export interface MudarDataDoFeriadoDialogProps {
  feriado: Holiday | null;
  onOpenChange: (open: boolean) => void;
}

export interface HolidayFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  holiday?: Holiday | null;
  /** Título ao criar a partir de um dia do calendário ("Nova folga", "Novo feriado da cidade"). */
  titulo?: string;
  /** Valores de partida ao criar (a data do dia clicado no calendário). */
  inicial?: HolidayFormData | null;
}

export interface DeleteHolidayDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  holiday: Holiday | null;
}
