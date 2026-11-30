import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useMarcarProposta } from '@/hooks/useInsightsDaEmpresa';
import { ESTADO_DA_PROPOSTA, type TipoDeProposta } from '@/lib/prospecting/insights.constants';
import type { InformadoPeloTime } from '@/types/paginaDaEmpresa';
import { SugestaoDaIA } from './SugestaoDaIA';

/**
 * Liga a IA ao modal de Informar (US-0057): o que vai no topo do formulário e o que fazer ao salvar
 * (a proposta usada passa a aceita, com quem e quando).
 */
export function useSugestaoDaIA(companyId: string, tipo: TipoDeProposta) {
  const { can } = useAuth();
  const [usada, setUsada] = useState<string | null>(null);
  const marcar = useMarcarProposta(companyId);
  const sugestao = (preencher: (i: InformadoPeloTime) => void) => (
    <SugestaoDaIA companyId={companyId} tipo={tipo} preencher={preencher} onUsar={setUsada} podeGerar={can('prospeccao:gerar-insights')} />
  );
  const aoSalvar = () => {
    if (usada) marcar.mutate({ id: usada, estado: ESTADO_DA_PROPOSTA.ACEITA });
    setUsada(null);
  };
  return { sugestao, aoSalvar };
}
