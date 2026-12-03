/**
 * Proposta e Ganho pelo orçamento no chat (US-0092, 03/12/2026) — a mesma regra da tela
 * (`@/lib/prospecting/proposta`), e o banco confere de novo (migration 20261203180000).
 *
 * - Mover para Proposta com só o Rascunho pede a confirmação da pessoa de que ele já foi enviado
 *   ao cliente (`orcamento_enviado`): confirmado, o Rascunho vira Enviado e o banco leva a
 *   Oportunidade; sem confirmação, nada muda. Sem orçamento, o banco recusa com a frase.
 * - De Proposta só se sai para Ganho ou Perda: `move_contact_stage` recusa a volta.
 * - Proposta, como a qualificada, exige o serviço da Oportunidade (US-0091): `servico_id`.
 * - Ganho é o aceite do orçamento enviado: sem ele, recusado antes de chamar o banco; com mais de um
 *   Enviado, a pessoa diz qual o cliente aceitou (`orcamento_id`).
 */

import {
  ENTRADA_EM_PROPOSTA,
  FRASE_ESCOLHA_O_ORCAMENTO,
  FRASE_GANHO_SEM_ENVIADO,
  entradaEmProposta,
  opcoesDoGanho,
  orcamentoDoGanho,
  travaDaProposta,
} from '@/lib/prospecting/proposta';
import type { ProspectStage } from '@/types/prospect';
import * as db from './data.js';
import { reais } from './format.js';
import type { OrcamentoDoContato } from './types.js';

const ETAPA_PROPOSTA: ProspectStage = 'proposta';

/**
 * O que aconteceu ao levar para Proposta: a frase da resposta, ou `null` quando só moveu.
 * `servicoId` (US-0091): o serviço de quem ainda não tem — Proposta também exige serviço.
 */
export async function levarParaProposta(
  prospectId: string,
  orcamentoEnviado: boolean,
  dia?: string,
  servicoId?: string,
): Promise<string | null> {
  const entrada = entradaEmProposta(await db.orcamentosDoContato(prospectId));
  if (entrada.tipo !== ENTRADA_EM_PROPOSTA.CONFIRMAR_ENVIO) {
    await db.moverEtapa(prospectId, ETAPA_PROPOSTA, dia, servicoId);
    return null;
  }
  if (!orcamentoEnviado) {
    return `O orçamento "${entrada.rascunho.title}" está em Rascunho. Pergunte à pessoa se ele já foi enviado ao cliente; se sim, chame de novo com orcamento_enviado=true. Nada mudou.`;
  }
  if (servicoId) await db.definirServico(prospectId, servicoId);
  await db.enviarOrcamento(entrada.rascunho.id);
  return `Orçamento "${entrada.rascunho.title}" marcado como Enviado.`;
}

/** De Proposta só se sai para Ganho ou Perda (a mesma frase do banco), antes de chamar o banco. */
export function exigirSaidaDaProposta(nome: string, origem: ProspectStage, destino: ProspectStage): void {
  const trava = travaDaProposta(origem, destino);
  if (trava) throw new db.ProspeccaoError(`${nome}: ${trava} Use mark_contact_won ou discard_contact.`);
}

const linhaDaOpcao = (o: OrcamentoDoContato) => `- \`${o.id}\` — ${o.title} · ${reais(Number(o.final_total ?? 0))}`;

function exigirEscolhaValida(lista: OrcamentoDoContato[], escolhido: string | null): void {
  if (lista.length === 0) return;
  if (escolhido && !orcamentoDoGanho(lista, escolhido)) {
    throw new db.ProspeccaoError(`O orçamento escolhido não está enviado ao cliente. Os enviados:\n${opcoesDoGanho(lista).map(linhaDaOpcao).join('\n')}`);
  }
  if (!escolhido && opcoesDoGanho(lista).length > 1) {
    throw new db.ProspeccaoError(`${FRASE_ESCOLHA_O_ORCAMENTO} Pergunte à pessoa e chame de novo com orcamento_id:\n${opcoesDoGanho(lista).map(linhaDaOpcao).join('\n')}`);
  }
}

/**
 * O orçamento que o Ganho aceita, lido antes de chamar o banco. Sem nenhum orçamento visível
 * (sem `orcamento:ler`, a RLS esconde), quem decide é o banco; com orçamentos e sem Enviado, recusa;
 * com mais de um Enviado, exige a escolha da pessoa.
 */
export async function orcamentoParaOGanho(prospectId: string, escolhido: string | null = null): Promise<OrcamentoDoContato | null> {
  const lista = await db.orcamentosDoContato(prospectId);
  if (lista.length > 0 && opcoesDoGanho(lista).length === 0) throw new db.ProspeccaoError(FRASE_GANHO_SEM_ENVIADO);
  exigirEscolhaValida(lista, escolhido);
  return orcamentoDoGanho(lista, escolhido);
}
