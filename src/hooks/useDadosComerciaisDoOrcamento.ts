import { useCallback, useEffect, useRef, useState } from 'react';
import { useServiceRevenueModels } from '@/hooks/useServiceRevenueModels';
import { useServices } from '@/hooks/useServices';
import { combinaPercentual, formularioDoModelo } from '@/lib/budget/modeloDoOrcamento';
import type { DadosComerciaisDoOrcamento } from '@/types/estadoDoOrcamento';
import type { BillingType } from '@/types/service';

const VAZIO: DadosComerciaisDoOrcamento = { linhaId: '', serviceId: '', revenueModelId: '', validUntil: '', parcelas: '1' };

interface OrcamentoSalvo {
  id?: string;
  is_template?: boolean | null;
  service_id?: string | null;
  revenue_model_id?: string | null;
  valid_until?: string | null;
  parcelas?: number | null;
}

const doSalvo = (b: OrcamentoSalvo): DadosComerciaisDoOrcamento => ({
  linhaId: '',
  serviceId: b.service_id ?? '',
  revenueModelId: b.revenue_model_id ?? '',
  validUntil: b.valid_until ?? '',
  parcelas: String(b.parcelas ?? 1),
});

/** 1 a 120 parcelas; fora disso, nulo (o banco recusa). */
function parcelasValidas(texto: string): number | null {
  const n = Number(texto);
  return Number.isInteger(n) && n >= 1 && n <= 120 ? n : null;
}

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
    // Vazia vai como '' (e o service grava nulo): undefined o update ignora, e a validade não sairia.
    validUntil: dados.validUntil,
    parcelas: parcelasValidas(dados.parcelas),
  });
  // Orçamento da Oportunidade só anda com o modelo de receita escolhido.
  return { dados, mudar, paraSalvar, eModelo, faltaModelo: !eModelo && !dados.revenueModelId };
}

/**
 * O modelo de receita escolhido decide o formulário do orçamento (30/11/2026), no lugar do antigo
 * "Tipo de orçamento": avisa o formulário cada vez que o formulário do modelo muda. O primeiro
 * aplicado é o do carregamento (ou a primeira escolha, num orçamento novo) e vai com `trocou = false`:
 * quem recebe não desfaz o que o carregamento marcou, como a Cortesia contínua.
 */
export function useFormularioPeloModelo(revenueModelId: string, aplicar: (tipo: BillingType, trocou: boolean) => void) {
  const { data: modelos = [] } = useServiceRevenueModels();
  const modelo = modelos.find((m) => m.id === revenueModelId);
  const tipo = modelo ? formularioDoModelo(modelo) : null;
  const aplicado = useRef<BillingType | null>(null);
  useEffect(() => {
    if (!tipo || tipo === aplicado.current) return;
    const trocou = aplicado.current !== null;
    aplicado.current = tipo;
    aplicar(tipo, trocou);
  }, [tipo, aplicar]);
}

/** Chance padrão do serviço escolhido (catálogo, US-0046): pondera só o percentual (US-0060). */
export function useChanceDoServico(serviceId: string): number | null {
  const { data: servicos = [] } = useServices();
  return servicos.find((s) => s.id === serviceId)?.chancePadraoPercent ?? null;
}

/** O modelo escolhido junta o percentual a outra forma (escopo fixo + percentual, US-0060). */
export function useModeloComPercentual(revenueModelId: string): boolean {
  const { data: modelos = [] } = useServiceRevenueModels();
  return combinaPercentual(modelos.find((m) => m.id === revenueModelId));
}
