import type { ReactNode } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';
import { useConfirmarAcao } from '@/hooks/useConfirmarAcao';
import { CHAVE_DOS_ORCAMENTOS } from '@/hooks/useEstadoDoOrcamento';
import { useUpdateProspectStage } from '@/hooks/useProspects';
import { mensagemParaUsuario } from '@/lib/errors/userMessage';
import { ENTRADA_EM_PROPOSTA, entradaEmProposta } from '@/lib/prospecting/proposta';
import { enviarOrcamento } from '@/services/estadoDoOrcamentoService';
import { fetchProspectBudgets } from '@/services/prospectDealService';
import type { ProspectStage, ProspectWithCompany } from '@/types/prospect';
import type { ProspectBudgetLite } from '@/types/prospectDeal';

const ETAPA_PROPOSTA: ProspectStage = 'proposta';

/** Os orçamentos da Oportunidade; sem `orcamento:ler` (ou se a leitura falha), quem decide é o banco. */
async function lerOrcamentos(qc: QueryClient, prospectId: string, podeLer: boolean): Promise<ProspectBudgetLite[]> {
  if (!podeLer) return [];
  try {
    return await qc.fetchQuery({ queryKey: [CHAVE_DOS_ORCAMENTOS, prospectId], queryFn: () => fetchProspectBudgets(prospectId) });
  } catch {
    return [];
  }
}

function recarregar(qc: QueryClient) {
  ['prospects', 'prospect', CHAVE_DOS_ORCAMENTOS, 'budgets', 'budget'].forEach((chave) =>
    qc.invalidateQueries({ queryKey: [chave] }),
  );
}

/**
 * Levar a Oportunidade para Proposta (US-0092): com orçamento Enviado, move; com só o Rascunho,
 * pergunta se ele já foi enviado ao cliente e, confirmando, o envia (o banco leva a Oportunidade);
 * sem orçamento, tenta mover e o banco recusa com a frase para a pessoa. Não confirmando, nada muda.
 */
export function useLevarParaProposta(): { levar: (prospect: ProspectWithCompany) => Promise<void>; confirmacao: ReactNode } {
  const qc = useQueryClient();
  const { can } = useAuth();
  const moverEtapa = useUpdateProspectStage();
  const { pedir, confirmacao } = useConfirmarAcao();

  const enviar = async (rascunho: ProspectBudgetLite) => {
    try {
      await enviarOrcamento(rascunho.id, null);
    } catch (erro) {
      toast({ title: 'Não deu para enviar o orçamento', description: mensagemParaUsuario(erro), variant: 'destructive' });
      throw erro;
    }
    recarregar(qc);
    toast({ title: 'Oportunidade movida', description: 'Agora em Proposta.' });
  };

  const levar = async (prospect: ProspectWithCompany) => {
    const entrada = entradaEmProposta(await lerOrcamentos(qc, prospect.id, can('orcamento:ler')));
    if (entrada.tipo !== ENTRADA_EM_PROPOSTA.CONFIRMAR_ENVIO) {
      moverEtapa.mutate({ id: prospect.id, stage: ETAPA_PROPOSTA });
      return;
    }
    pedir({
      titulo: 'O orçamento já foi enviado ao cliente?',
      descricao: `“${entrada.rascunho.title}” passa a Enviado.`,
      rotuloConfirmar: 'Marcar como enviado',
      perigo: false,
      onConfirmar: () => enviar(entrada.rascunho),
    });
  };

  return { levar, confirmacao };
}
