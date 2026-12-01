import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { avaliarConfiguracao } from '@/lib/configuracoes/minimoParaFuncionar';
import { fetchContagensDeConfiguracao } from '@/services/configuracaoMinimaService';
import type { EstadoDaConfiguracao } from '@/types/configuracao';

/**
 * O que falta para a conta funcionar (US-0065, ADR-0058), para o avatar, o menu e a Visão geral.
 *
 * Só para quem tem `configuracao:editar`: é quem pode resolver as pendências. Para os outros a
 * consulta nem roda, e nada de pendência aparece.
 *
 * O progresso não é gravado. Toda tela de parâmetro que salva algo invalida
 * `CONFIGURACAO_MINIMA_KEY`, e o resto do tempo vale o `staleTime`: abrir o menu não dispara
 * dez contagens a cada clique.
 */

export const CONFIGURACAO_MINIMA_KEY = 'configuracao-minima';

interface UseConfiguracaoMinima {
  estado: EstadoDaConfiguracao | undefined;
  isLoading: boolean;
  isError: boolean;
  /** Quem vê a Visão geral e o contador. */
  podeConfigurar: boolean;
}

export function useConfiguracaoMinima(): UseConfiguracaoMinima {
  const { employee, user, can } = useAuth();
  const tenantId = employee?.tenant_id;
  const podeConfigurar = can('configuracao:editar');
  const ano = new Date().getFullYear();

  const query = useQuery({
    queryKey: [CONFIGURACAO_MINIMA_KEY, tenantId, ano, user?.id],
    enabled: !!tenantId && !!user?.id && podeConfigurar,
    queryFn: () => fetchContagensDeConfiguracao(tenantId as string, ano, user!.id),
    staleTime: 60_000,
  });

  const estado = useMemo(
    () => (query.data ? avaliarConfiguracao(query.data, can, ano) : undefined),
    [query.data, can, ano],
  );

  return { estado, isLoading: query.isLoading, isError: query.isError, podeConfigurar };
}
