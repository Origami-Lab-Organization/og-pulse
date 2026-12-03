import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useProspect } from '@/hooks/useProspects';
import { INDICACAO_VAZIA, indicacaoGravada } from '@/lib/budget/comissaoPorIndicacao';
import { cadastrarEmpresaAtendida } from '@/services/empresaAtendidaService';
import { prospectCompanyService } from '@/services/prospectCompanyService';
import type { BudgetDB } from '@/types/budget';
import type { CompanyPrefill } from '@/types/cnpjLookup';
import type { DadosDaIndicacao } from '@/types/comissaoPorIndicacao';

/** Os dados da comissão por indicação (US-0062), carregados uma vez por orçamento. */
export function useComissaoPorIndicacao(salvo: BudgetDB | null | undefined) {
  const [dados, setDados] = useState<DadosDaIndicacao>(INDICACAO_VAZIA);
  const carregado = useRef<string | null>(null);
  useEffect(() => {
    if (!salvo?.id || carregado.current === salvo.id) return;
    carregado.current = salvo.id;
    setDados(indicacaoGravada(salvo));
  }, [salvo]);
  return { dados, setDados };
}

/** Uma empresa do Pulse pelo id (a atendida ou a que paga). */
export function useEmpresaDoPulse(id: string | null | undefined) {
  return useQuery({
    queryKey: ['prospect-company', id],
    queryFn: () => prospectCompanyService.getById(id!),
    enabled: !!id,
  });
}

/** Cadastra a empresa atendida que ainda não está no Pulse. */
export function useCadastrarEmpresaAtendida() {
  const { employee } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (prefill: CompanyPrefill) => cadastrarEmpresaAtendida(prefill, employee!.tenant_id, employee!.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['prospect-companies'] });
      qc.invalidateQueries({ queryKey: ['prospect-companies-search'] });
    },
  });
}

/** Os nomes da atendida e de quem paga (a empresa da Oportunidade), com "—" enquanto não há. */
export function useNomesDaIndicacao(empresaAtendidaId: string | null, oportunidadeId: string | null) {
  const { data: atendida } = useEmpresaDoPulse(empresaAtendidaId);
  const { data: oportunidade } = useProspect(oportunidadeId);
  return { atendida: atendida?.name ?? '—', pagadora: oportunidade?.company?.name ?? '—' };
}
