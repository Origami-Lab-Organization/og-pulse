/**
 * Proposta e Ganho pelo orçamento no chat (US-0092, 03/12/2026) — a mesma regra da tela
 * (`@/lib/prospecting/proposta`), e o banco confere de novo (migration 20261203180000).
 *
 * - Mover para Proposta com só o Rascunho pede a confirmação da pessoa de que ele já foi enviado
 *   ao cliente (`orcamento_enviado`): confirmado, o Rascunho vira Enviado e o banco leva a
 *   Oportunidade; sem confirmação, nada muda. Sem orçamento, o banco recusa com a frase.
 * - Ganho é o aceite do orçamento enviado: sem ele, recusado antes de chamar o banco.
 */

import {
  ENTRADA_EM_PROPOSTA,
  FRASE_GANHO_SEM_ENVIADO,
  entradaEmProposta,
  orcamentoDoGanho,
} from '@/lib/prospecting/proposta';
import type { ProspectStage } from '@/types/prospect';
import * as db from './data.js';
import type { OrcamentoDoContato } from './types.js';

const ETAPA_PROPOSTA: ProspectStage = 'proposta';

/** O que aconteceu ao levar para Proposta: a frase da resposta, ou `null` quando só moveu. */
export async function levarParaProposta(prospectId: string, orcamentoEnviado: boolean, dia?: string): Promise<string | null> {
  const entrada = entradaEmProposta(await db.orcamentosDoContato(prospectId));
  if (entrada.tipo !== ENTRADA_EM_PROPOSTA.CONFIRMAR_ENVIO) {
    await db.moverEtapa(prospectId, ETAPA_PROPOSTA, dia);
    return null;
  }
  if (!orcamentoEnviado) {
    return `O orçamento "${entrada.rascunho.title}" está em Rascunho. Pergunte à pessoa se ele já foi enviado ao cliente; se sim, chame de novo com orcamento_enviado=true. Nada mudou.`;
  }
  await db.enviarOrcamento(entrada.rascunho.id);
  return `Orçamento "${entrada.rascunho.title}" marcado como Enviado.`;
}

/**
 * O orçamento que o Ganho aceita, lido antes de chamar o banco. Sem nenhum orçamento visível
 * (sem `orcamento:ler`, a RLS esconde), quem decide é o banco; com orçamentos e sem Enviado, recusa.
 */
export async function orcamentoParaOGanho(prospectId: string): Promise<OrcamentoDoContato | null> {
  const lista = await db.orcamentosDoContato(prospectId);
  const orcamento = orcamentoDoGanho(lista);
  if (lista.length > 0 && !orcamento) throw new db.ProspeccaoError(FRASE_GANHO_SEM_ENVIADO);
  return orcamento;
}
