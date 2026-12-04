import { PORTFOLIO_STAGE } from '@/types/portfolio';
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

/** A marca Cancelado. */
export const estaCancelado = (projeto: Pick<ProjetoNaSituacao, 'cancelled_at'>): boolean => Boolean(projeto.cancelled_at);

/** Em andamento: nem Concluído nem Cancelado. */
export const emAndamento = (projeto: Pick<ProjetoNaSituacao, 'portfolio_stage' | 'cancelled_at'>): boolean =>
  !estaCancelado(projeto) && projeto.portfolio_stage !== PORTFOLIO_STAGE.COMPLETED;

/**
 * A mesma regra na consulta do PostgREST. `tabela` é o nome do embed quando o filtro é sobre o
 * projeto de outra tabela (`projects!inner(...)` → `'projects'`).
 */
export function soEmAndamento<Q>(consulta: Q, tabela?: string): Q {
  // Sem restringir Q: o construtor do supabase-js estoura a inferência ("excessively deep").
  const prefixo = tabela ? `${tabela}.` : '';
  const filtrada = (consulta as unknown as ConsultaFiltravel).neq(`${prefixo}portfolio_stage`, PORTFOLIO_STAGE.COMPLETED);
  return filtrada.is(`${prefixo}cancelled_at`, null) as unknown as Q;
}

/** A mesma regra dentro de um `or` do PostgREST (ex.: o filtro de clientes). */
export const EM_ANDAMENTO_NO_OR = `and(portfolio_stage.neq.${PORTFOLIO_STAGE.COMPLETED},cancelled_at.is.null)`;

/** Concluído (e não cancelado) dentro de um `or` do PostgREST, desde uma data de conclusão. */
export const concluidoDesdeNoOr = (desde: string) =>
  `and(portfolio_stage.eq.${PORTFOLIO_STAGE.COMPLETED},cancelled_at.is.null,completed_date.gte.${desde})`;

/** Cancelado desde uma data (a da marca) dentro de um `or` do PostgREST. */
export const canceladoDesdeNoOr = (desde: string) => `cancelled_at.gte.${desde}`;
