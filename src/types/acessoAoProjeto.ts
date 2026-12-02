import type { CapabilityKey } from '@/lib/access/capabilities';
import type { ProjectWithRelations } from '@/types/project';

/**
 * O que a tela do projeto mostra conforme a capacidade (US-0087): a mesma pergunta que o banco faz.
 */

/** `can` do `useAuth`, só com o que a regra precisa. */
export type PerguntaDeCapacidade = (capacidade: CapabilityKey) => boolean;

/** As duas telas de `/projects/:id` (US-0086). */
export enum TelaDoProjeto {
  COMPLETA = 'completa',
  DO_MEMBRO = 'membro',
}

/** Abas da tela completa que só existem com `financeiro:ler`. */
export enum AbaFinanceiraDoProjeto {
  CUSTOS = 'costs',
  FINANCEIRO = 'financial',
}

/** A Visão Geral de quem não lê o financeiro: o projeto e a equipe do mês, sem nenhum valor. */
export interface VisaoGeralSemValoresProps {
  project: ProjectWithRelations;
  onNavigateToTab?: (tab: string) => void;
}
