import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useSuperAdmin } from '@/hooks/useSuperAdmin';
import { configuracaoInicialService } from '@/services/configuracaoInicialService';

export const CONFIGURACAO_INICIAL_KEY = 'configuracao-inicial-vista';

/**
 * A configuração inicial da conta nova (US-0067): abre para o super-admin enquanto a conta não tem
 * a marca de "vista". Enquanto carrega ou se a leitura falha, não abre (ADR-0032). O tour espera
 * por `pendente` para abrir depois do diálogo.
 */
export function useConfiguracaoInicial() {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  const { souSuperAdmin, isLoading: carregandoSuperAdmin } = useSuperAdmin();
  const queryClient = useQueryClient();

  const vista = useQuery({
    queryKey: [CONFIGURACAO_INICIAL_KEY, tenantId],
    queryFn: () => configuracaoInicialService.jaVista(tenantId!),
    enabled: !!tenantId && souSuperAdmin,
    staleTime: Infinity,
  });

  const marcar = useMutation({
    mutationFn: () => configuracaoInicialService.marcarVista(tenantId!),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [CONFIGURACAO_INICIAL_KEY] }),
  });

  const deveAbrir = souSuperAdmin && vista.data === false;
  return {
    deveAbrir,
    /** O tour espera: ainda não se sabe, ou o diálogo está para abrir. */
    pendente: carregandoSuperAdmin || (souSuperAdmin && vista.isLoading) || deveAbrir,
    /** Fecha agora e grava a marca; se a gravação falhar, não reabre nesta sessão. */
    fechar: () => {
      queryClient.setQueryData([CONFIGURACAO_INICIAL_KEY, tenantId], true);
      marcar.mutate();
    },
  };
}
