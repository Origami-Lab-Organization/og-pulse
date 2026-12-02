import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { employeeService, CreateEmployeeInput, EmployeeDB } from '@/services/employeeService';
import {
  employeeVersionService,
  EmployeeVersionDB,
  EmployeeVersionFreezeError,
  EmployeeVersionNotSavedError,
} from '@/services/employeeVersionService';
import { projectService } from '@/services/projectService';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { CreateEmployeeToolInput, CreateEmployeeBenefitInput, ContractType, SystemRole, PixKeyType, BankAccountType } from '@/types/employee';
import { CostBreakdown } from '@/lib/employeeCostCalculator';
import { todayLocalDateString } from '@/lib/formatters';

/** Título do toast quando a ficha salva mas o marco financeiro não (US-0074). */
export const VERSION_NOT_SAVED_TITLE = 'Marco financeiro não salvo';
export const VERSION_SAVED_WITH_WARNING_TITLE = 'Marco financeiro salvo com pendência';

// Custo/hora de projeto (project_member_months/project_role_allocations/project_timesheets)
// é um snapshot congelado, não recalculado automaticamente — qualquer edição que mude
// total_monthly_cost_estimated do funcionário (versão financeira nova, benefício/ferramenta
// alterado, marco agendado cancelado) precisa disparar isso, senão os relatórios de projeto
// mostram um custo/hora desatualizado.
async function recalculateProjectCostSnapshots(queryClient: QueryClient, employeeId: string) {
  try {
    await projectService.recalculateMemberCosts(employeeId);
    queryClient.invalidateQueries({ queryKey: ['project-member-months'] });
    queryClient.invalidateQueries({ queryKey: ['timesheets-by-members'] });
    queryClient.invalidateQueries({ queryKey: ['project'] });
  } catch (e) {
    console.error('Error recalculating member costs:', e);
  }
}

// Type for employee with tools and benefits from DB
type EmployeeWithRelations = EmployeeDB & {
  employee_tools?: { monthly_cost: number; is_active?: boolean }[];
  employee_benefits?: { monthly_value: number; is_active?: boolean }[];
  termination_id?: string | null;
};

// Convert DB format to frontend format
export const dbToEmployee = (db: EmployeeWithRelations) => {
  const activeTools = (db.employee_tools || []).filter((tool) => tool.is_active !== false);
  const activeBenefits = (db.employee_benefits || []).filter((benefit) => benefit.is_active !== false);

  const totalToolsCost = activeTools.reduce(
    (sum, tool) => sum + Number(tool.monthly_cost),
    0
  );
  
  const totalBenefitsCost = activeBenefits.reduce(
    (sum, benefit) => sum + Number(benefit.monthly_value),
    0
  );
  
  return {
    id: db.id,
    nome: db.nome,
    email: db.email,
    telefone: db.telefone || '',
    cargo: db.cargo,
    cpf: db.cpf || '',
    dataAdmissao: db.data_admissao,
    isGerente: db.is_gerente,
    systemRole: (db.system_role || 'user') as SystemRole,
    alocaEmProjetos: db.aloca_em_projetos ?? true,
    costCenterId: db.cost_center_id ?? null,
    status: db.status as 'ativo' | 'aguardando_confirmacao' | 'bloqueado' | 'arquivado' | 'desligado' | 'em_desligamento',
    salarioMensal: Number(db.salario_mensal),
    beneficios: Number(db.beneficios),
    encargos: Number(db.encargos),
    tipoContratacao: (db.tipo_contratacao || 'CLT') as ContractType,
    jornadaMensal: Number(db.jornada_mensal) || 168,
    jornadaDiaria: Number(db.jornada_diaria) || 8,
    salarioLiquido: Number(db.salario_liquido) || 0,
    fgts: Number(db.fgts) || 0,
    inssEmpresa: Number(db.inss_empresa) || 0,
    decimoTerceiro: Number(db.decimo_terceiro) || 0,
    ferias: Number(db.ferias) || 0,
    proLabore: Number(db.pro_labore) || 0,
    // New fields
    bolsaAuxilio: Number(db.bolsa_auxilio) || 0,
    valorContratoPj: Number(db.valor_contrato_pj) || 0,
    dividendos: Number(db.dividendos) || 0,
    provisao13: Number(db.provisao_13) || 0,
    provisaoFerias: Number(db.provisao_ferias) || 0,
    provisaoRecesso: Number(db.provisao_recesso) || 0,
    totalMonthlyCostEstimated: Number(db.total_monthly_cost_estimated) || 0,
    totalAnnualCostEstimated: Number(db.total_annual_cost_estimated) || 0,
    breakdownJson: db.breakdown_json as unknown as CostBreakdown | null,
    dataNascimento: db.data_nascimento || undefined,
    fotoUrl: db.foto_url || undefined,
    pixKeyType: (db.pix_key_type || null) as PixKeyType | null,
    pixKey: db.pix_key || null,
    bankName: db.bank_name || null,
    bankAgency: db.bank_agency || null,
    bankAccount: db.bank_account || null,
    bankAccountType: (db.bank_account_type || null) as BankAccountType | null,
    totalToolsCost,
    totalBenefitsCost,
    tenantId: db.tenant_id,
    authId: db.auth_id,
    terminationId: db.termination_id || null,
    mustChangePassword: db.must_change_password,
    contratoExperiencia: db.contrato_experiencia ?? false,
    experienciaPeriodo1Fim: db.experiencia_periodo1_fim || null,
    experienciaProrrogado: db.experiencia_prorrogado ?? false,
    experienciaPeriodo2Fim: db.experiencia_periodo2_fim || null,
  };
};

