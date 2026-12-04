import type { FuncaoFalsa, TabelasFalsas as Tabelas } from './tipos';

/**
 * US-0095 — cancelar e desfazer no Supabase falso: as funções do banco mudam a conta fictícia como o
 * banco mudaria. Cancelado é marca: a fase fica; o desfazer tira a marca e guarda quem e quando.
 */

type Linha = Record<string, unknown>;

/** A pessoa logada no e2e (Rafael Costa, `employees.id`). */
const QUEM = 'emp-auth-rafael';
const MEIO_DIA_UTC = 'T12:00:00Z';

function projeto(tabelas: Tabelas, id: unknown): Linha {
  return (tabelas.projects ?? []).find((p) => p.id === id) as Linha;
}

export const FUNCOES_DO_CANCELAMENTO: Record<string, FuncaoFalsa> = {
  cancelar_projeto: (tabelas, corpo) => {
    Object.assign(projeto(tabelas, corpo.p_project_id), {
      cancelled_at: `${corpo.p_data}${MEIO_DIA_UTC}`, cancelled_by: QUEM, cancellation_reason: corpo.p_motivo,
      cancellation_notes: corpo.p_observacao ?? null, status: 'cancelled',
    });
    return null;
  },
  desfazer_cancelamento_do_projeto: (tabelas, corpo) => {
    Object.assign(projeto(tabelas, corpo.p_project_id), {
      cancelled_at: null, cancelled_by: null, cancellation_reason: null, cancellation_notes: null, status: 'active',
      cancelamento_desfeito_em: new Date().toISOString(), cancelamento_desfeito_por: QUEM,
    });
    return null;
  },
};
