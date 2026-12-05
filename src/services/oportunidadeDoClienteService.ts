import { parametrosDaQualificada } from '@/lib/prospecting/oportunidadeDoCliente';
import { rpc, tabela } from '@/services/prospectingTables';
import { PROSPECT_TERMINAL_STAGES } from '@/types/prospect';
import type { ClienteDaEmpresa, ExtensaoDoProjeto, PedidoDaQualificada } from '@/types/oportunidadeDoCliente';

/** Oportunidade de quem já é cliente (US-0101): as funções do banco e a lista de extensões do projeto. */

interface LinhaDoCliente {
  relacao: ClienteDaEmpresa['relacao'];
  projeto_id: string | null;
  projeto_nome: string | null;
  servico_id: string | null;
  fonte: string;
}

/** Cliente ativo ou Já foi cliente; nulo quando a empresa não é cliente. */
export async function fetchClienteDaEmpresa(companyId: string): Promise<ClienteDaEmpresa | null> {
  const { data, error } = await rpc('cliente_da_empresa', { p_company_id: companyId });
  if (error) throw error;
  const linha = ((data ?? []) as LinhaDoCliente[])[0];
  if (!linha) return null;
  return {
    relacao: linha.relacao,
    projetoId: linha.projeto_id,
    projetoNome: linha.projeto_nome,
    servicoId: linha.servico_id,
    fonte: linha.fonte,
  };
}

/** Abre a Oportunidade já qualificada pela empresa ou pelo projeto; devolve o id dela. */
export async function abrirOportunidadeQualificada(pedido: PedidoDaQualificada): Promise<string> {
  const { funcao, args } = parametrosDaQualificada(pedido);
  const { data, error } = await rpc(funcao, args);
  if (error) throw error;
  return data as string;
}

/** As Oportunidades de extensão abertas do projeto: as que terminam em Ganho ou Perda saem (cenário 7). */
export async function fetchExtensoesDoProjeto(projectId: string): Promise<ExtensaoDoProjeto[]> {
  const { data, error } = await tabela('prospects')
    .select('id, stage, title, service_id, owner_id')
    .eq('extensao_do_projeto_id', projectId)
    .not('stage', 'in', `(${PROSPECT_TERMINAL_STAGES.join(',')})`)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as ExtensaoDoProjeto[];
}
