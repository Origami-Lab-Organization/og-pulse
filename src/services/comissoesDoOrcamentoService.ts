import { supabase } from '@/integrations/supabase/client';
import { comissaoIncompleta, linhaDaComissao } from '@/lib/budget/custosDoOrcamento';
import type { ComissaoPaga, ComissaoPagaDB } from '@/types/custosDoOrcamento';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const comissoes = () => supabase.from('budget_comissoes' as any);

/** Comissões pagas do orçamento (US-0063). */
export async function listarComissoes(budgetId: string): Promise<ComissaoPagaDB[]> {
  const { data, error } = await comissoes().select('*').eq('budget_id', budgetId).order('created_at');
  if (error) throw error;
  return (data ?? []) as unknown as ComissaoPagaDB[];
}

/** Mesmo sentido dos CHECK `budget_comissoes_beneficiario_valido` e `budget_comissoes_forma_valida`. */
export const ERRO_COMISSAO_INCOMPLETA = 'Comissão paga sem beneficiário ou sem valor.';

/**
 * Grava a lista inteira: apaga a de antes e insere a nova. Sem lista na entrada, não mexe. Não há
 * transação entre o delete e o insert: a lista é conferida antes, para uma comissão incompleta não
 * apagar as gravadas.
 */
export async function gravarComissoes(budgetId: string, lista: ComissaoPaga[] | undefined): Promise<void> {
  if (!lista) return;
  if (lista.some(comissaoIncompleta)) throw new Error(ERRO_COMISSAO_INCOMPLETA);
  const { error: apagar } = await comissoes().delete().eq('budget_id', budgetId);
  if (apagar) throw apagar;
  if (lista.length === 0) return;
  const { error } = await comissoes().insert(lista.map((c) => linhaDaComissao(budgetId, c)));
  if (error) throw error;
}
