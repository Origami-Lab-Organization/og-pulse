import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { comissaoGravada, somaDosPercentuais } from '@/lib/budget/custosDoOrcamento';
import { listarComissoes } from '@/services/comissoesDoOrcamentoService';
import type { ComissaoPaga } from '@/types/custosDoOrcamento';

export function useComissoesGravadas(budgetId: string | null | undefined) {
  return useQuery({
    queryKey: ['budget-comissoes', budgetId],
    queryFn: () => listarComissoes(budgetId!),
    enabled: !!budgetId,
  });
}

/**
 * As comissões pagas do orçamento (US-0063), carregadas uma vez por orçamento. Mudar a lista acerta o
 * percentual de comissão do markup (a soma das em percentual); o orçamento antigo, sem lista, mantém o
 * percentual que tinha até alguém mexer nas comissões.
 */
export function useComissoesPagas(budgetId: string | null | undefined, onPercentual: (v: number) => void) {
  const { data } = useComissoesGravadas(budgetId);
  const [lista, setLista] = useState<ComissaoPaga[]>([]);
  const carregado = useRef<string | null>(null);
  useEffect(() => {
    if (!budgetId || !data || carregado.current === budgetId) return;
    carregado.current = budgetId;
    setLista(data.map(comissaoGravada));
  }, [budgetId, data]);
  const mudar = (nova: ComissaoPaga[]) => {
    setLista(nova);
    onPercentual(somaDosPercentuais(nova));
  };
  return { lista, mudar };
}
