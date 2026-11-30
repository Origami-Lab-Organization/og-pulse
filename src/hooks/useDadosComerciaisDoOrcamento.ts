import { useEffect, useRef, useState } from 'react';
import type { DadosComerciaisDoOrcamento } from '@/types/estadoDoOrcamento';

const VAZIO: DadosComerciaisDoOrcamento = { serviceId: '', revenueModelId: '', chancePercent: '', validUntil: '' };

interface OrcamentoSalvo {
  id?: string;
  is_template?: boolean | null;
  service_id?: string | null;
  revenue_model_id?: string | null;
  chance_percent?: number | null;
  valid_until?: string | null;
}

const doSalvo = (b: OrcamentoSalvo): DadosComerciaisDoOrcamento => ({
  serviceId: b.service_id ?? '',
  revenueModelId: b.revenue_model_id ?? '',
  chancePercent: b.chance_percent == null ? '' : String(b.chance_percent),
  validUntil: b.valid_until ?? '',
});

function chanceValida(texto: string): number | null {
  const n = Number(texto.replace(',', '.'));
  return texto.trim() && Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

/**
 * Os dados comerciais do orçamento no formulário (US-0058): nascem do orçamento salvo, ao editar, e
 * viram os campos que o `budgetService` grava.
 */
export function useDadosComerciaisDoOrcamento(salvo: OrcamentoSalvo | null | undefined, criandoModelo: boolean) {
  // O modelo de serviço (template) não tem serviço, modelo, chance nem validade.
  const eModelo = criandoModelo || !!salvo?.is_template;
  const [dados, setDados] = useState<DadosComerciaisDoOrcamento>(VAZIO);
  // Carrega uma vez por orçamento: recarregar a consulta não apaga o que a pessoa digitou.
  const carregado = useRef<string | null>(null);
  useEffect(() => {
    if (!salvo?.id || carregado.current === salvo.id) return;
    carregado.current = salvo.id;
    setDados(doSalvo(salvo));
  }, [salvo]);
  const mudar = (parte: Partial<DadosComerciaisDoOrcamento>) => setDados((atual) => ({ ...atual, ...parte }));
  const paraSalvar = () => (eModelo ? {} : {
    serviceId: dados.serviceId || null,
    revenueModelId: dados.revenueModelId || null,
    chancePercent: chanceValida(dados.chancePercent),
    validUntil: dados.validUntil || undefined,
  });
  return { dados, mudar, paraSalvar, eModelo };
}
