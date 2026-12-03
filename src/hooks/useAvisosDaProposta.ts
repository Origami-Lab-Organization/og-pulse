import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { CHAVE_DOS_ORCAMENTOS } from '@/hooks/useEstadoDoOrcamento';
import { avisoDaProposta } from '@/lib/prospecting/proposta';
import { fetchOrcamentosDasPropostas } from '@/services/prospectDealService';
import type { ProspectStage, ProspectWithCompany } from '@/types/prospect';
import type { OrcamentoDoQuadro } from '@/types/prospectDeal';
import type { AvisoDaProposta } from '@/types/proposta';

const ETAPA_PROPOSTA: ProspectStage = 'proposta';

function agruparPorOportunidade(orcamentos: OrcamentoDoQuadro[]): Map<string, OrcamentoDoQuadro[]> {
  const mapa = new Map<string, OrcamentoDoQuadro[]>();
  for (const o of orcamentos) mapa.set(o.prospect_id, [...(mapa.get(o.prospect_id) ?? []), o]);
  return mapa;
}

/**
 * O aviso de orçamento vencido ou recusado de cada Oportunidade em Proposta do quadro (US-0092,
 * 03/12/2026), numa leitura só. A chave começa pela dos orçamentos da Oportunidade: enviar, recusar,
 * vencer e a versão nova recarregam o quadro junto. Sem `orcamento:ler`, nenhum aviso.
 */
export function useAvisosDaProposta(prospects: ProspectWithCompany[]): Map<string, AvisoDaProposta> {
  const { can } = useAuth();
  const ids = useMemo(() => prospects.filter((p) => p.stage === ETAPA_PROPOSTA).map((p) => p.id).sort(), [prospects]);
  const { data = [] } = useQuery({
    queryKey: [CHAVE_DOS_ORCAMENTOS, 'quadro', ids],
    queryFn: () => fetchOrcamentosDasPropostas(ids),
    enabled: ids.length > 0 && can('orcamento:ler'),
    staleTime: 60_000,
  });
  return useMemo(() => {
    const porOportunidade = agruparPorOportunidade(data);
    const avisos = new Map<string, AvisoDaProposta>();
    for (const id of ids) {
      const aviso = avisoDaProposta(ETAPA_PROPOSTA, porOportunidade.get(id) ?? []);
      if (aviso) avisos.set(id, aviso);
    }
    return avisos;
  }, [data, ids]);
}
