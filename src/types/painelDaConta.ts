import type { ReactNode } from 'react';
import type { CapabilityRequirement } from '@/lib/access/capabilities';

/**
 * Contratos do painel da conta (US-0068): a Visão geral das Configurações com a conta pronta.
 * Os dados vêm das RPCs `painel_da_conta` e `painel_da_conta_do_super_admin` e da tabela
 * `alteracoes_de_configuracao`. Regras de texto em `src/lib/configuracoes/painelDaConta.ts`.
 */

export const TipoDePendencia = {
  DAS: 'das',
  ALIQUOTA: 'aliquota',
  FERIADOS: 'feriados',
  PRECOS: 'precos',
  PONTO: 'ponto',
  EXCECOES: 'excecoes',
} as const;
export type TipoDePendencia = (typeof TipoDePendencia)[keyof typeof TipoDePendencia];

export const AvisoAutomatico = {
  NF: 'nf',
  PAGAMENTO: 'pagamento',
  PONTO: 'ponto',
  TIMESHEET: 'timesheet',
  RETOMAR: 'retomar',
  ACOMPANHADA: 'acompanhada',
} as const;
export type AvisoAutomatico = (typeof AvisoAutomatico)[keyof typeof AvisoAutomatico];

export const PlanoDaConta = {
  TESTE: 'trial',
  ATIVO: 'active',
} as const;
export type PlanoDaConta = (typeof PlanoDaConta)[keyof typeof PlanoDaConta];

/** Situação de uma integração no painel. */
export const SituacaoDaIntegracao = {
  CONECTADA: 'conectada',
  COM_ERRO: 'com-erro',
  RECONECTAR: 'reconectar',
  DESLIGADA: 'desligada',
} as const;
export type SituacaoDaIntegracao = (typeof SituacaoDaIntegracao)[keyof typeof SituacaoDaIntegracao];

/** Uma pendência do mês. Os campos opcionais dependem do tipo. */
export interface PendenciaDoMes {
  tipo: TipoDePendencia;
  /** DAS: primeiro dia do mês de apuração. */
  apuracao?: string;
  vencimento?: string;
  /** Alíquota: última atualização. */
  atualizada_em?: string;
  /** Feriados: o ano seguinte e quantos há. */
  ano?: number;
  nacionais?: number;
  locais?: number;
  /** Preços e exceções. */
  quantidade?: number;
  papeis?: { papel: string; senioridade: string }[];
  /** Ponto: primeiro dia do mês a fechar. */
  mes?: string;
  /** Exceções: a que vence primeiro. */
  vence_em?: string;
  pessoa?: string | null;
  capacidade?: string;
}

export interface AdocaoDaConta {
  ativos: number;
  entraram: number;
}

export interface PerfilNoPainel {
  perfil: string;
  pessoas: number;
  /** Domínios de capacidade sensível (`capabilities.domain`) que o perfil vê. */
  sensiveis: string[];
}

export interface PerfisNoPainel {
  perfis: PerfilNoPainel[];
  excecoes: { ativas: number; sensiveis: number };
}

export interface PessoaDesligada {
  employee_id: string;
  nome: string;
  desde: string | null;
}

export interface PessoaSemAcesso {
  employee_id: string;
  nome: string;
  ultimo_acesso: string | null;
}

export interface ConvitePendente {
  employee_id: string;
  nome: string;
  convidado_em: string;
}

export interface AcessoDaConta {
  desligados: PessoaDesligada[];
  sem_acesso: PessoaSemAcesso[];
  convites: ConvitePendente[];
}

export interface IntegracoesDaConta {
  conta_azul: { status: string; sincronizou_em: string | null; erro: string | null } | null;
  onedrive: { pasta: string; ligada_em: string } | null;
  teams: { reunioes: number; verificou_em: string | null; erro: string | null } | null;
}

export interface AvisoNoPainel {
  aviso: AvisoAutomatico;
  ultimo_envio: string | null;
  na_semana: number;
  ligado: boolean;
  /** O aviso deveria ter saído e não saiu: o agendamento parou. */
  parado: boolean;
}

export interface PainelDaConta {
  hoje: string;
  pendencias: PendenciaDoMes[];
  adocao: AdocaoDaConta;
  perfis: PerfisNoPainel;
  acesso: AcessoDaConta;
  integracoes: IntegracoesDaConta;
  avisos: AvisoNoPainel[];
}

export interface AdministradorDaConta {
  user_id: string;
  nome: string;
  perfil: string | null;
  super_admin: boolean;
}

export interface ContaDoSuperAdmin {
  plano: PlanoDaConta;
  fim_do_teste: string | null;
  plano_desde: string | null;
  pessoas_ativas: number;
  administradores: AdministradorDaConta[];
}

export interface AlteracaoDeConfiguracao {
  id: string;
  area: string;
  resumo: string;
  autorNome: string | null;
  permissao: boolean;
  quando: string;
}

/** Linha de uma pendência já pronta para a tela. */
export interface LinhaDePendencia {
  chave: string;
  titulo: string;
  detalhe: string | null;
  acao: string;
  url: string;
  /** Quem vê o botão: a tela que resolve exige esta capacidade. */
  capacidade: CapabilityRequirement;
}

/** Linha de integração já pronta para a tela. */
export interface LinhaDeIntegracao {
  nome: string;
  detalhe: string | null;
  situacao: SituacaoDaIntegracao;
}

// Props dos blocos do painel.

export interface ContaDoSuperAdminProps {
  conta: ContaDoSuperAdmin | undefined;
  carregando: boolean;
}

export interface PainelDaContaProps {
  painel: PainelDaConta;
}

export interface CartaoDePendenciasProps {
  pendencias: PendenciaDoMes[];
  hoje: string;
}

export interface CartaoDeAdocaoProps {
  adocao: AdocaoDaConta;
}

export interface CartaoDePerfisProps {
  perfis: PerfisNoPainel;
}

export interface CartaoDeAcessoProps {
  acesso: AcessoDaConta;
  hoje: string;
}

export interface CartaoDeIntegracoesProps {
  integracoes: IntegracoesDaConta;
  hoje: string;
}

export interface CartaoDeAvisosProps {
  avisos: AvisoNoPainel[];
  hoje: string;
}

export interface CartaoDeAlteracoesProps {
  hoje: string;
}

export interface MedidorProps {
  valor: number;
  total: number;
  rotulo: string;
}

export interface DesativarAcessoDialogProps {
  pessoa: PessoaSemAcesso | null;
  onOpenChange: (open: boolean) => void;
}

export interface LinhaDoCartaoProps {
  children: ReactNode;
  /** Botão ou pílula à direita. */
  acao?: ReactNode;
}

export interface PrimeiraLinhaProps {
  habilitado: boolean;
}

export interface DetalheProps {
  children: ReactNode;
}

export interface DadoDoCartaoProps {
  rotulo: string;
  valor: string | null;
  mono?: boolean;
}

export interface CorpoDoPlanoProps {
  conta: ContaDoSuperAdmin;
}

export interface SeloSensivelProps {
  texto: string | null;
}

export interface BotaoDaFichaProps {
  employeeId: string;
  pode: boolean;
}

export interface UltimoEnvioProps {
  aviso: AvisoNoPainel;
  hoje: string;
}
