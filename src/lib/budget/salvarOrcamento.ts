import { podeTerOrcamento } from './estadoDoOrcamento';
import type { SalvarDoOrcamento } from '@/types/comissaoPorIndicacao';
import { cobrancaPorHoraIncompleta } from './cobrancaPorHora';
import { indicacaoIncompleta } from './comissaoPorIndicacao';
import { comissaoIncompleta } from './custosDoOrcamento';

/** Algum dado do formulário que o banco recusaria: hora, indicação ou comissão paga incompleta. */
const formularioIncompleto = (e: SalvarDoOrcamento): boolean =>
  cobrancaPorHoraIncompleta(e.formulario, e.cargos, e.aoBater) ||
  indicacaoIncompleta(e.formulario, e.indicacao) ||
  e.comissoes.some(comissaoIncompleta);

/**
 * Salvar fica bloqueado com a margem abaixo do mínimo sem a confirmação do admin, com a cobrança por
 * hora incompleta (US-0061), com a comissão por indicação incompleta (US-0062) ou com uma comissão
 * paga sem beneficiário ou sem número (US-0063, que o banco recusa pelos CHECK de budget_comissoes).
 */
export function salvarBloqueado(e: SalvarDoOrcamento): boolean {
  if (e.abaixo && e.isAdmin && !e.confirmado) return true;
  return formularioIncompleto(e);
}

/**
 * Sem cliente, o orçamento leva o nome da empresa da Oportunidade: o banco pede cliente ou nome, e a
 * maioria das Oportunidades qualificadas ainda não é cliente.
 */
export function nomeSemCliente(clientId: string | undefined, oportunidade: { company?: { name?: string | null } | null } | null | undefined): string | undefined {
  if (clientId) return undefined;
  return oportunidade?.company?.name ?? undefined;
}

/** A Oportunidade do orçamento: a do endereço ao criar, a gravada ao editar. */
export const oportunidadeDoOrcamento = (doEndereco: string | null, salvo: { prospect_id?: string | null } | null | undefined): string | null =>
  doEndereco ?? salvo?.prospect_id ?? null;

/**
 * Por que o orçamento novo não nasce desta Oportunidade, ou nulo: só de Oportunidade qualificada ou
 * Ganho (US-0058) e com o serviço dela escolhido (US-0091). Ao editar, não se pergunta.
 */
export function motivoParaNaoOrcar(
  editando: boolean,
  oportunidade: { stage: string; service_id?: string | null } | null | undefined,
): string | null {
  if (editando || !oportunidade) return null;
  if (!podeTerOrcamento(oportunidade.stage)) return 'O orçamento nasce de uma Oportunidade qualificada';
  return oportunidade.service_id ? null : 'Escolha o serviço da Oportunidade antes de criar o orçamento';
}

/** O orçamento novo nasce com o serviço da Oportunidade (US-0091); o que já existe fica com o gravado. */
export function servicoDoNovoOrcamento(
  editando: boolean,
  oportunidade: { service_id?: string | null } | null | undefined,
): string | null {
  if (editando) return null;
  return oportunidade?.service_id ?? null;
}