export type Employee = ReturnType<typeof dbToEmployee>;

export const useEmployees = () => {
  const { employee: currentEmployee } = useAuth();
  const tenantId = currentEmployee?.tenant_id;

  return useQuery({
    queryKey: ['employees', tenantId],
    queryFn: async () => {
      if (!tenantId) return [];
      const data = await employeeService.getAll(tenantId);
      // Filter out archived employees from main listing
      return data
        .filter(emp => emp.status !== 'arquivado' && emp.status !== 'desligado' && emp.status !== 'em_desligamento')
        .map(dbToEmployee);
    },
    enabled: !!tenantId,
  });
};

// Hook to get project managers (employees with manager or admin role)
export const useProjectManagers = () => {
  const { data: employees = [], ...rest } = useEmployees();
  
  const managers = employees.filter((e) => e.systemRole === 'manager' || e.systemRole === 'admin');
  
  return {
    ...rest,
    data: managers,
  };
};

export const useSearchEmployees = (query: string) => {
  const { employee: currentEmployee } = useAuth();
  const tenantId = currentEmployee?.tenant_id;

  return useQuery({
    queryKey: ['employees', 'search', tenantId, query],
    queryFn: async () => {
      if (!tenantId || !query.trim()) return [];
      const data = await employeeService.search(query, tenantId);
      return data.map(dbToEmployee);
    },
    enabled: !!tenantId && !!query.trim(),
  });
};

