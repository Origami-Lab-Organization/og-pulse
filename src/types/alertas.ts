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
  /** US-0098: o projeto entrou no prazo da renovação. */
  RENOVACAO_DO_PROJETO = 'renovacao_do_projeto',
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
}

/** As três abas de Configurações › Alertas (Victor, 05/12/2026). O valor é o que vai em `?aba=` na URL. */
export enum AbaDosAlertas {
  TIMESHEET = 'timesheet',
  AVISOS = 'avisos',
  RENOVACAO = 'renovacao',
}

export interface AbasDosAlertasProps {
  aba: AbaDosAlertas;
  /** Com alteração não salva, as abas travam: salvar ou descartar antes (como em Perfis de acesso). */
  travadas: boolean;
  fuso: string;
  perfis: PerfilDeAcesso[];
  onAba: (aba: AbaDosAlertas) => void;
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

/** Regra de renovação gravada em `regras_de_renovacao` (US-0098), de uma linha ou de um serviço. */
export interface RegraDeRenovacao {
  ligada: boolean;
  /** Dias antes da data de fim; nulo só quando desligada. */
  dias: number | null;
}

/** As regras gravadas da conta, pelo id da linha e pelo id do serviço. Sem regra vale o padrão. */
export interface RegrasDeRenovacao {
  linhas: Record<string, RegraDeRenovacao>;
  servicos: Record<string, RegraDeRenovacao>;
}

/** Uma linha de `regras_de_renovacao` como o banco grava (linha OU serviço). */
export interface LinhaDeRegraDeRenovacao {
  service_line_id: string | null;
  service_id: string | null;
  ligada: boolean;
  dias: number | null;
}

/** O que salvar da regra de renovação: as regras a gravar e os serviços que voltam a seguir a linha. */
export interface MudancasDaRenovacao {
  gravar: LinhaDeRegraDeRenovacao[];
  voltarALinha: string[];
}

/** Como o serviço segue a renovação: a regra da linha, um prazo próprio ou desligado (decisão 4). */
export enum ModoDoServico {
  LINHA = 'linha',
  PROPRIO = 'proprio',
  DESLIGADO = 'desligado',
}

export interface ServicoNaRenovacao {
  servicoId: string;
  nome: string;
  modo: ModoDoServico;
  /** Prazo próprio; guardado mesmo fora do modo próprio, para voltar a ele. */
  dias: number;
}

export interface LinhaNaRenovacao {
  linhaId: string;
  nome: string;
  ligada: boolean;
  dias: number;
  servicos: ServicoNaRenovacao[];
}

export interface LinhaDaRenovacaoProps {
  indice: number;
}

export interface ServicoDaRenovacaoProps {
  linha: number;
  indice: number;
}

export interface CampoDeDiasProps {
  valor: number;
  rotulo: string;
  disabled?: boolean;
  onChange: (dias: number) => void;
}

export interface FormularioDeAlertas {
  timesheet: AjustesDoTimesheet;
  avisos: AlertaDaConta[];
  /** US-0098: a regra de renovação, uma entrada por linha de serviço ativa. */
  renovacao: LinhaNaRenovacao[];
}
