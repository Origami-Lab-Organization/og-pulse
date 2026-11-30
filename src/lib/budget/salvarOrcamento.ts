import type { SalvarDoOrcamento } from '@/types/comissaoPorIndicacao';
import { cobrancaPorHoraIncompleta } from './cobrancaPorHora';
import { indicacaoIncompleta } from './comissaoPorIndicacao';

/**
 * Salvar fica bloqueado com a margem abaixo do mínimo sem a confirmação do admin, com a cobrança por
 * hora incompleta (US-0061) ou com a comissão por indicação incompleta (US-0062).
 */
export function salvarBloqueado(e: SalvarDoOrcamento): boolean {
  if (e.abaixo && e.isAdmin && !e.confirmado) return true;
  return cobrancaPorHoraIncompleta(e.formulario, e.cargos, e.aoBater) || indicacaoIncompleta(e.formulario, e.indicacao);
}

/** A Oportunidade do orçamento: a do endereço ao criar, a gravada ao editar. */
export const oportunidadeDoOrcamento = (doEndereco: string | null, salvo: { prospect_id?: string | null } | null | undefined): string | null =>
  doEndereco ?? salvo?.prospect_id ?? null;
