import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { regimeTributarioService } from '@/services/regimeTributarioService';

export const REGIME_KEY = 'regime-tributario';

export function useRegimeTributario() {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [REGIME_KEY, tenantId],
    queryFn: () => regimeTributarioService.buscar(tenantId!),
    enabled: !!tenantId,
  });
}