export const useCreateEmployee = () => {
  const queryClient = useQueryClient();
  const { employee: currentEmployee } = useAuth();
  const { toast } = useToast();
  const tenantId = currentEmployee?.tenant_id;

  return useMutation({
    mutationFn: async (input: CreateEmployeeInput) => {
      if (!tenantId) throw new Error('No tenant');
      const loginUrl = `${window.location.origin}/login`;
      return employeeService.create(input, tenantId, loginUrl);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      toast({
        title: 'Funcionário cadastrado',
        description: `${data.nome} foi adicionado e um convite foi enviado por email.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao cadastrar funcionário',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

/** O que muda na tela depois de salvar a ficha (e, com marco, o custo/hora dos projetos). */
async function refreshAfterEmployeeUpdate(
  queryClient: QueryClient,
  variables: { id: string; createNewVersion?: boolean },
): Promise<void> {
  queryClient.invalidateQueries({ queryKey: ['employees'] });
  queryClient.invalidateQueries({ queryKey: ['employee', variables.id] });
  // Reflete nome/cargo/aloca_em_projetos na grade de Alocação sem esperar o staleTime global.
  queryClient.invalidateQueries({ queryKey: ['allocation-employee-month-summary'] });
  queryClient.invalidateQueries({ queryKey: ['allocation-employee-detail'] });
  queryClient.invalidateQueries({ queryKey: ['tenant-monthly-capacity-summary'] });
  queryClient.invalidateQueries({ queryKey: ['payroll-history-raw'] });
  if (!variables.createNewVersion) return;
  queryClient.invalidateQueries({ queryKey: ['employee-versions', variables.id] });
  queryClient.invalidateQueries({ queryKey: ['payroll-history-versions'] });
  await recalculateProjectCostSnapshots(queryClient, variables.id);
}

export const useUpdateEmployee = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ 
      id, 
      updates,
      createNewVersion = false,
      effectiveFrom,
    }: { 
      id: string; 
      updates: Partial<CreateEmployeeInput>;
      createNewVersion?: boolean;
      effectiveFrom?: string;
    }) => {
      return employeeService.update(id, updates, createNewVersion, effectiveFrom);
    },
    onSuccess: async (data, variables) => {
      await refreshAfterEmployeeUpdate(queryClient, variables);
      toast({
        title: 'Funcionário atualizado',
        description: variables.createNewVersion
          ? `${data.nome} foi atualizado. Um novo marco financeiro foi criado.`
          : `${data.nome} foi atualizado com sucesso.`,
      });
    },
    onError: async (error: Error, variables) => {
      if (error instanceof EmployeeVersionFreezeError) {
        // A ficha e o marco novo gravaram; só o congelamento do período anterior falhou. A tela
        // e o custo/hora dos projetos precisam refletir o marco como num sucesso (review do #143).
        await refreshAfterEmployeeUpdate(queryClient, variables);
        toast({ title: VERSION_SAVED_WITH_WARNING_TITLE, description: error.message, variant: 'destructive' });
        return;
      }
      if (error instanceof EmployeeVersionNotSavedError) {
        // A ficha foi salva; só o marco financeiro falhou — a tela precisa mostrar a ficha nova.
        queryClient.invalidateQueries({ queryKey: ['employees'] });
        queryClient.invalidateQueries({ queryKey: ['employee', variables.id] });
        queryClient.invalidateQueries({ queryKey: ['employee-versions', variables.id] });
      }
      toast({
        title: error instanceof EmployeeVersionNotSavedError
          ? VERSION_NOT_SAVED_TITLE
          : 'Erro ao atualizar funcionário',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useBlockEmployee = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, nome }: { id: string; nome: string }) => {
      await employeeService.block(id);
      return { nome };
    },
    onSuccess: ({ nome }) => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      toast({
        title: 'Funcionário bloqueado',
        description: `${nome} foi bloqueado e não poderá mais acessar o sistema.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao bloquear funcionário',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useUnblockEmployee = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, nome, hadLoggedIn }: { id: string; nome: string; hadLoggedIn: boolean }) => {
      const newStatus = hadLoggedIn ? 'ativo' : 'aguardando_confirmacao';
      await employeeService.unblock(id, newStatus);
      return { nome };
    },
    onSuccess: ({ nome }) => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      toast({
        title: 'Funcionário desbloqueado',
        description: `${nome} pode acessar o sistema novamente.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao desbloquear funcionário',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useArchiveEmployee = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, nome }: { id: string; nome: string }) => {
      await employeeService.archive(id);
      return { nome };
    },
    onSuccess: ({ nome }) => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      toast({
        title: 'Funcionário arquivado',
        description: `${nome} foi arquivado e removido da listagem.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao arquivar funcionário',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useResendInvite = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, nome }: { id: string; nome: string }) => {
      const loginUrl = `${window.location.origin}/login`;
      await employeeService.resendInvite(id, loginUrl);
      return { nome };
    },
    onSuccess: ({ nome }) => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      toast({
        title: 'Convite reenviado',
        description: `Um novo convite foi enviado para ${nome}.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao reenviar convite',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

// Employee Tools hooks
export const useEmployeeTools = (employeeId: string | undefined) => {
  return useQuery({
    queryKey: ['employee-tools', employeeId],
    queryFn: () => employeeService.getTools(employeeId!),
    enabled: !!employeeId,
  });
};

export const useAddEmployeeTool = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateEmployeeToolInput & { effectiveFrom?: string; recalculate?: boolean }) => {
      const effectiveFrom = input.effectiveFrom || todayLocalDateString();
      if (input.recalculate) {
        await employeeService.snapshotVersionForBenefitsToolsChange(input.employeeId, effectiveFrom);
      }

      const result = await employeeService.addTool(input);

      if (input.recalculate) {
        await employeeService.refreshEmployeeCostFields(input.employeeId, undefined, effectiveFrom);
      }

      return result;
    },
    onSuccess: async (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['employee-tools', variables.employeeId] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      if (variables.recalculate) {
        queryClient.invalidateQueries({ queryKey: ['employee-versions', variables.employeeId] });
        await recalculateProjectCostSnapshots(queryClient, variables.employeeId);
      }
      toast({
        title: 'Ferramenta adicionada',
        description: 'A ferramenta foi adicionada com sucesso.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao adicionar ferramenta',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useUpdateEmployeeTool = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      id,
      employeeId,
      updates,
      effectiveFrom,
      recalculate,
    }: {
      id: string;
      employeeId: string;
      updates: Partial<Omit<CreateEmployeeToolInput, 'employeeId'>>;
      effectiveFrom?: string;
      recalculate?: boolean;
    }) => {
      const versionEffectiveFrom = effectiveFrom || todayLocalDateString();
      if (recalculate) {
        await employeeService.snapshotVersionForBenefitsToolsChange(employeeId, versionEffectiveFrom);
      }

      const result = await employeeService.updateTool(id, updates);

      if (recalculate) {
        await employeeService.refreshEmployeeCostFields(employeeId, undefined, versionEffectiveFrom);
      }

      return result;
    },
    onSuccess: async (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['employee-tools', variables.employeeId] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      if (variables.recalculate) {
        queryClient.invalidateQueries({ queryKey: ['employee-versions', variables.employeeId] });
        await recalculateProjectCostSnapshots(queryClient, variables.employeeId);
      }
      toast({
        title: 'Ferramenta atualizada',
        description: 'A ferramenta foi atualizada com sucesso.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao atualizar ferramenta',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useDeleteEmployeeTool = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      id,
      employeeId,
      effectiveFrom,
      recalculate,
    }: {
      id: string;
      employeeId: string;
      effectiveFrom?: string;
      recalculate?: boolean;
    }) => {
      const versionEffectiveFrom = effectiveFrom || todayLocalDateString();
      if (recalculate) {
        await employeeService.snapshotVersionForBenefitsToolsChange(employeeId, versionEffectiveFrom);
      }

      await employeeService.deleteTool(id);

      if (recalculate) {
        await employeeService.refreshEmployeeCostFields(employeeId, undefined, versionEffectiveFrom);
      }

      return { employeeId, recalculate };
    },
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ['employee-tools', data.employeeId] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      if (data.recalculate) {
        queryClient.invalidateQueries({ queryKey: ['employee-versions', data.employeeId] });
        await recalculateProjectCostSnapshots(queryClient, data.employeeId);
      }
      toast({
        title: 'Ferramenta removida',
        description: 'A ferramenta foi removida com sucesso.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao remover ferramenta',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

// Employee Benefits hooks
export const useEmployeeBenefits = (employeeId: string | undefined) => {
  return useQuery({
    queryKey: ['employee-benefits', employeeId],
    queryFn: () => employeeService.getBenefits(employeeId!),
    enabled: !!employeeId,
  });
};

export const useAddEmployeeBenefit = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateEmployeeBenefitInput & { effectiveFrom?: string; recalculate?: boolean }) => {
      const effectiveFrom = input.effectiveFrom || todayLocalDateString();
      if (input.recalculate) {
        await employeeService.snapshotVersionForBenefitsToolsChange(input.employeeId, effectiveFrom);
      }

      const result = await employeeService.addBenefit(input);

      if (input.recalculate) {
        await employeeService.refreshEmployeeCostFields(input.employeeId, undefined, effectiveFrom);
      }

      return result;
    },
    onSuccess: async (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['employee-benefits', variables.employeeId] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      if (variables.recalculate) {
        queryClient.invalidateQueries({ queryKey: ['employee-versions', variables.employeeId] });
        await recalculateProjectCostSnapshots(queryClient, variables.employeeId);
      }
      toast({
        title: 'Benefício adicionado',
        description: 'O benefício foi adicionado com sucesso.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao adicionar benefício',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useUpdateEmployeeBenefit = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      id,
      employeeId,
      updates,
      effectiveFrom,
      recalculate,
    }: {
      id: string;
      employeeId: string;
      updates: Partial<Omit<CreateEmployeeBenefitInput, 'employeeId'>>;
      effectiveFrom?: string;
      recalculate?: boolean;
    }) => {
      const versionEffectiveFrom = effectiveFrom || todayLocalDateString();
      if (recalculate) {
        await employeeService.snapshotVersionForBenefitsToolsChange(employeeId, versionEffectiveFrom);
      }

      const result = await employeeService.updateBenefit(id, updates);

      if (recalculate) {
        await employeeService.refreshEmployeeCostFields(employeeId, undefined, versionEffectiveFrom);
      }

      return result;
    },
    onSuccess: async (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['employee-benefits', variables.employeeId] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      if (variables.recalculate) {
        queryClient.invalidateQueries({ queryKey: ['employee-versions', variables.employeeId] });
        await recalculateProjectCostSnapshots(queryClient, variables.employeeId);
      }
      toast({
        title: 'Benefício atualizado',
        description: 'O benefício foi atualizado com sucesso.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao atualizar benefício',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export const useDeleteEmployeeBenefit = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, employeeId, effectiveFrom, recalculate }: { id: string; employeeId: string; effectiveFrom?: string; recalculate?: boolean }) => {
      const versionEffectiveFrom = effectiveFrom || todayLocalDateString();
      if (recalculate) {
        await employeeService.snapshotVersionForBenefitsToolsChange(employeeId, versionEffectiveFrom);
      }

      await employeeService.deleteBenefit(id);

      if (recalculate) {
        await employeeService.refreshEmployeeCostFields(employeeId, undefined, versionEffectiveFrom);
      }

      return { employeeId, recalculate };
    },
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ['employee-benefits', data.employeeId] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      if (data.recalculate) {
        queryClient.invalidateQueries({ queryKey: ['employee-versions', data.employeeId] });
        await recalculateProjectCostSnapshots(queryClient, data.employeeId);
      }
      toast({
        title: 'Benefício removido',
        description: 'O benefício foi removido com sucesso.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao remover benefício',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

// Employee Versions hooks
export const useEmployeeById = (id: string | undefined) => {
  const { employee: currentEmployee } = useAuth();
  const tenantId = currentEmployee?.tenant_id;

  return useQuery({
    queryKey: ['employee', id, tenantId],
    queryFn: async () => {
      const data = await employeeService.getById(id!, tenantId);
      if (!data) return null;
      return dbToEmployee(data as EmployeeWithRelations);
    },
    enabled: !!id && !!tenantId,
  });
};

export const useEmployeeVersions = (employeeId: string | undefined) => {
  return useQuery({
    queryKey: ['employee-versions', employeeId],
    queryFn: () => employeeVersionService.getVersions(employeeId!),
    enabled: !!employeeId,
  });
};

export const useCurrentEmployeeVersion = (employeeId: string | undefined) => {
  return useQuery({
    queryKey: ['employee-version-current', employeeId],
    queryFn: () => employeeVersionService.getCurrentVersion(employeeId!),
    enabled: !!employeeId,
  });
};

export const useEmployeeVersionAtDate = (employeeId: string | undefined, date: string | undefined) => {
  return useQuery({
    queryKey: ['employee-version-at-date', employeeId, date],
    queryFn: () => employeeVersionService.getVersionAtDate(employeeId!, date!),
    enabled: !!employeeId && !!date,
  });
};

export const useCancelScheduledEmployeeVersion = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ versionId, employeeId }: { versionId: string; employeeId: string }) => {
      await employeeVersionService.cancelScheduledVersion(versionId);
      return { employeeId };
    },
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ['employee-versions', data.employeeId] });
      queryClient.invalidateQueries({ queryKey: ['employee-version-current', data.employeeId] });
      queryClient.invalidateQueries({ queryKey: ['payroll-history-versions'] });
      await recalculateProjectCostSnapshots(queryClient, data.employeeId);
      toast({
        title: 'Marco agendado cancelado',
        description: 'A alteração programada foi cancelada com sucesso.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao cancelar marco agendado',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};

export type { EmployeeVersionDB };
