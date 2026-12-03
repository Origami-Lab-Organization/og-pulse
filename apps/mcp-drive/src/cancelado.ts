/**
 * Projeto cancelado no chat (US-0088): a hora planejada conta até a data do cancelamento. No mês
 * do cancelamento, a proporção dos dias corridos até a data (80 h × 17/31 ≈ 44 h); depois, nada.
 * É a mesma regra do app (`src/lib/projetoCancelado.ts`) e do banco
 * (`fracao_do_mes_ate_o_cancelamento`); o MCP é um pacote à parte e não importa o app.
 */

export interface ProjetoTalvezCancelado {
  status: string | null;
  cancelled_at: string | null;
}

/** O dia do cancelamento (`yyyy-MM-dd`) em São Paulo, onde o banco também lê a data. */
export function diaDoCancelamento(cancelledAt: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(cancelledAt));
}

/** Quanto do planejado de um mês (1–12) conta: 1 se não cancelado; 0 cancelado sem data. */
export function fracaoDoMesAteOCancelamento(projeto: ProjetoTalvezCancelado | null, ano: number, mes: number): number {
  if (projeto?.status !== 'cancelled') return 1;
  if (!projeto.cancelled_at) return 0;
  const dia = diaDoCancelamento(projeto.cancelled_at);
  const doMes = `${ano}-${String(mes).padStart(2, '0')}`;
  if (doMes < dia.slice(0, 7)) return 1;
  if (doMes > dia.slice(0, 7)) return 0;
  return Number(dia.slice(8, 10)) / new Date(ano, mes, 0).getDate();
}
