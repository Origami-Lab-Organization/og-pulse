import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { projectService } from '@/services/projectService';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { mensagemParaUsuario } from '@/lib/errors/userMessage';
import {
  CreateProjectInput,
  CreateProjectMemberInput,
  CreateInstallmentInput,
  UpdateInstallmentInput,
} from '@/types/project';
import { ProjecaoDoProjeto } from '@/types/visaoDoMembro';

export const useProjects = () => {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  const isAdmin = employee?.isAdmin ?? false;
  const employeeId = employee?.id;

  return useQuery({
    queryKey: ['projects', tenantId, isAdmin, employeeId],
    queryFn: () => projectService.getAll(tenantId!, {
      isAdmin,
      managerId: isAdmin ? undefined : employeeId,
    }),
    enabled: !!tenantId,
  });
};

/**
 * Falha que NÃO adianta tentar de novo: permissão negada, tabela sem privilégio, entrada
 * inválida. O padrão do TanStack são três tentativas com espera crescente, o que transforma
 * uma negativa instantânea do banco em vários segundos de spinner antes de a tela dizer
 * qualquer coisa. Erro de rede continua sendo repetido — esse sim costuma passar.
 */
const CODIGOS_SEM_RETENTATIVA = new Set([
  '42501', // permissão negada na tabela
  'PGRST116', // zero linhas onde se esperava uma
  'PGRST301', // JWT inválido ou expirado
  '22P02', // id malformado
]);

function valeTentarDeNovo(tentativa: number, erro: unknown): boolean {
  const codigo = (erro as { code?: string } | null)?.code;
  if (codigo && CODIGOS_SEM_RETENTATIVA.has(codigo)) return false;
  return tentativa < 2;
}

/**
 * O projeto. Na projeção do membro (US-0086) a leitura não pede custo/hora, salário nem nada do
 * financeiro; a chave do cache separa as duas para a completa nunca servir a tela do membro.
 */
export const useProject = (id: string | undefined, projecao: ProjecaoDoProjeto = ProjecaoDoProjeto.COMPLETA) => {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: projecao === ProjecaoDoProjeto.COMPLETA ? ['project', id] : ['project', id, projecao],
    queryFn: () => projectService.getById(id!, tenantId, projecao),
    enabled: !!id && !!tenantId,
    retry: valeTentarDeNovo,
  });
};

export const useSearchProjects = (query: string) => {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;

  return useQuery({
    queryKey: ['projects', 'search', query, tenantId],
    queryFn: () => projectService.search(query, tenantId!),
    enabled: !!tenantId && query.length > 0,
  });
};

