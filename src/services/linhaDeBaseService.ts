import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { LinhaDeBase } from '@/types/linhaDeBase';

/**
 * Linha de base do projeto sem orçamento (US-0094). Leitura com `financeiro:ler` (RLS de
 * `project_linha_de_base`); a escrita é só do banco: o gatilho ao concluir o planejamento e a função
 * `fixar_linha_de_base`, para quem já está em andamento.
 */

// As tabelas e a função nasceram em 20261203200000, depois dos tipos gerados.
const db = supabase as unknown as SupabaseClient;

const COLUNAS =
  'project_id, receita_prevista, custo_da_equipe, custos, horas, custos_por_categoria, origem, fixada_em, fixada_por_nome';

const comoLinhaDeBase = (row: Record<string, unknown>): LinhaDeBase => ({
  ...(row as unknown as LinhaDeBase),
  receita_prevista: Number(row.receita_prevista ?? 0),
  custo_da_equipe: Number(row.custo_da_equipe ?? 0),
  custos: Number(row.custos ?? 0),
  horas: Number(row.horas ?? 0),
});

export async function buscarLinhaDeBase(projectId: string): Promise<LinhaDeBase | null> {
  const { data, error } = await db.from('project_linha_de_base').select(COLUNAS).eq('project_id', projectId).maybeSingle();
  if (error) throw error;
  return data ? comoLinhaDeBase(data as Record<string, unknown>) : null;
}

/** Quais destes projetos já têm linha de base (o sino do portfólio). */
export async function projetosComLinhaDeBase(projectIds: string[]): Promise<Set<string>> {
  if (!projectIds.length) return new Set();
  const { data, error } = await db.from('project_linha_de_base').select('project_id').in('project_id', projectIds);
  if (error) throw error;
  return new Set(((data ?? []) as { project_id: string }[]).map((row) => row.project_id));
}

/** "Concluir planejamento" de quem já está em andamento: fixa a linha de base; a fase não muda. */
export async function fixarLinhaDeBase(projectId: string): Promise<void> {
  const { error } = await db.rpc('fixar_linha_de_base', { p_project_id: projectId });
  if (error) throw error;
}
