import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';
import { mensagemParaUsuario } from '@/lib/errors/userMessage';
import { VALIDADE_PADRAO_DIAS } from '@/lib/budget/estadoDoOrcamento.constants';
import { orcamentoVigente } from '@/lib/budget/estadoDoOrcamento';
import {
  enviarOrcamento, gravarValidadePadrao, lerValidadePadrao, novaVersaoDoOrcamento, prorrogarOrcamento, registrarResposta,
} from '@/services/estadoDoOrcamentoService';
import { fetchProspectBudgets } from '@/services/prospectDealService';

/** Estados do orçamento (US-0058): os orçamentos da Oportunidade, as ações e a validade padrão. */

/** Chave dos orçamentos de uma Oportunidade: `[CHAVE_DOS_ORCAMENTOS, prospectId]`. */
export const CHAVE_DOS_ORCAMENTOS = 'prospect-budgets';
const CHAVE_DA_VALIDADE = 'validade-padrao-do-orcamento';

export function useOrcamentosDaOportunidade(prospectId: string | null) {
  const { can } = useAuth();
  return useQuery({
    queryKey: [CHAVE_DOS_ORCAMENTOS, prospectId],
    queryFn: () => fetchProspectBudgets(prospectId!),
    enabled: !!prospectId && can('orcamento:ler'),
  });
}

/** O orçamento que vale para a Oportunidade: o aceito ou o mais recente não recusado. */
export function useOrcamentoVigente(prospectId: string | null) {
  const consulta = useOrcamentosDaOportunidade(prospectId);
  return { ...consulta, data: orcamentoVigente(consulta.data ?? []) };
}

export function useValidadePadrao() {
  const { employee } = useAuth();
  return useQuery({
    queryKey: [CHAVE_DA_VALIDADE, employee?.tenant_id],
    queryFn: async () => (await lerValidadePadrao(employee!.tenant_id)) ?? VALIDADE_PADRAO_DIAS,
    enabled: !!employee?.tenant_id,
  });
}

export function useGravarValidadePadrao() {
  const { employee } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dias: number) => gravarValidadePadrao(employee!.tenant_id, dias),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [CHAVE_DA_VALIDADE] });
      toast({ title: 'Validade padrão salva' });
    },
    onError: (erro) => toast({ title: 'Não deu para salvar a validade', description: mensagemParaUsuario(erro), variant: 'destructive' }),
  });
}

/**
 * Recarrega tudo que mostra o orçamento depois de uma ação. Enviar, recusar, vencer e prorrogar
 * mudam a etapa da Oportunidade (Proposta, US-0092): o Pipeline recarrega junto.
 */
function useRecarregarOrcamento() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['budgets'] });
    qc.invalidateQueries({ queryKey: ['budget'] });
    qc.invalidateQueries({ queryKey: [CHAVE_DOS_ORCAMENTOS] });
    qc.invalidateQueries({ queryKey: ['prospects'] });
    qc.invalidateQueries({ queryKey: ['prospect'] });
  };
}

function useAcao<T>(fazer: (args: T) => Promise<unknown>, pronto: string) {
  const recarregar = useRecarregarOrcamento();
  return useMutation({
    mutationFn: fazer,
    onSuccess: () => {
      recarregar();
      toast({ title: pronto });
    },
    onError: (erro) => toast({ title: 'Não deu para mudar o orçamento', description: mensagemParaUsuario(erro), variant: 'destructive' }),
  });
}

export const useEnviarOrcamento = () =>
  useAcao(({ id, validade }: { id: string; validade: string | null }) => enviarOrcamento(id, validade), 'Orçamento enviado');

export const useRegistrarResposta = () =>
  useAcao(({ id, aceito }: { id: string; aceito: boolean }) => registrarResposta(id, aceito), 'Resposta registrada');

export const useProrrogarOrcamento = () =>
  useAcao(({ id, validade }: { id: string; validade: string }) => prorrogarOrcamento(id, validade), 'Validade prorrogada');

export const useNovaVersao = () => useAcao(({ id }: { id: string }) => novaVersaoDoOrcamento(id), 'Versão nova em rascunho');
