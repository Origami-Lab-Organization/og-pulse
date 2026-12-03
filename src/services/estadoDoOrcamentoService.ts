import { supabase } from '@/integrations/supabase/client';
import { ESTADO_DO_ORCAMENTO } from '@/lib/budget/estadoDoOrcamento.constants';
import { estadoDoOrcamento } from '@/lib/budget/estadoDoOrcamento';

/**
 * Ações dos estados do orçamento (US-0058, migration 20261130100000). São funções do banco: elas
 * conferem a capacidade, o tenant e o estado, e os estados só mudam por elas.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- funções criadas depois da última geração de tipos
const banco = supabase as any;

async function chamar(nome: string, args: Record<string, unknown>) {
  const { data, error } = await banco.rpc(nome, args);
  if (error) throw error;
  return data;
}

export const enviarOrcamento = (id: string, validade: string | null) =>
  chamar('enviar_orcamento', { p_id: id, p_validade: validade });

export const registrarResposta = (id: string, aceito: boolean) =>
  chamar('registrar_resposta_do_orcamento', { p_id: id, p_aceito: aceito });

export const prorrogarOrcamento = (id: string, validade: string) =>
  chamar('prorrogar_orcamento', { p_id: id, p_validade: validade });

export const novaVersaoDoOrcamento = async (id: string): Promise<number> => Number(await chamar('nova_versao_do_orcamento', { p_id: id }));

/** Validade padrão do tenant (dias); sem configuração, nula (vale o padrão). */
export async function lerValidadePadrao(tenantId: string): Promise<number | null> {
  const { data, error } = await banco.from('comercial_settings').select('validade_orcamento_dias').eq('tenant_id', tenantId).maybeSingle();
  if (error) throw error;
  return data?.validade_orcamento_dias ?? null;
}

export async function gravarValidadePadrao(tenantId: string, dias: number): Promise<void> {
  const { error } = await banco
    .from('comercial_settings')
    .upsert({ tenant_id: tenantId, validade_orcamento_dias: dias, updated_at: new Date().toISOString() }, { onConflict: 'tenant_id' });
  if (error) throw error;
}

/**
 * O projeto nasce do orçamento aceito. Desde a US-0092 quem aceita é o Ganho, no banco (o Enviado
 * vira Aceito no mesmo passo); criar o projeto não aceita mais nada, e o Rascunho nunca.
 */
export function exigirOrcamentoAceito(orcamento: { status: string }): void {
  if (estadoDoOrcamento(orcamento.status) === ESTADO_DO_ORCAMENTO.ACEITO) return;
  throw new Error('O orçamento ainda não foi aceito: registre o Ganho na Oportunidade, com o orçamento enviado.');
}
