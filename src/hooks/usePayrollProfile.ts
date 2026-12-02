import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { payrollProfileService } from '@/services/payrollProfileService';
import { recalculoDeEncargosService } from '@/services/recalculoDeEncargosService';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { DEFAULT_PAYROLL_PROFILE, PayrollProfile, type SalvarVersaoDeEncargosInput } from '@/types/payrollProfile';

const PERFIL_KEY = 'payroll-profile';
const VERSOES_KEY = 'payroll-profile-versions';

/** Os encargos vigentes hoje (US-0070: a assinatura de antes, agora lida por data). */
export const usePayrollProfile = () => {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;

  return useQuery({
    queryKey: [PERFIL_KEY, tenantId],
    queryFn: async (): Promise<PayrollProfile> => {
      if (!tenantId) throw new Error('No tenant');
      const profile = await payrollProfileService.getByTenantId(tenantId);
      if (profile) return profile;
      // Sem versão gravada: o padrão, sem persistir.
      return { id: '', tenantId, ...DEFAULT_PAYROLL_PROFILE, effectiveFrom: '', createdAt: '', updatedAt: '' };
    },
    enabled: !!tenantId,
  });
};

/** Todas as versões dos encargos, da mais recente para a mais antiga. */
export const usePayrollProfileVersions = () => {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [VERSOES_KEY, tenantId],
    queryFn: () => payrollProfileService.listVersions(tenantId!),
    enabled: !!tenantId,
  });
};

/**
 * Salva uma versão dos encargos com vigência e recalcula o custo das pessoas a partir dela; o que
 * veio antes não muda (US-0070).
 */
export const useSalvarVersaoDeEncargos = () => {
  const queryClient = useQueryClient();
  const { employee } = useAuth();
  const { toast } = useToast();
  const tenantId = employee?.tenant_id;

  return useMutation({
    mutationFn: async (input: SalvarVersaoDeEncargosInput) => {
      if (!tenantId) throw new Error('No tenant');
      await payrollProfileService.saveVersion(tenantId, employee?.id ?? null, input);
      return recalculoDeEncargosService.recalcular(tenantId, input.effectiveFrom);
    },
    onSuccess: async (resultado) => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['project-member-months'] });
      queryClient.invalidateQueries({ queryKey: ['payroll-history-versions'] });
      toast({
        title: 'Encargos salvos',
        description: resultado.falhas > 0 ? `${resultado.falhas} pessoa(s) sem recálculo; salve de novo para tentar outra vez.` : undefined,
        variant: resultado.falhas > 0 ? 'destructive' : undefined,
      });
      // Esperar as versões relidas: a tela de Encargos parte da versão gravada logo depois de salvar.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [PERFIL_KEY] }),
        queryClient.invalidateQueries({ queryKey: [VERSOES_KEY] }),
      ]);
    },
    onError: (error: Error) => {
      toast({ title: 'Não foi possível salvar', description: error.message, variant: 'destructive' });
    },
  });
};
