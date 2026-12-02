import type { SupabaseClient } from '@supabase/supabase-js';
import { useQuery } from '@tanstack/react-query';
import { addDays, format, parseISO } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { diasDeFeriasNaSemana, type PeriodoDeFerias } from '@/lib/timesheet/diferencaDaSemana';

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

/**
 * Dias da própria semana (segunda a domingo) cobertos por férias aprovadas: a mesma fonte do
 * esperado. As horas desses dias não entram na comparação com o esperado.
 */
export function useDiasDeFeriasNaSemana(employeeId: string | undefined, semana: string, habilitado: boolean) {
  return useQuery({
    queryKey: ['dias-de-ferias-na-semana', employeeId, semana],
    queryFn: async (): Promise<Set<string>> => {
      const domingo = format(addDays(parseISO(semana), 6), 'yyyy-MM-dd');
      const { data, error } = await db
        .from('vacation_requests')
        .select('start_date, end_date')
        .eq('employee_id', employeeId)
        .eq('status', 'approved')
        .lte('start_date', domingo)
        .gte('end_date', semana);
      if (error) throw error;
      return diasDeFeriasNaSemana((data ?? []) as PeriodoDeFerias[], semana);
    },
    enabled: habilitado && !!employeeId,
  });
}
