import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { mensagemParaUsuario } from '@/lib/errors/userMessage';
import { budgetService } from '@/services/budgetService';
import { projectService } from '@/services/projectService';
import { BudgetWithDetails } from '@/types/budget';
import { supabase } from '@/integrations/supabase/client';
import { markProspectWon } from '@/services/prospectService';
import { calculateCloseBusinessTotal, CloseBusinessInstallment } from '@/lib/closeBusinessFinancials';
import { exigirOrcamentoAceito } from '@/services/estadoDoOrcamentoService';
import { CHAVE_DOS_ORCAMENTOS } from '@/hooks/useEstadoDoOrcamento';
import { ProjectType } from '@/types/project';

interface CloseBusinessInput {
  /** Contato em Ganho que origina o projeto (projects.prospect_id). */
  prospectId: string;
  /**
   * Ganho registrado sem valor: o total do projeto passa a ser o valor vendido, com a
   * mesma data do fechamento. Ausente quando o ganho já tem valor.
   */
  wonOnWithoutValue?: string | null;
  budget: BudgetWithDetails | null;
  managerId: string;
  paymentMethod: string;
  installmentsCount: number;
  dueDay: number;
  firstInvoiceDate?: string;
  startDate: string;
  endDate: string;
  serviceLine?: string;
  projectType?: string;
  renewalDate?: string;
  successFeePercent?: number;
  monthlyValue?: number;
  customInstallments?: CloseBusinessInstallment[];
  // No-budget mode fields
  projectName?: string;
  clientId?: string;
  totalValue?: number;
}

