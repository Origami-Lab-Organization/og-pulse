import { supabase } from '@/integrations/supabase/client';
import type { AditivoDB, EntradaDoAditivo, VendaDeExpansao } from '@/types/aditivo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const aditivos = () => supabase.from('project_aditivos' as any);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (nome: string, args: Record<string, unknown>) => supabase.rpc(nome as any, args as any);

/** Aditivos do projeto (US-0064): lê quem tem financeiro:ler (RLS). */
export async function listarAditivos(projectId: string): Promise<AditivoDB[]> {
  const { data, error } = await aditivos().select('*').eq('project_id', projectId).order('registrado_em', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as AditivoDB[];
}

export async function registrarAditivo(e: EntradaDoAditivo): Promise<string> {
  const { data, error } = await rpc('registrar_aditivo', {
    p_project_id: e.projectId, p_valor: e.valor, p_custo: e.custo, p_horas: e.horas, p_parcelas: e.parcelas, p_motivo: e.motivo,
  });
  if (error) throw error;
  return data as unknown as string;
}

export async function decidirAditivo(id: string, aprovar: boolean, motivo: string | null): Promise<void> {
  const { error } = await rpc('decidir_aditivo', { p_id: id, p_aprovar: aprovar, p_motivo: motivo });
  if (error) throw error;
}

export async function vendasDeExpansao(tenantId: string, de: string, ate: string): Promise<VendaDeExpansao[]> {
  const { data, error } = await rpc('vendas_de_expansao', { p_tenant_id: tenantId, p_de: de, p_ate: ate });
  if (error) throw error;
  return (data ?? []) as unknown as VendaDeExpansao[];
}
