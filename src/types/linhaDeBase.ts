import type { PortfolioDaLinha } from '@/lib/catalogo.constants';

/**
 * Linha de base do projeto sem orçamento (US-0094): o planejado fixado ao concluir o Planejamento.
 * Nunca muda; o planejado de hoje é comparado com ela, e a diferença é o desvio.
 */

export type OrigemDaLinhaDeBase = 'concluir_planejamento' | 'fixar_linha_de_base' | 'entrada_no_ar';

export interface LinhaDeBase {
  project_id: string;
  receita_prevista: number;
  custo_da_equipe: number;
  custos: number;
  horas: number;
  custos_por_categoria: Record<string, number>;
  origem: OrigemDaLinhaDeBase;
  fixada_em: string;
  fixada_por_nome: string | null;
}

/** O mínimo que a regra lê do projeto (card do portfólio e tela do projeto). */
export interface ProjetoDaLinhaDeBase {
  id: string;
  budget_id?: string | null;
  is_billable?: boolean | null;
  is_internal_product?: boolean | null;
  portfolio_stage?: string | null;
  /** A marca Cancelado (US-0095). */
  cancelled_at?: string | null;
}

/** O que a tela do projeto sabe da linha de base. */
export interface SituacaoDaLinhaDeBase {
  semOrcamento: boolean;
  linhaDeBase: LinhaDeBase | null;
  /** Sem orçamento, em andamento e sem linha de base: a pendência do sino. */
  pendente: boolean;
  carregando: boolean;
}

/** Uma linha do quadro Linha de base × Planejado (Visão Geral). */
export interface DesvioDaLinhaDeBase {
  rotulo: string;
  linhaDeBase: number;
  planejado: number;
  desvio: number;
  /** Desvio que piora o resultado (custo maior ou receita/resultado menor). */
  piora: boolean;
}

export interface PlanejadoDeHoje {
  receita: number;
  equipe: number;
  custos: number;
}

export interface MarcaSemOrcamentoProps {
  className?: string;
}

export interface LinhaDeBaseDoProjetoProps {
  linhaDeBase: LinhaDeBase;
  planejado: PlanejadoDeHoje;
}

export type PortfolioDaLinhaOuNada = PortfolioDaLinha | null | undefined;