export function useCloseBusinessDeal() {
  const queryClient = useQueryClient();
  const { employee } = useAuth();
  const { toast } = useToast();
  const tenantId = employee?.tenant_id;

  return useMutation({
    mutationFn: async (input: CloseBusinessInput) => {
      if (!tenantId) throw new Error('Tenant não encontrado');

      const { budget, managerId, paymentMethod, installmentsCount, dueDay, firstInvoiceDate, startDate, endDate, serviceLine } = input;

      // --- Sem orçamento: só os Ganhos de antes da US-0092 (desde ela, todo Ganho tem um aceito) ---
      if (!budget) {
        const projectName = input.projectName;
        const clientId = input.clientId;
        const totalValue = calculateCloseBusinessTotal({
          projectType: (input.projectType || 'fixed_scope') as ProjectType,
          installments: input.customInstallments,
          totalValue: input.totalValue || 0,
          monthlyValue: input.monthlyValue,
          successFeePercent: input.successFeePercent,
        });

        if (!projectName || !clientId) {
          throw new Error('Nome do projeto e cliente são obrigatórios');
        }

        const project = await projectService.create(
          {
            name: projectName,
            clientId,
            managerId,
            budgetId: undefined,
            startDate,
            endDate,
            isContinuous: input.projectType === 'continuous',
            totalValue,
            paymentMethod,
            installmentsCount,
            dueDay,
            firstInvoiceDate: input.projectType === 'continuous' ? firstInvoiceDate : undefined,
            status: 'planning',
            durationMonths: 1,
            renewalDate: input.renewalDate || undefined,
            successFeePercent: input.successFeePercent,
            serviceLine: serviceLine || undefined,
            prospectId: input.prospectId,
            customInstallments: input.customInstallments,
          },
          tenantId
        );

        return project;
      }

      // --- Standard mode (with budget) ---

      // 1. O projeto nasce do orçamento aceito: quem aceita é o Ganho, no banco (US-0092).
      exigirOrcamentoAceito(budget);

      // 2. Create project linked to budget
      const resolvedClientId = budget.client_id || input.clientId;
      if (!resolvedClientId) {
        throw new Error('Cliente é obrigatório para criar o projeto');
      }

      const projectTotalValue = calculateCloseBusinessTotal({
        projectType: (input.projectType || 'fixed_scope') as ProjectType,
        installments: input.customInstallments,
        totalValue: budget.final_total,
        monthlyValue: input.monthlyValue,
        successFeePercent: input.successFeePercent,
      });

      const project = await projectService.create(
        {
          name: budget.title,
          clientId: resolvedClientId,
          managerId,
          budgetId: budget.id,
          startDate,
          endDate,
          isContinuous: input.projectType === 'continuous',
          totalValue: projectTotalValue,
          paymentMethod,
          installmentsCount,
          dueDay,
          firstInvoiceDate: firstInvoiceDate || undefined,
          status: 'planning',
          durationMonths: budget.duration_months,
          renewalDate: input.renewalDate || undefined,
          successFeePercent: input.successFeePercent,
          serviceLine: serviceLine || undefined,
          prospectId: input.prospectId,
          customInstallments: input.customInstallments,
        },
        tenantId
      );

      // 4. Copy suppliers from budget to project_costs (recorrente) — J9-02
      for (const supplier of budget.suppliers || []) {
        const plannedTotal = Number(supplier.monthly_value) * budget.duration_months;
        const { data: projectCost, error: supplierError } = await supabase
          .from('project_costs')
          .insert({
            project_id: project.id,
            category: 'supplier',
            is_recurring: true,
            description: supplier.name,
            notes: supplier.description,
            monthly_amount: supplier.monthly_value,
            monthly_amount_brl: supplier.monthly_value,
            start_month: 1,
            end_month: budget.duration_months,
            original_currency: 'BRL',
            exchange_rate: 1,
            planned_amount: plannedTotal,
            planned_amount_brl: plannedTotal,
          })
          .select()
          .single();

        if (supplierError) {
          console.error('Error copying supplier:', supplierError);
          continue;
        }

        const monthInserts = [];
        for (let month = 1; month <= budget.duration_months; month++) {
          monthInserts.push({
            cost_id: projectCost.id,
            month_number: month,
            planned_value: supplier.monthly_value,
          });
        }

        if (monthInserts.length > 0) {
          const { error: monthsError } = await supabase
            .from('project_cost_months')
            .insert(monthInserts);

          if (monthsError) {
            console.error('Error creating supplier cost months:', monthsError);
          }
        }
      }

      // 5. Copy materials from budget to project_costs (avulso) — J9-02
      for (const material of budget.materials || []) {
        const { error: materialError } = await supabase
          .from('project_costs')
          .insert({
            project_id: project.id,
            category: 'material',
            is_recurring: false,
            description: material.description,
            planned_amount: material.value,
            planned_amount_brl: material.value,
            month_number: 1,
            original_currency: 'BRL',
            exchange_rate: 1,
          });

        if (materialError) {
          console.error('Error copying material:', materialError);
        }
      }

      // 6. Copy roles from budget to project_members
      for (const role of budget.roles || []) {
        const { data: projectMember, error: memberError } = await supabase
          .from('project_members')
          .insert({
            project_id: project.id,
            employee_id: null,
            role: role.role_name,
            seniority: role.seniority,
            hourly_rate: role.hourly_rate,
            hours_per_month: 0,
            budget_role_id: role.id,
          })
          // Só o id: `hourly_rate` não volta a quem grava (US-0086, ADR-0059).
          .select('id')
          .single();

        if (memberError) {
          console.error('Error copying role:', memberError);
          continue;
        }

        const monthlyHoursInserts = (role.months || []).map((month) => ({
          project_member_id: projectMember.id,
          month_number: month.month_number,
          hours: month.hours,
        }));

        if (monthlyHoursInserts.length > 0) {
          const { error: hoursError } = await supabase
            .from('project_member_months')
            .insert(monthlyHoursInserts);

          if (hoursError) {
            console.error('Error creating member months:', hoursError);
          }
        }
      }

      return project;
    },
    onSuccess: async (project, input) => {
      // O ganho sem valor ganha o total do projeto: o número que acabou de ser acertado.
      if (input.wonOnWithoutValue) {
        const valor = calculateCloseBusinessTotal({
          projectType: (input.projectType || 'fixed_scope') as ProjectType,
          installments: input.customInstallments,
          totalValue: input.budget?.final_total ?? input.totalValue ?? 0,
          monthlyValue: input.monthlyValue,
          successFeePercent: input.successFeePercent,
        });
        if (valor > 0) {
          await markProspectWon(input.prospectId, input.wonOnWithoutValue, valor).catch(console.warn);
        }
      }

      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      // O Ganho aceitou o orçamento (US-0092): a lista da Oportunidade e a página do orçamento
      // mostram o estado novo.
      queryClient.invalidateQueries({ queryKey: [CHAVE_DOS_ORCAMENTOS, input.prospectId] });
      queryClient.invalidateQueries({ queryKey: ['budget'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['prospects'] });
      queryClient.invalidateQueries({ queryKey: ['prospect-project', input.prospectId] });

      toast({
        title: 'Negócio fechado com sucesso!',
        description: `O projeto "${project.name}" foi criado automaticamente.`,
      });
    },
    onError: (error: Error) => {
      console.error('Error closing business deal:', error);
      // O motivo vai para a tela: "Tente novamente" escondia, por exemplo, o cliente que faltava.
      toast({
        title: 'Erro ao fechar negócio',
        description: mensagemParaUsuario(error, 'Não foi possível criar o projeto. Tente novamente.'),
        variant: 'destructive',
      });
    },
  });
}
