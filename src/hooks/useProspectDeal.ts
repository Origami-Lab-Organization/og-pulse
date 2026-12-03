import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { fetchProspectProject } from '@/services/prospectDealService';
import { useOrcamentoVigente } from '@/hooks/useEstadoDoOrcamento';

/** Orçamento vinculado ao contato. Sem `orcamento:ler`, nem consulta: a resposta seria vazia. */
/** O orçamento que vale para a Oportunidade (US-0058): o aceito ou o mais recente não recusado. */
export function useProspectBudget(prospectId: string | null) {
  return useOrcamentoVigente(prospectId);
}

/** Projeto criado a partir do Ganho do contato. */
export function useProspectProject(prospectId: string | null) {
  return useQuery({
    queryKey: ['prospect-project', prospectId],
    queryFn: () => fetchProspectProject(prospectId!),
    enabled: !!prospectId,
  });
}
