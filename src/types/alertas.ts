/** Configurações › Alertas (US-0073): os avisos automáticos do Pulse, cada um configurável. */

export enum AreaDoAlerta {
  PROJETOS = 'Projetos',
  PONTO = 'Ponto',
  COMERCIAL = 'Comercial',
  MEU_KANBAN = 'Meu Kanban',
}

/** Chave do aviso em `alertas_da_conta.aviso`. */
export enum AvisoDaConta {
  NF_A_EMITIR = 'nf_a_emitir',
  PAGAMENTO_PREVISTO = 'pagamento_previsto',
  FECHAMENTO_DO_PONTO = 'fechamento_do_ponto',
  AJUSTE_DE_PONTO_PARADO = 'ajuste_de_ponto_parado',
  EMPRESA_PARA_RETOMAR = 'empresa_para_retomar',
  EMPRESA_ACOMPANHADA = 'empresa_acompanhada',
}

/** O que vale para um aviso na conta (a linha gravada ou o padrão). */
export interface AlertaDaConta {
  aviso: AvisoDaConta;
  ligado: boolean;
  /** HH:MM no fuso da empresa; nulo no aviso sem horário (consulta diária). */
  horario: string | null;
  /** O responsável do contexto recebe. */
  responsavel: boolean;
  /** `tenant_roles.id` que recebem a mais. */
  perfis: string[];
}

/** Como o aviso aparece na tela. */
export interface DefinicaoDoAviso {
  aviso: AvisoDaConta;
  nome: string;
  quando: string;
  area: AreaDoAlerta;
  /** Rótulo do responsável do contexto; nulo quando o aviso não tem responsável. */
  responsavel: string | null;
}

export interface PerfilDeAcesso {
  id: string;
  nome: string;
}

export interface QuemRecebeProps {
  definicao: DefinicaoDoAviso;
  responsavel: boolean;
  perfis: string[];
  todosOsPerfis: PerfilDeAcesso[];
  disabled?: boolean;
  onResponsavel: (ligado: boolean) => void;
  onPerfis: (perfis: string[]) => void;
}

export interface OpcaoDoPopoverProps {
  rotulo: string;
  marcado: boolean;
  onChange: (marcado: boolean) => void;
}

export interface TituloDoPopoverProps {
  children: string;
}

export interface PilulaNeutraProps {
  children: string;
}

export interface LinhaDoAvisoProps {
  indice: number;
  todosOsPerfis: PerfilDeAcesso[];
}

export interface TabelaDeAvisosProps {
  todosOsPerfis: PerfilDeAcesso[];
  fuso: string;
}

export interface LinhaDoTimesheetProps {
  rotulo: string;
  desligado?: boolean;
  /** Fundo de destaque (a linha nova da US-0071). */
  destaque?: boolean;
  children: import('react').ReactNode;
}

export interface DiaHoraLigadoProps {
  prefixo: 'employee_reminder' | 'manager_alert';
  rotulo: string;
}

export interface CampoDeToleranciaProps {
  nome: 'tolerancia_abaixo_horas' | 'tolerancia_acima_horas';
  rotulo: string;
  disabled: boolean;
}

export interface CartaoDeTimesheetProps {
  fuso: string;
}

/** Campos do timesheet na tela de Alertas (`timesheet_reminder_settings`). */
export interface AjustesDoTimesheet {
  employee_reminder_enabled: boolean;
  employee_reminder_day: number;
  employee_reminder_time: string;
  manager_alert_enabled: boolean;
  manager_alert_day: number;
  manager_alert_time: string;
  fora_do_esperado_enabled: boolean;
  tolerancia_abaixo_horas: number;
  tolerancia_acima_horas: number;
}

export interface FormularioDeAlertas {
  timesheet: AjustesDoTimesheet;
  avisos: AlertaDaConta[];
}
