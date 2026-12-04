import { segueALinhaProjetos, estaEmAndamento } from '@/lib/encerramento';
import { comparePlanning, withResult } from '@/lib/projectPlanning';
import type { PortfolioAlert } from '@/types/portfolio';
import type { PlanningBreakdown, PlanningComparison } from '@/types/projectPlanning';
import type {
  DesvioDaLinhaDeBase,
  LinhaDeBase,
  PlanejadoDeHoje,
  PortfolioDaLinhaOuNada,
  ProjetoDaLinhaDeBase,
} from '@/types/linhaDeBase';

/**
 * Regra única da linha de base (US-0094), para o portfólio, a tela do projeto e o planejamento.
 * Espelha no banco `projeto_sem_orcamento` e `fixar_linha_de_base` (20261203200000).
 */

/** `?tab=` que abre o planejamento do projeto já em andamento sem linha de base. */
export const ABA_DO_PLANEJAMENTO = 'planejamento';

export const TEXTO_DA_PENDENCIA = 'Planejar e fixar a linha de base';

const CANCELADO = 'cancelled';

/**
 * Projeto de cliente da linha Projetos sem orçamento: o que tem linha de base. Fomento e Governo
 * (épico próprio), produto interno e projeto não faturável ficam de fora.
 */
export function semOrcamento(projeto: ProjetoDaLinhaDeBase, portfolioDaLinha: PortfolioDaLinhaOuNada): boolean {
  if (projeto.budget_id || projeto.is_billable === false || projeto.is_internal_product) return false;
  return segueALinhaProjetos(portfolioDaLinha);
}

/** Sem orçamento, em andamento (Entrega de Valor ou Encerramento) e ainda sem linha de base. */
export function linhaDeBasePendente(
  projeto: ProjetoDaLinhaDeBase,
  portfolioDaLinha: PortfolioDaLinhaOuNada,
  temLinhaDeBase: boolean,
): boolean {
  if (temLinhaDeBase || projeto.status === CANCELADO) return false;
  return semOrcamento(projeto, portfolioDaLinha) && estaEmAndamento(projeto);
}

export const linkDoPlanejamento = (projectId: string) => `/projects/${projectId}?tab=${ABA_DO_PLANEJAMENTO}`;

/** A pendência do sino, que leva ao planejamento. */
export function pendenciaDaLinhaDeBase(
  projeto: ProjetoDaLinhaDeBase,
  portfolioDaLinha: PortfolioDaLinhaOuNada,
  temLinhaDeBase: boolean,
): PortfolioAlert[] {
  return alertaDaLinhaDeBase(projeto.id, linhaDeBasePendente(projeto, portfolioDaLinha, temLinhaDeBase));
}

/** O destino do clique no card: o da primeira pendência com link, senão o projeto. */
export function destinoDoCard(projectId: string, alertas: PortfolioAlert[]): string {
  return alertas.find((alerta) => alerta.href)?.href ?? `/projects/${projectId}`;
}

/** A linha de base no formato do orçado do planejamento (sem comissão: o projeto não tem orçamento). */
export function breakdownDaLinhaDeBase(linhaDeBase: LinhaDeBase): PlanningBreakdown {
  return {
    contract: Number(linhaDeBase.receita_prevista),
    commission: 0,
    labor: Number(linhaDeBase.custo_da_equipe),
    costs: Number(linhaDeBase.custos),
  };
}

const linha = (rotulo: string, base: number, planejado: number, custo: boolean): DesvioDaLinhaDeBase => {
  const desvio = planejado - base;
  return { rotulo, linhaDeBase: base, planejado, desvio, piora: custo ? desvio > 0 : desvio < 0 };
};

const centavos = (valor: number) => Math.round(valor * 100) / 100;

/** Receita, Equipe, Custos e Resultado: linha de base × planejado de hoje, e o desvio. */
export function desviosDaLinhaDeBase(linhaDeBase: LinhaDeBase, planejado: PlanejadoDeHoje): DesvioDaLinhaDeBase[] {
  const base = withResult(breakdownDaLinhaDeBase(linhaDeBase));
  const hoje = withResult({ contract: planejado.receita, commission: 0, labor: planejado.equipe, costs: planejado.custos });
  return [
    linha('Receita', base.contract, hoje.contract, false),
    linha('Equipe', base.labor, hoje.labor, true),
    linha('Custos', base.costs, hoje.costs, true),
    linha('Resultado', base.result, hoje.result, false),
  ].map((item) => ({ ...item, desvio: centavos(item.desvio), piora: centavos(item.desvio) !== 0 && item.piora }));
}

/**
 * Planejado × referência: o orçado; sem orçamento, a linha de base. Contra a linha de base o desvio
 * aparece, mas não pede a aprovação do admin, que é só do planejado abaixo do orçado.
 */
export function compararComAReferencia(
  planejado: PlanningBreakdown,
  orcado: PlanningBreakdown | null,
  linhaDeBase: LinhaDeBase | null,
): PlanningComparison {
  if (orcado) return { ...comparePlanning(planejado, orcado), referencia: 'orcado' };
  if (!linhaDeBase) return comparePlanning(planejado, null);
  return { ...comparePlanning(planejado, breakdownDaLinhaDeBase(linhaDeBase)), shortfall: 0, referencia: 'linha_de_base' };
}

/** O nome da coluna da referência no planejamento. */
export const rotuloDaReferencia = (comparacao: PlanningComparison) =>
  comparacao.referencia === 'linha_de_base' ? 'Linha de base' : 'Orçado';

/** A pendência na Visão Geral do projeto aberto (a mesma do sino do card). */
export const alertaDaLinhaDeBase = (projectId: string, pendente: boolean): PortfolioAlert[] =>
  pendente ? [{ level: 'attention', text: TEXTO_DA_PENDENCIA, href: linkDoPlanejamento(projectId) }] : [];
