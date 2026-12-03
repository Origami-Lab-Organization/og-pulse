import { estadoDoOrcamento } from '@/lib/budget/estadoDoOrcamento';
import { ESTADO_DO_ORCAMENTO } from '@/lib/budget/estadoDoOrcamento.constants';

/**
 * Proposta e Ganho pelo orçamento (US-0092, 03/12/2026) — regra única da tela e do MCP; o banco
 * confere a mesma coisa (migration 20261203180000).
 *
 * - Proposta é a Oportunidade com orçamento enviado ao cliente. Movida à mão com só o Rascunho, a
 *   pessoa confirma que ele já foi enviado, e o Rascunho vira Enviado (o banco leva a Oportunidade).
 * - Ganho é o aceite do orçamento enviado: o já Aceito, se houver; senão, o Enviado mais recente.
 *
 * As listas vêm do orçamento mais novo para o mais antigo (`updated_at`), como as da tela e do MCP.
 */

interface OrcamentoComEstado {
  status: string;
  enviado_em?: string | null;
}

/** Como a Oportunidade entra em Proposta: move, confirma o envio do Rascunho, ou o banco recusa. */
export const ENTRADA_EM_PROPOSTA = {
  MOVER: 'mover',
  CONFIRMAR_ENVIO: 'confirmar_envio',
  SEM_ORCAMENTO: 'sem_orcamento',
} as const;

export type EntradaEmProposta<T> =
  | { tipo: typeof ENTRADA_EM_PROPOSTA.MOVER }
  | { tipo: typeof ENTRADA_EM_PROPOSTA.CONFIRMAR_ENVIO; rascunho: T }
  | { tipo: typeof ENTRADA_EM_PROPOSTA.SEM_ORCAMENTO };

/** A frase do banco (PU001) para quem tenta Proposta sem orçamento enviado. */
export const FRASE_PROPOSTA_SEM_ENVIADO = 'Para ir para Proposta, envie o orçamento ao cliente.';

/** A frase do banco (PU001) para quem tenta Ganho sem orçamento enviado. */
export const FRASE_GANHO_SEM_ENVIADO = 'Sem orçamento enviado ao cliente, não há Ganho.';

const ehDoEstado = (estado: string) => (o: OrcamentoComEstado) => estadoDoOrcamento(o.status) === estado;

/** Como a Oportunidade entra em Proposta, pelos orçamentos dela. */
export function entradaEmProposta<T extends OrcamentoComEstado>(lista: readonly T[]): EntradaEmProposta<T> {
  if (lista.some(ehDoEstado(ESTADO_DO_ORCAMENTO.ENVIADO))) return { tipo: ENTRADA_EM_PROPOSTA.MOVER };
  const rascunho = lista.find(ehDoEstado(ESTADO_DO_ORCAMENTO.RASCUNHO));
  return rascunho
    ? { tipo: ENTRADA_EM_PROPOSTA.CONFIRMAR_ENVIO, rascunho }
    : { tipo: ENTRADA_EM_PROPOSTA.SEM_ORCAMENTO };
}

const maisRecenteEnvio = (a: OrcamentoComEstado, b: OrcamentoComEstado) =>
  (b.enviado_em ?? '').localeCompare(a.enviado_em ?? '');

/** O orçamento que o Ganho aceita: o já Aceito; senão, o Enviado mais recente; senão, nenhum. */
export function orcamentoDoGanho<T extends OrcamentoComEstado>(lista: readonly T[]): T | null {
  const aceito = lista.find(ehDoEstado(ESTADO_DO_ORCAMENTO.ACEITO));
  if (aceito) return aceito;
  const enviados = lista.filter(ehDoEstado(ESTADO_DO_ORCAMENTO.ENVIADO));
  return [...enviados].sort(maisRecenteEnvio)[0] ?? null;
}
