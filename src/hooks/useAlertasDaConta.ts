import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { alertasService } from '@/services/alertasService';
import type { AlertaDaConta } from '@/types/alertas';

export const ALERTAS_DA_CONTA_KEY = 'alertas-da-conta';

export function useAlertasDaConta() {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [ALERTAS_DA_CONTA_KEY, tenantId],
    queryFn: () => alertasService.listar(tenantId!),
    enabled: !!tenantId,
  });
}

export function useSalvarAlertasDaConta() {
  const { employee } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (alertas: AlertaDaConta[]) => alertasService.salvar(employee!.tenant_id, alertas),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [ALERTAS_DA_CONTA_KEY] }),
  });
}
