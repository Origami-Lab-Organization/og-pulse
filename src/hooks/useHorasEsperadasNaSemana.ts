import type { SupabaseClient } from '@supabase/supabase-js';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/** A RPC é nova e ainda não está nos tipos gerados. */
const db = supabase as unknown as SupabaseClient;

/** O esperado da própria semana (US-0071): a mesma conta do alerta ao gestor. */
export function useHorasEsperadasNaSemana(employeeId: string | undefined, semana: string, habilitado: boolean) {
  return useQuery({
    queryKey: ['horas-esperadas-na-semana', employeeId, semana],
    queryFn: async (): Promise<number> => {
      const { data, error } = await db.rpc('horas_esperadas_na_minha_semana', { p_employee_id: employeeId, p_semana: semana });
      if (error) throw error;
      return Number(data ?? 0);
    },
    enabled: habilitado && !!employeeId,
  });
}
