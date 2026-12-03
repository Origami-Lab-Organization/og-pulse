import { useEffect, useRef, useState } from 'react';
import { aoBaterOTetoGravado } from '@/lib/budget/cobrancaPorHora';
import type { AoBaterOTeto } from '@/types/cobrancaPorHora';

/**
 * O combinado ao bater o teto (US-0061), carregado uma vez por orçamento: o refetch não apaga o que a
 * pessoa já escolheu na tela.
 */
export function useAoBaterOTeto(salvo: { id: string; ao_bater_o_teto?: string | null } | null | undefined) {
  const [aoBaterOTeto, setAoBaterOTeto] = useState<AoBaterOTeto | null>(null);
  const carregado = useRef<string | null>(null);
  useEffect(() => {
    if (!salvo?.id || carregado.current === salvo.id) return;
    carregado.current = salvo.id;
    setAoBaterOTeto(aoBaterOTetoGravado(salvo.ao_bater_o_teto));
  }, [salvo]);
  return { aoBaterOTeto, setAoBaterOTeto };
}
