import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { ProjectMemberMonthDB } from '@/types/project';
import { leituraComCusto } from '@/services/custoDaHoraService';
import { FonteComCusto } from '@/types/custoDaHora';

/** Horas planejadas por membro/mês (modelo legado). Também usado pelo portfólio. */
export async function fetchProjectMemberMonths(projectMemberIds: string[]): Promise<ProjectMemberMonthDB[]> {
  if (projectMemberIds.length === 0) return [];
  // O custo do planejado vem da view: a tabela não entrega `cost_per_hour` (US-0086, ADR-0059).
  // Quem usa (custos do projeto, forecast do portfólio) é quem lê o financeiro.
  const { data, error } = await leituraComCusto(FonteComCusto.PLANEJADO_LEGADO)
    .select('id, project_member_id, month_number, hours, cost_per_hour')
    .in('project_member_id', projectMemberIds)
    .order('month_number', { ascending: true });

  if (error) throw error;
  return data as ProjectMemberMonthDB[];
}

export const useProjectMemberMonths = (projectMemberIds: string[]) => {
  return useQuery({
    queryKey: ['project-member-months', projectMemberIds],
    queryFn: () => fetchProjectMemberMonths(projectMemberIds),
    enabled: projectMemberIds.length > 0,
  });
};

export const useUpsertMemberMonth = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      projectMemberId,
      monthNumber,
      hours,
    }: {
      projectMemberId: string;
      monthNumber: number;
      hours: number;
    }) => {
      const { data, error } = await supabase
        .from('project_member_months')
        .upsert(
          {
            project_member_id: projectMemberId,
            month_number: monthNumber,
            hours,
          },
          { onConflict: 'project_member_id,month_number' }
        )
        .select('id, project_member_id, month_number, hours')
        .single();

      if (error) throw error;
      
      const { data: member, error: memberError } = await supabase
        .from('project_members')
        .select('employee_id')
        .eq('id', projectMemberId)
        .single();

      if (memberError) throw memberError;

      if (member?.employee_id) {
        const { error: recalcError } = await (supabase as any).rpc('recalculate_employee_cost_snapshots', {
          p_employee_id: member.employee_id,
        });

        if (recalcError) throw recalcError;
      }

      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-member-months'] });
      queryClient.invalidateQueries({ queryKey: ['project'] });
      queryClient.invalidateQueries({ queryKey: ['allocation-employee-month-summary'] });
      queryClient.invalidateQueries({ queryKey: ['allocation-employee-detail'] });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao atualizar horas',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useDeleteMemberMonths = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (projectMemberId: string) => {
      const { error } = await supabase
        .from('project_member_months')
        .delete()
        .eq('project_member_id', projectMemberId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-member-months'] });
    },
  });
};
