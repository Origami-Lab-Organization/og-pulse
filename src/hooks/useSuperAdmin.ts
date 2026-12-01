import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { superAdminService } from '@/services/superAdminService';

export const SUPER_ADMIN_KEY = 'super-admin';

/** Quem é o super-admin da conta (US-0066) e se é quem está na tela. */
export function useSuperAdmin() {
  const { employee, user } = useAuth();
  const tenantId = employee?.tenant_id;
  const query = useQuery({
    queryKey: [SUPER_ADMIN_KEY, tenantId],
    queryFn: () => superAdminService.buscarSuperAdmin(tenantId!),
    enabled: !!tenantId,
    staleTime: 60_000,
  });
  const superAdminId = query.data ?? null;
  return { ...query, superAdminId, souSuperAdmin: !!user?.id && superAdminId === user.id };
}

export function useCandidatosASuperAdmin(habilitado: boolean) {
  const { employee } = useAuth();
  const { superAdminId } = useSuperAdmin();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [SUPER_ADMIN_KEY, 'candidatos', tenantId, superAdminId],
    queryFn: () => superAdminService.buscarCandidatos(tenantId!, superAdminId!),
    enabled: habilitado && !!tenantId && !!superAdminId,
  });
}

export function useTransferirSuperAdmin() {
  const { employee, refreshEmployee } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (novoUserId: string) => superAdminService.transferir(employee!.tenant_id, novoUserId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [SUPER_ADMIN_KEY] });
      // Quem transferiu passa a seguir o próprio perfil: as capacidades dele podem diminuir.
      void refreshEmployee();
      toast({ title: 'Super-admin transferido' });
    },
    onError: (error: unknown) => {
      const message = (error as { message?: string })?.message;
      toast({ title: 'Não foi possível transferir', description: message, variant: 'destructive' });
    },
  });
}
