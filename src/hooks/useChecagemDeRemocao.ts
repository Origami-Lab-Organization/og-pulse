import { useQuery } from '@tanstack/react-query';
import { projectService } from '@/services/projectService';
import type { ChecagemDeRemocao } from '@/types/projetoRemocao';

/**
 * Antes de excluir projeto (US-0085): tem lançamento (só arquiva) e tem atividade (exclui com
 * justificativa)? Lê de novo a cada abertura do diálogo. Sem conseguir confirmar, fica no caminho
 * que não apaga nada: trata como "tem lançamento" e oferece "Marcar como cancelado".
 */
export function useChecagemDeRemocao(projectId: string, aberto: boolean) {
  const consulta = useQuery({
    queryKey: ['checagem-de-remocao', projectId],
    queryFn: async (): Promise<ChecagemDeRemocao> => {
      const [temLancamento, temAtividade] = await Promise.all([
        projectService.temLancamento(projectId),
        projectService.hasActivity(projectId),
      ]);
      return { temLancamento, temAtividade };
    },
    enabled: aberto && Boolean(projectId),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const checagem: ChecagemDeRemocao = consulta.isError
    ? { temLancamento: true, temAtividade: true }
    : consulta.data ?? { temLancamento: false, temAtividade: false };

  return { checando: consulta.isPending, ...checagem };
}
