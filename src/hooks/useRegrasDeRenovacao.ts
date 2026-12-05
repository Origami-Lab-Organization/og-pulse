import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useCatalogoDosProjetos } from '@/hooks/useCatalogoDosProjetos';
import { prazoDaRenovacao, SEM_REGRAS } from '@/lib/renovacao';
import { regrasDeRenovacaoService } from '@/services/regrasDeRenovacaoService';
import type { MudancasDaRenovacao } from '@/types/alertas';

/** Regra de renovação por linha e por serviço (US-0098). */

export const REGRAS_DE_RENOVACAO_KEY = 'regras-de-renovacao';

export function useRegrasDeRenovacao() {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [REGRAS_DE_RENOVACAO_KEY, tenantId],
    queryFn: () => regrasDeRenovacaoService.listar(tenantId as string),
    enabled: Boolean(tenantId),
  });
}

export function useSalvarRegrasDeRenovacao() {
  const { employee } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (mudancas: MudancasDaRenovacao) => regrasDeRenovacaoService.salvar(employee?.tenant_id as string, mudancas),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [REGRAS_DE_RENOVACAO_KEY] }),
  });
}

/**
 * O prazo da renovação de um projeto pelo serviço dele (`projects.service_line`), em dias antes do
 * fim; nulo = desligada. Sem conseguir ler a regra, vale o padrão (o de antes da US-0098).
 */
export function usePrazoDaRenovacao() {
  const { services, lines, carregando: carregandoCatalogo } = useCatalogoDosProjetos();
  const { data: regras, isLoading } = useRegrasDeRenovacao();
  const prazoDe = useCallback(
    (serviceLine: string | null | undefined) => prazoDaRenovacao(serviceLine, services ?? [], lines ?? [], regras ?? SEM_REGRAS),
    [services, lines, regras],
  );
  return { prazoDe, carregando: carregandoCatalogo || isLoading };
}
