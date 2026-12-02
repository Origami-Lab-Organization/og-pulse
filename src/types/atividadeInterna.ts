/**
 * Atividades internas (Configurações › Atividades internas). US-0079: as 5 padrão do Pulse e as da
 * empresa. A chave da padrão vem de `activity_types.atividade_padrao` (nula = da empresa).
 */

/** As 5 atividades padrão do Pulse, pela chave gravada no banco (20261202212000). */
export enum ChaveAtividadePadrao {
  ADMINISTRATIVO = 'administrativo',
  COMERCIAL = 'comercial',
  MARKETING = 'marketing',
  ATESTADO_MEDICO = 'atestado_medico',
  FERIAS = 'ferias',
}

/** Quem lança horas na atividade, no formulário (no banco: `applies_to_all`). */
export enum QuemLanca {
  TODOS = 'all',
  ESPECIFICOS = 'specific',
}

export interface ActivityType {
  id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  /** Centro de custo da atividade (PUL-221). Obrigatório desde 20260921120000. */
  cost_center_id: string | null;
  cost_center_name?: string | null;
  applies_to_all: boolean;
  is_active: boolean;
  /** Chave da padrão do Pulse (US-0079); nula nas da empresa. */
  atividade_padrao?: ChaveAtividadePadrao | null;
  created_at: string;
  updated_at: string;
  employee_count?: number | null;
}

export interface CreateActivityTypeInput {
  name: string;
  description?: string;
  /** Obrigatório no cadastro (PUL-219); a hora lançada na atividade herda este centro. */
  cost_center_id: string;
  applies_to_all: boolean;
  employee_ids?: string[];
}

export interface UpdateActivityTypeInput extends CreateActivityTypeInput {
  id: string;
  /** Padrão do Pulse: só o centro de custo e quem lança vão para o banco (o nome é fixo). */
  padrao?: boolean;
}

/** O que cada atividade deixa fazer na tela (a guarda do banco recusa o resto). */
export interface AcoesDaAtividade {
  renomear: boolean;
  excluir: boolean;
  ligar: boolean;
  mudarCentro: boolean;
  mudarQuemLanca: boolean;
}

/** As duas abas de Atividades internas (US-0079). O valor é o que vai em `?aba=` na URL. */
export enum AbaDasAtividades {
  PADRAO = 'padrao',
  DA_EMPRESA = 'empresa',
}

export interface AtividadesSeparadas {
  padrao: ActivityType[];
  daEmpresa: ActivityType[];
}

export interface TabelaDeAtividadesProps {
  atividades: ActivityType[];
  carregando: boolean;
  vazio: string;
  onEditar: (atividade: ActivityType) => void;
  onExcluir: (atividade: ActivityType) => void;
  onLigar: (atividade: ActivityType, ativa: boolean) => void;
}

export interface LinhaDaAtividadeProps extends Omit<TabelaDeAtividadesProps, 'atividades' | 'carregando' | 'vazio'> {
  atividade: ActivityType;
}

export interface ActivityTypeFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activityType?: ActivityType | null;
  existingEmployeeIds?: string[];
  onSubmit: (data: CreateActivityTypeInput) => void;
  isSubmitting: boolean;
}

export interface DeleteActivityTypeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activityType: ActivityType | null;
  onConfirm: () => void;
  isDeleting: boolean;
}
