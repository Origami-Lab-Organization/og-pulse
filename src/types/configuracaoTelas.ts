import type { Holiday } from '@/types/holiday';
import type { CostCenter } from '@/types/costCenter';
import type { OverrideWithPerson } from '@/types/accessProfile';

/** Contratos das telas de Configurações redesenhadas (US-0069). */

export interface FeriadoNoAno {
  feriado: Holiday;
  data: Date;
}

export interface ConteudoDosCentrosProps {
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  visible: CostCenter[];
  usos: Record<string, import('@/types/costCenter').UsoDoCentro>;
  canEdit: boolean;
  onEdit: (costCenter: CostCenter) => void;
  onToggleActive: (costCenter: CostCenter) => void;
}

/** Uma exceção com a capacidade a que pertence (nome amigável e se é dado sensível). */
export interface LinhaDeExcecao {
  grupo: { label: string; is_sensitive: boolean };
  o: OverrideWithPerson;
}

export interface ConteudoDasExcecoesProps {
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  linhas: LinhaDeExcecao[];
  actorNames: Map<string, string>;
  onRemover: (o: OverrideWithPerson) => void;
}

/** Uma linha da tabela de encargos: os campos do perfil de folha que ela mostra. */
export interface LinhaDeEncargo {
  rotulo: string;
  clt: string;
  prolabore?: string;
  no13: string;
  nasFerias: string;
}

export interface CampoPercentualProps {
  id: string;
  rotulo: string;
  valor: string;
  onChange: (campo: string, valor: string) => void;
  /** Diferente da versão vigente: o campo fica marcado (US-0070). */
  mudou?: boolean;
}

/** Situação de uma versão dos encargos na lista de versões (US-0070). */
export enum SituacaoDaVersao {
  AO_SALVAR = 'Ao salvar',
  AGENDADA = 'Agendada',
  VIGENTE = 'Vigente',
  ANTERIOR = 'Anterior',
}

export interface LinhaDaVersaoDeEncargos {
  effectiveFrom: string;
  situacao: SituacaoDaVersao;
}

export interface VersoesDosEncargosProps {
  /** Vigências gravadas, da mais recente para a mais antiga. */
  vigencias: string[];
  /** Vigência da alteração não salva; nula sem alteração. */
  aSalvar: string | null;
}

/** Uma linha da grade de preços: o papel e a tarifa de cada senioridade. */
export interface LinhaDaGradeDePrecos {
  papel: string;
  celulas: Record<string, import('@/types/roleRate').RoleRateDB | undefined>;
}

/** Capacidades habilitadas, por perfil, como estão gravadas. */
export type CelulasDaMatriz = ReadonlyMap<string, ReadonlySet<string>>;

/** Alterações ainda não salvas: perfil → capacidade → marcada. */
export type AlteracoesDaMatriz = Record<string, Record<string, boolean>>;

export interface MatrizDePerfisProps {
  roles: import('@/types/accessProfile').TenantRoleWithUsage[];
  groups: import('@/types/accessProfile').CapabilityGroup[];
  gravado: CelulasDaMatriz;
  alteracoes: AlteracoesDaMatriz;
  onAlternar: (roleId: string, capability: string) => void;
  onAbrirPerfil: (roleId: string) => void;
  /** Com alteração pendente, abrir a gaveta do perfil fica bloqueado (duas edições do mesmo perfil). */
  bloquearGaveta: boolean;
  /** Super-admin da conta (US-0066): coluna travada, com tudo marcado. Nulo quando a conta não tem. */
  superAdmin: SuperAdminNaMatriz | null;
}

export interface SuperAdminNaMatriz {
  /** "você" quando é quem está na tela; senão o nome da pessoa. */
  rotulo: string;
}

export type CampoPercentualFinanceiro =
  | 'admin_expenses_percent'
  | 'taxes_percent'
  | 'commission_percent'
  | 'net_margin_percent'
  | 'gross_margin_target_percent';

export interface CampoPercentualDoFormProps {
  // O formulário do Financeiro é dono do tipo; aqui basta o controle do react-hook-form.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  control: import('react-hook-form').Control<any>;
  nome: CampoPercentualFinanceiro;
  rotulo: string;
  /** Impostos vêm de Financeiro › Impostos (US-0072): aqui só se lê. */
  somenteLeitura?: boolean;
}

export interface ParteDoPreco {
  rotulo: string;
  /** Em % do preço de venda. */
  valor: number;
  cor: string;
}

export interface ComposicaoDoPrecoProps {
  partes: ParteDoPreco[];
  fator: string;
}

export interface FinancialSettingsFormProps {
  /** Cartões que ficam na coluna da direita, abaixo da meta de projeto (metas do portfólio). */
  children?: import('react').ReactNode;
}
