import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { anosComDadoService } from '@/services/anosComDadoService';

/** Os anos com alocação planejada (projetos e atividades internas), para o seletor de ano (US-0081). */
export function useAnosDaAlocacao() {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: ['anos-com-dado', 'alocacao', tenantId],
    queryFn: () => anosComDadoService.daAlocacao(tenantId!),
    enabled: !!tenantId,
    staleTime: 5 * 60_000,
  });
}

/** Os anos com projeto, do começo do mais antigo ao fim do último, para o seletor de ano (US-0081). */
export function useAnosDosProjetos() {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: ['anos-com-dado', 'projetos', tenantId],
    queryFn: () => anosComDadoService.dosProjetos(tenantId!),
    enabled: !!tenantId,
    staleTime: 5 * 60_000,
  });
}
