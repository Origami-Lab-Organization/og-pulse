import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { decidirAditivo, listarAditivos, registrarAditivo, vendasDeExpansao } from '@/services/aditivoService';
import type { EntradaDoAditivo } from '@/types/aditivo';

export function useAditivos(projectId: string) {
  return useQuery({ queryKey: ['project-aditivos', projectId], queryFn: () => listarAditivos(projectId) });
}

/** O orçamento aceito do projeto: o valor e as parcelas combinadas. */
export function useOrcamentoDoAditivo(budgetId: string | null) {
  return useQuery({
    queryKey: ['budget-do-aditivo', budgetId],
    enabled: !!budgetId,
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await supabase.from('budgets' as any).select('final_total, parcelas, taxes_percent, admin_expenses_percent').eq('id', budgetId!).maybeSingle();
      if (error) throw error;
      return data as unknown as { final_total: number; parcelas: number | null; taxes_percent: number; admin_expenses_percent: number } | null;
    },
  });
}

function useAoMudarOProjeto() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['project-aditivos'] });
    qc.invalidateQueries({ queryKey: ['project'] });
    qc.invalidateQueries({ queryKey: ['projects'] });
    qc.invalidateQueries({ queryKey: ['project-installments'] });
    qc.invalidateQueries({ queryKey: ['portfolio-projects'] });
    qc.invalidateQueries({ queryKey: ['portfolio-forecast'] });
  };
}

export function useRegistrarAditivo() {
  const { toast } = useToast();
  const aoMudar = useAoMudarOProjeto();
  return useMutation({
    mutationFn: (e: EntradaDoAditivo) => registrarAditivo(e),
    onSuccess: aoMudar,
    onError: (e: Error) => toast({ title: 'Não deu para registrar o aditivo', description: e.message, variant: 'destructive' }),
  });
}

export function useDecidirAditivo() {
  const { toast } = useToast();
  const aoMudar = useAoMudarOProjeto();
  return useMutation({
    mutationFn: (v: { id: string; aprovar: boolean; motivo: string | null }) => decidirAditivo(v.id, v.aprovar, v.motivo),
    onSuccess: aoMudar,
    onError: (e: Error) => toast({ title: 'Não deu para decidir o aditivo', description: e.message, variant: 'destructive' }),
  });
}

export function useVendasDeExpansao(de: string, ate: string) {
  const { employee } = useAuth();
  return useQuery({
    queryKey: ['vendas-de-expansao', employee?.tenant_id, de, ate],
    enabled: !!employee?.tenant_id,
    queryFn: () => vendasDeExpansao(employee!.tenant_id, de, ate),
  });
}
