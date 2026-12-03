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
  /** Quem gere o projeto decide a renovação e entrega o encerramento (US-0043), com ou sem valores. */
  podeGerir: boolean;
}

/**
 * O que a pessoa faz nas parcelas do projeto (aba Financeiro). `gerir`: criar, gerar, editar valor e
 * vencimento e apagar — quem gere o projeto, com `financeiro:editar`. `registrar`: marcar NF emitida
 * ou recebimento (o UPDATE da parcela) — quem gere, ou o financeiro com `financeiro:editar` e
 * `conciliacao:receber`, em qualquer projeto (Victor Couto, 02/12/2026; policy de 20261203100000).
 */
export interface AcessoAsParcelas {
  gerir: boolean;
  registrar: boolean;
}
