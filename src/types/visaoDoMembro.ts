/**
 * Visão do membro (US-0086): o projeto para quem está alocado sem gerenciá-lo — sem horas dos
 * colegas e sem nenhum custo/hora, nem o próprio.
 */
import type { ProjectWithRelations } from '@/types/project';

/** O que `projectService.getById` traz do projeto. */
export enum ProjecaoDoProjeto {
  /** Tudo, como o GP e quem lê o financeiro sempre viram. */
  COMPLETA = 'completa',
  /** Sem custo/hora, salário, parcelas, fornecedores e materiais: a do membro. */
  DO_MEMBRO = 'do_membro',
}

/** As abas da tela do membro, na ordem do protótipo. */
export enum AbaDoMembro {
  VISAO_GERAL = 'overview',
  OBJETIVOS = 'okrs',
  ROADMAP = 'roadmap',
  EQUIPE = 'team',
  STAKEHOLDERS = 'stakeholders',
  ATIVIDADES = 'activities',
  ARQUIVOS = 'files',
  EMAILS = 'emails',
  REUNIOES = 'reunioes',
}

/** Estágios do portfólio que mudam a tela do membro (`projects.portfolio_stage`). */
export enum EstagioDoProjeto {
  PLANEJAMENTO = 'planning',
  CONCLUIDO = 'completed',
}

/** O que a tela do membro mostra, decidido a partir das leituras. */
export enum EstadoDaTelaDoMembro {
  CARREGANDO = 'carregando',
  FALHOU = 'falhou',
  SEM_ACESSO = 'sem_acesso',
  PRONTA = 'pronta',
}

/** Status de marco que importa à visão do membro (`project_milestones.status`). */
export enum StatusDoMarco {
  CONCLUIDO = 'completed',
}

/** Uma pessoa da equipe, como `equipe_do_projeto` devolve: sem horas, sem custo. */
export interface PessoaDaEquipe {
  employeeId: string;
  nome: string;
  cargo: string | null;
  fotoUrl: string | null;
  papel: string | null;
  gerente: boolean;
}

/** Linha crua de `equipe_do_projeto`. */
export interface PessoaDaEquipeDB {
  employee_id: string;
  nome: string;
  cargo: string | null;
  foto_url: string | null;
  papel: string | null;
  gerente: boolean;
}

/** Linha crua de `minhas_horas_nos_projetos`. */
export interface MinhasHorasDB {
  project_id: string;
  planejado_total: number | string;
  lancado_total: number | string;
  planejado_no_mes: number | string;
  lancado_no_mes: number | string;
}

/** As horas da própria pessoa num projeto: total e do mês corrente. */
export interface MinhasHoras {
  planejadoTotal: number;
  lancadoTotal: number;
  planejadoNoMes: number;
  lancadoNoMes: number;
}

export interface MarcoDoProjeto {
  titulo: string;
  data: string;
  status: string;
  concluidoEm: string | null;
}

export interface ObjetivoDoProjeto {
  id: string;
  objective: string;
  keyResults: { description: string; progress: number }[];
}

export interface StakeholderDoProjeto {
  name: string;
  role: string;
  organization: string | null;
  jobTitle: string | null;
  email: string | null;
  phone: string | null;
}

export interface FaseDoRoadmap {
  title: string;
  deliverables: string | null;
  startDate: string;
  endDate: string;
  status: string;
  completedDate: string | null;
}

/** O que a tela do membro carrega além do projeto (getById na projeção do membro). */
export interface DadosDoMembro {
  equipe: PessoaDaEquipe[];
  marcos: MarcoDoProjeto[];
  objetivos: ObjetivoDoProjeto[];
  stakeholders: StakeholderDoProjeto[];
  roadmap: FaseDoRoadmap[];
  minhasHoras: MinhasHoras;
}

/** Para onde aponta o caminho no topo do projeto. */
export interface TrilhaDoProjeto {
  label: string;
  href: string;
}

/** Os campos do projeto que o cabeçalho mostra. */
export type CabecalhoDoProjetoDados = Pick<
  ProjectWithRelations,
  'name' | 'portfolio_stage' | 'status' | 'is_internal_product' | 'client' | 'service_line' | 'manager' | 'start_date' | 'end_date' | 'is_continuous'
>;

export interface VisaoDoMembroProps {
  project: ProjectWithRelations;
  dados: DadosDoMembro;
  employeeId: string | undefined;
  mesDeReferencia: Date;
}

export interface VisaoGeralDoMembroProps {
  project: Pick<ProjectWithRelations, 'description' | 'portfolio_stage' | 'end_date' | 'is_continuous'>;
  dados: Pick<DadosDoMembro, 'equipe' | 'marcos' | 'minhasHoras'>;
  employeeId: string | undefined;
  mesDeReferencia: Date;
}

export interface EquipeDoMembroProps {
  equipe: PessoaDaEquipe[];
  employeeId: string | undefined;
}