export const useCreateProject = () => {
  const queryClient = useQueryClient();
  const { employee } = useAuth();
  const { toast } = useToast();
  const tenantId = employee?.tenant_id;

  return useMutation({
    mutationFn: async (input: CreateProjectInput) => {
      if (!tenantId) throw new Error('Tenant ID not found');
      return projectService.create(input, tenantId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast({
        title: 'Projeto criado',
        description: 'O projeto foi criado com sucesso.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao criar projeto',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useUpdateProject = () => {
  const queryClient = useQueryClient();
  const { employee, user } = useAuth();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      id,
      updates,
      justification,
    }: {
      id: string;
      updates: Partial<CreateProjectInput>;
      justification?: string;
    }) => {
      const result = await projectService.update(id, updates);

      // If justification is provided, insert audit log
      if (justification && user?.id) {
        await supabase.from('project_edit_logs').insert({
          project_id: id,
          edited_by: user.id,
          justification,
          changes_summary: `Projeto editado por ${employee?.nome || 'Admin'}`,
        });
      }

      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['project'] });
      queryClient.invalidateQueries({ queryKey: ['portfolio-projects'] });
      toast({
        title: 'Projeto atualizado',
        description: 'O projeto foi atualizado com sucesso.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao atualizar projeto',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useDeleteProject = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, name, withCascade }: { id: string; name: string; withCascade?: boolean }) => {
      if (withCascade) {
        await projectService.deleteWithCascade(id);
      } else {
        await projectService.delete(id);
      }
      return { name };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['portfolio-projects'] });
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      toast({
        title: 'Projeto excluído',
        description: `O projeto "${data.name}" foi excluído com sucesso.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao excluir projeto',
        // PU001 do banco ("Projeto com lançamentos: marque como cancelado em vez de excluir.") passa como está.
        description: mensagemParaUsuario(error, 'Não foi possível excluir o projeto. Tente de novo em instantes.'),
        variant: 'destructive',
      });
    },
  });
};

/** Marca como cancelado (US-0095): a fase fica; a pessoa que cancelou sai do login, no banco. */
export const useCancelarProjeto = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ id, reason, notes, cancelledAt }: { id: string; reason: string; notes: string; cancelledAt: string }) =>
      projectService.cancelar(id, { reason, notes, cancelledAt }),
    onSuccess: () => {
      invalidarOProjeto(queryClient);
      toast({ title: 'Projeto marcado como cancelado' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao marcar o projeto como cancelado',
        description: mensagemParaUsuario(error, 'Não foi possível marcar o projeto como cancelado. Tente de novo em instantes.'),
        variant: 'destructive',
      });
    },
  });
};

/** Desfaz o cancelamento (US-0095, só o admin): o projeto volta à fase em que estava. */
export const useDesfazerCancelamento = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (id: string) => projectService.desfazerCancelamento(id),
    onSuccess: () => {
      invalidarOProjeto(queryClient);
      toast({ title: 'Cancelamento desfeito' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao desfazer o cancelamento',
        description: mensagemParaUsuario(error, 'Não foi possível desfazer o cancelamento. Tente de novo em instantes.'),
        variant: 'destructive',
      });
    },
  });
};

function invalidarOProjeto(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ['projects'] });
  queryClient.invalidateQueries({ queryKey: ['portfolio-projects'] });
  queryClient.invalidateQueries({ queryKey: ['project'] });
}

// Project Members hooks
export const useProjectMembers = (projectId: string | undefined) => {
  return useQuery({
    queryKey: ['project-members', projectId],
    queryFn: () => projectService.getMembers(projectId!),
    enabled: !!projectId,
  });
};

export const useAddProjectMember = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateProjectMemberInput) => {
      return projectService.addMember(input);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['project-members', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project', variables.projectId] });
      toast({
        title: 'Membro adicionado',
        description: 'O membro foi adicionado ao projeto.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao adicionar membro',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useUpdateProjectMember = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      id,
      projectId,
      updates,
    }: {
      id: string;
      projectId: string;
      updates: { role?: string; seniority?: string; hours_per_month?: number; hourly_rate?: number; employee_id?: string | null };
    }) => {
      return projectService.updateMember(id, updates);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['project-members', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project', variables.projectId] });
      toast({
        title: 'Membro atualizado',
        description: 'Os dados do membro foram atualizados.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao atualizar membro',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

// Assign/unassign employee to a role
export const useAssignMemberEmployee = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      memberId,
      projectId,
      employeeId,
    }: {
      memberId: string;
      projectId: string;
      employeeId: string | null;
    }) => {
      return projectService.updateMember(memberId, { employee_id: employeeId });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['project-members', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project', variables.projectId] });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao atualizar funcionário',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useRemoveProjectMember = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, projectId }: { id: string; projectId: string }) => {
      await projectService.removeMember(id);
      return { id, projectId };
    },
    // Optimistic update - remove immediately from UI
    onMutate: async ({ id, projectId }) => {
      await queryClient.cancelQueries({ queryKey: ['project', projectId] });
      await queryClient.cancelQueries({ queryKey: ['project-members', projectId] });

      const previousProject = queryClient.getQueryData(['project', projectId]);
      const previousMembers = queryClient.getQueryData(['project-members', projectId]);

      // Update project cache
      queryClient.setQueryData(['project', projectId], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          members: old.members?.filter((m: any) => m.id !== id) || [],
        };
      });

      // Update members cache
      queryClient.setQueryData(['project-members', projectId], (old: any) => {
        if (!old) return old;
        return Array.isArray(old) ? old.filter((m: any) => m.id !== id) : old;
      });

      return { previousProject, previousMembers, projectId };
    },
    onError: (error: Error, _, context) => {
      // Rollback on error
      if (context?.previousProject) {
        queryClient.setQueryData(['project', context.projectId], context.previousProject);
      }
      if (context?.previousMembers) {
        queryClient.setQueryData(['project-members', context.projectId], context.previousMembers);
      }
      toast({
        title: 'Erro ao remover membro',
        description: error.message,
        variant: 'destructive',
      });
    },
    onSettled: (data) => {
      if (data?.projectId) {
        queryClient.invalidateQueries({ queryKey: ['project-members', data.projectId] });
        queryClient.invalidateQueries({ queryKey: ['project', data.projectId] });
      }
    },
  });
};

// Project Installments hooks
export const useProjectInstallments = (projectId: string | undefined) => {
  return useQuery({
    queryKey: ['project-installments', projectId],
    queryFn: () => projectService.getInstallments(projectId!),
    enabled: !!projectId,
  });
};

export const useUpdateInstallment = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      id,
      projectId,
      updates,
    }: {
      id: string;
      projectId: string;
      updates: UpdateInstallmentInput;
    }) => {
      return projectService.updateInstallment(id, updates);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['project-installments', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project', variables.projectId] });
      toast({
        title: 'Parcela atualizada',
        description: 'Os dados da parcela foram atualizados.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao atualizar parcela',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useCreateInstallment = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateInstallmentInput) => {
      return projectService.createInstallment(input);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['project-installments', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project', variables.projectId] });
      toast({
        title: 'Parcela criada',
        description: 'A nova parcela foi cadastrada com sucesso.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao criar parcela',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useGenerateInstallments = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: {
      projectId: string;
      leadDays: number;
      drafts: { dueDate: string; value: number }[];
    }) => {
      await projectService.setNfEmissionLeadDays(input.projectId, input.leadDays);
      // Sequencial: createInstallment numera a próxima parcela por consulta,
      // então awaits em série evitam corrida na numeração.
      for (const draft of input.drafts) {
        await projectService.createInstallment({
          projectId: input.projectId,
          value: draft.value,
          dueDate: draft.dueDate,
        });
      }
      return { count: input.drafts.length };
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['project-installments', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project', variables.projectId] });
      toast({
        title: 'Parcelas geradas',
        description: `${data.count} parcela(s) criada(s) como pendente.`,
      });
    },
    onError: (error: Error) => {
      toast({ title: 'Erro ao gerar parcelas', description: error.message, variant: 'destructive' });
    },
  });
};

export const useDeleteInstallment = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, projectId }: { id: string; projectId: string }) => {
      await projectService.deleteInstallment(id);
      return { projectId };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['project-installments', data.projectId] });
      queryClient.invalidateQueries({ queryKey: ['project', data.projectId] });
      toast({
        title: 'Parcela excluída',
        description: 'A parcela foi excluída com sucesso.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao excluir parcela',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};
