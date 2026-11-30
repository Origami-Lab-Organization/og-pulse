import { useCallback, useEffect, useRef, useState } from 'react';
import type { DadosComerciaisDoOrcamento } from '@/types/estadoDoOrcamento';

const VAZIO: DadosComerciaisDoOrcamento = { linhaId: '', serviceId: '', revenueModelId: '', validUntil: '' };

interface OrcamentoSalvo {
  id?: string;
  is_template?: boolean | null;
  service_id?: string | null;
  revenue_model_id?: string | null;
  valid_until?: string | null;
}

const doSalvo = (b: OrcamentoSalvo): DadosComerciaisDoOrcamento => ({
  linhaId: '',
  serviceId: b.service_id ?? '',
  revenueModelId: b.revenue_model_id ?? '',
  validUntil: b.valid_until ?? '',
});

/**
 * Os dados comerciais do orçamento no formulário (US-0058): nascem do orçamento salvo, ao editar, e
 * viram os campos que o `budgetService` grava.
 */
export function useDadosComerciaisDoOrcamento(salvo: OrcamentoSalvo | null | undefined, criandoModelo: boolean) {
  // O modelo de serviço (template) não tem serviço, modelo nem validade.
  const eModelo = criandoModelo || !!salvo?.is_template;
  const [dados, setDados] = useState<DadosComerciaisDoOrcamento>(VAZIO);
  // Carrega uma vez por orçamento: recarregar a consulta não apaga o que a pessoa digitou.
  const carregado = useRef<string | null>(null);
  useEffect(() => {
    if (!salvo?.id || carregado.current === salvo.id) return;
    carregado.current = salvo.id;
    setDados(doSalvo(salvo));
  }, [salvo]);
  const mudar = useCallback((parte: Partial<DadosComerciaisDoOrcamento>) => setDados((atual) => ({ ...atual, ...parte })), []);
  const paraSalvar = () => (eModelo ? {} : {
    serviceId: dados.serviceId || null,
    revenueModelId: dados.revenueModelId || null,
    validUntil: dados.validUntil || undefined,
  });
  return { dados, mudar, paraSalvar, eModelo };
}
