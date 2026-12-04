import type { ConsultaFiltravel, ProjetoNaSituacao } from '@/types/situacaoDoProjeto';

/**
 * A regra única de projeto em andamento (US-0095, Victor Couto, 25/11 e 03/12/2026): nem Concluído
 * nem Cancelado. Cancelado é uma marca (`cancelled_at` preenchido), não uma fase: o projeto guarda a
 * fase em que estava. Não existe pausado.
 *
 * É a mesma regra do banco (`projeto_em_andamento`) e do chat (`apps/mcp-drive/src/situacao.ts`; o
 * MCP de Prospecção importa este arquivo). Alocação, kanban pessoal, carteira e filtro de clientes,
 * Minha área, timesheet e Portfólio perguntam por aqui. O status antigo (`projects.status`) só existe
 * até a contração: ninguém deve lê-lo.
 */

export const ROTULO_DO_CANCELADO = 'Cancelado';

/**
 * As fases gravadas (`projects.portfolio_stage`) e os nomes delas, os mesmos de `PORTFOLIO_STAGE` e
 * `PORTFOLIO_STAGE_LABELS` (o teste confere). Aqui sem importar `@/types/portfolio`, que puxa hooks:
 * o MCP de Prospecção importa este arquivo.
 */
const CONCLUIDO = 'completed';
const PLANEJAMENTO = 'planning';
export const NOME_DA_FASE_GRAVADA: Readonly<Record<string, string>> = {
  planning: 'Planejamento',
  value_delivery: 'Entrega de Valor',
  results_presentation: 'Encerramento',
  learning_case: 'Encerramento',
  completed: 'Concluído',
};

/** A marca Cancelado. */
export const estaCancelado = (projeto: Pick<ProjetoNaSituacao, 'cancelled_at'>): boolean => Boolean(projeto.cancelled_at);

/** Em andamento: nem Concluído nem Cancelado. */
export const emAndamento = (projeto: Pick<ProjetoNaSituacao, 'portfolio_stage' | 'cancelled_at'>): boolean =>
  !estaCancelado(projeto) && projeto.portfolio_stage !== CONCLUIDO;

/**
 * A mesma regra na consulta do PostgREST. `tabela` é o nome do embed quando o filtro é sobre o
 * projeto de outra tabela (`projects!inner(...)` → `'projects'`).
 */
export function soEmAndamento<Q>(consulta: Q, tabela?: string): Q {
  // Sem restringir Q: o construtor do supabase-js estoura a inferência ("excessively deep").
  const prefixo = tabela ? `${tabela}.` : '';
  const filtrada = (consulta as unknown as ConsultaFiltravel).neq(`${prefixo}portfolio_stage`, CONCLUIDO);
  return filtrada.is(`${prefixo}cancelled_at`, null) as unknown as Q;
}

/**
 * A situação pela fase gravada, sem a data de fim (a relação da empresa e o MCP de Prospecção, que
 * não leem o fim): "Cancelado" com a marca; senão, o nome da fase (as duas antigas são Encerramento).
 */
export function situacaoPelaFaseGravada(faseGravada: string | null | undefined, cancelado: boolean): string {
  if (cancelado) return ROTULO_DO_CANCELADO;
  const fase = faseGravada || PLANEJAMENTO;
  return NOME_DA_FASE_GRAVADA[fase] ?? fase;
}

/** A mesma regra dentro de um `or` do PostgREST (ex.: o filtro de clientes). */
export const EM_ANDAMENTO_NO_OR = `and(portfolio_stage.neq.${CONCLUIDO},cancelled_at.is.null)`;

/** Concluído (e não cancelado) dentro de um `or` do PostgREST, desde uma data de conclusão. */
export const concluidoDesdeNoOr = (desde: string) =>
  `and(portfolio_stage.eq.${CONCLUIDO},cancelled_at.is.null,completed_date.gte.${desde})`;

/** Cancelado desde uma data (a da marca) dentro de um `or` do PostgREST. */
export const canceladoDesdeNoOr = (desde: string) => `cancelled_at.gte.${desde}`;
