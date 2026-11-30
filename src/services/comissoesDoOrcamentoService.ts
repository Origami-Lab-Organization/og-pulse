import { supabase } from '@/integrations/supabase/client';
import { linhaDaComissao } from '@/lib/budget/custosDoOrcamento';
import type { ComissaoPaga, ComissaoPagaDB } from '@/types/custosDoOrcamento';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const comissoes = () => supabase.from('budget_comissoes' as any);

/** Comissões pagas do orçamento (US-0063). */
export async function listarComissoes(budgetId: string): Promise<ComissaoPagaDB[]> {
  const { data, error } = await comissoes().select('*').eq('budget_id', budgetId).order('created_at');
  if (error) throw error;
  return (data ?? []) as unknown as ComissaoPagaDB[];
}

/** Grava a lista inteira: apaga a de antes e insere a nova. Sem lista na entrada, não mexe. */
export async function gravarComissoes(budgetId: string, lista: ComissaoPaga[] | undefined): Promise<void> {
  if (!lista) return;
  const { error: apagar } = await comissoes().delete().eq('budget_id', budgetId);
  if (apagar) throw apagar;
  if (lista.length === 0) return;
  const { error } = await comissoes().insert(lista.map((c) => linhaDaComissao(budgetId, c)));
  if (error) throw error;
}
