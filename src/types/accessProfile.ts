/**
 * Perfis de acesso — papéis do tenant e as capacidades que cada um concede.
 *
 * O vocabulário de capacidades é imutável em runtime (semeado por migration; ver
 * ADR-0027), então `Capability` é dado lido, nunca escrito pela interface. O que a tela
 * edita é a matriz papel × capacidade e, quando necessário, a exceção por pessoa.
 */

/** Uma capacidade do vocabulário. `key` é o identificador usado por `has_capability`. */
export interface CapabilityDB {
  key: string;
  domain: string;
  label: string;
  /** Escopo em uma frase: o que inclui e, onde confunde, o que não inclui. */
  description: string | null;
  is_sensitive: boolean;
}

export interface TenantRoleDB {
  id: string;
  tenant_id: string;
  name: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface RoleCapabilityDB {
  role_id: string;
  capability: string;
  enabled: boolean;
  updated_at: string;
  updated_by: string | null;
}

export interface UserCapabilityOverrideDB {
  user_id: string;
  tenant_id: string;
  capability: string;
  enabled: boolean;
  reason: string | null;
  /** Último dia em que a exceção vale (AAAA-MM-DD, Brasília); nulo = sem prazo (US-0066). */
  valid_until: string | null;
  updated_at: string;
  updated_by: string | null;
}

/** Papel com a contagem de pessoas atribuídas — o que a listagem precisa mostrar. */
export interface TenantRoleWithUsage extends TenantRoleDB {
  people_count: number;
}

/** Capacidades agrupadas por domínio, para a grade não virar uma lista de 48 linhas. */
export interface CapabilityGroup {
  domain: string;
  capabilities: CapabilityDB[];
}

/** Rótulos de domínio para exibição. Nomenclatura das jornadas: Oportunidade/Pipeline. */
export const DOMAIN_LABELS: Record<string, string> = {
  configuracao: 'Configuração da empresa',
  financeiro: 'Financeiro de projeto',
  folha: 'Folha e remuneração',
  pessoas: 'Pessoas',
  comercial: 'Pipeline e comercial',
  // Domínio `prospeccao` (nome interno): as telas do Comercial desde a US-0100.
  prospeccao: 'Empresas e oportunidades',
  projeto: 'Projeto e portfólio',
  alocacao: 'Alocação',
  timesheet: 'Timesheet',
  ponto: 'Ponto',
  recrutamento: 'Recrutamento',
  estrategia: 'Estratégia',
  pessoal: 'Meu Espaço',
};

/** A capacidade que a invariante do banco protege — ver 20260902170000. */
export const PROFILE_ADMIN_CAPABILITY = 'pessoa:editar-papel';

/**
 * Uma exceção por pessoa, já com o nome de quem ela afeta e o rótulo da capacidade — a
 * listagem existe para tornar a exceção visível, e id cru não torna nada visível.
 */
export interface OverrideWithPerson extends UserCapabilityOverrideDB {
  nome: string;
  cargo: string;
  /** Nome do papel da pessoa, para a linha dizer de que perfil a exceção está desviando. */
  roleName: string | null;
  /** O papel da pessoa já concede esta capacidade? Define se a exceção é redundante. */
  grantedByRole: boolean;
}

/** O que o diálogo de nova exceção grava (US-0066: com prazo opcional). */
export interface NovaExcecao {
  userId: string;
  capability: string;
  enabled: boolean;
  reason: string;
  /** Último dia em que vale (AAAA-MM-DD); nulo = sem prazo. */
  validUntil: string | null;
}

/** Exceções de uma mesma capacidade. Muitas na mesma linha são sinal de perfil faltando. */
export interface OverrideGroup {
  capability: string;
  label: string;
  domain: string;
  is_sensitive: boolean;
  overrides: OverrideWithPerson[];
}

/**
 * A partir de quantas pessoas com a mesma exceção o ADR-0027 considera que falta um perfil
 * ("papéis que diferem em uma única capacidade provavelmente eram um papel mais um
 * override" — e o inverso também vale).
 */
export const OVERRIDE_CROWD_THRESHOLD = 3;

/** Uma pessoa do tenant e o perfil que ela tem hoje. */
export interface PersonWithRole {
  employeeId: string;
  /** `employees.auth_id` — é a chave do vínculo, porque perfil é de conta, não de cadastro. */
  userId: string;
  nome: string;
  cargo: string;
  status: string;
  roleId: string | null;
  /** Ainda não aceitou o convite: primeiro acesso pendente ou cadastro aguardando confirmação (US-0075). */
  convitePendente: boolean;
}

/** Situação das pessoas na aba Pessoas (US-0075). A tela abre em Ativas. */
export enum SituacaoDasPessoas {
  ATIVAS = 'ativas',
  EM_DESLIGAMENTO = 'em_desligamento',
  DESLIGADAS = 'desligadas',
  TODAS = 'todas',
}

/** As duas visões de Perfis de acesso (US-0075). O valor é o que vai em `?aba=` na URL. */
export enum AbaDosPerfis {
  PESSOAS = 'pessoas',
  CAPACIDADES = 'capacidades',
}

/** Perfil escolhido na tela e ainda não salvo: conta (`userId`) → perfil (`roleId`). */
export type AlteracoesDePerfil = Record<string, string>;

/** Uma troca de perfil a gravar. `nome` serve só para a mensagem de erro dizer de quem é. */
export interface AtribuicaoDePerfil {
  userId: string;
  roleId: string;
  nome: string;
}

/** Troca que o banco recusou, já com a mensagem em linguagem clara. */
export interface FalhaDeAtribuicao {
  userId: string;
  nome: string;
  mensagem: string;
}

/** O que aconteceu com cada troca de um salvar: as que gravaram e as recusadas. */
export interface ResultadoDasAtribuicoes {
  gravadas: string[];
  falhas: FalhaDeAtribuicao[];
}

/** Por que o perfil de uma linha não se troca na tela. O banco recusa os dois casos de qualquer jeito. */
export interface TravaDaPessoa {
  ehVoce: boolean;
  ehSuperAdmin: boolean;
  travada: boolean;
}

/** Quem está na tela e quem é o super-admin: o que decide se uma linha trava. */
export interface ContextoDaTrava {
  usuarioAtual: string | null;
  superAdminId: string | null;
}

/** Uma exceção vigente, resumida para o selo da linha da pessoa. */
export interface SeloDeExcecao {
  capability: string;
  rotulo: string;
  /** Último dia (AAAA-MM-DD); nulo = sem prazo. */
  prazo: string | null;
  /** `true` concede a capacidade; `false` revoga. */
  concede: boolean;
}
