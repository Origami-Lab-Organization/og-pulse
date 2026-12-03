import { estadoDoOrcamento } from '@/lib/budget/estadoDoOrcamento';
import { ESTADO_DO_ORCAMENTO } from '@/lib/budget/estadoDoOrcamento.constants';
import type { AvisoDaProposta, EntradaEmProposta, OrcamentoDaProposta as OrcamentoComEstado } from '@/types/proposta';

/**
 * Proposta e Ganho pelo orçamento (US-0092, 03/12/2026) — regra única da tela e do MCP; o banco
 * confere a mesma coisa (migration 20261203180000).
 *
 * - Proposta é a Oportunidade com orçamento enviado ao cliente. Movida à mão com só o Rascunho, a
 *   pessoa confirma que ele já foi enviado, e o Rascunho vira Enviado (o banco leva a Oportunidade).
 * - De Proposta só se sai para Ganho ou Perda: o orçamento recusado ou vencido não devolve a
 *   Oportunidade; ela fica em Proposta, com o aviso, até a nova versão ser enviada ou a Perda.
 * - Ganho é o aceite do orçamento enviado: o já Aceito, se houver; senão, o Enviado que a pessoa
 *   escolhe (com um só, é ele). Os outros Enviados viram Recusado, "outra versão aceita" (no banco).
 * - De Ganho só se sai por Desfazer ganho (volta a Proposta) ou Perda.
 * - "Aceito" num orçamento vale com a Oportunidade em Proposta (ou Ganho); fora, qualificar e enviar.
 *
 * As listas vêm do orçamento mais novo para o mais antigo (`updated_at`), como as da tela e do MCP.
 */

/** Como a Oportunidade entra em Proposta: move, confirma o envio do Rascunho, ou o banco recusa. */
export const ENTRADA_EM_PROPOSTA = {
  MOVER: 'mover',
  CONFIRMAR_ENVIO: 'confirmar_envio',
  SEM_ORCAMENTO: 'sem_orcamento',
} as const satisfies Record<string, EntradaEmProposta<unknown>['tipo']>;

/** A frase do banco (PU001) para quem tenta Proposta sem orçamento enviado. */
export const FRASE_PROPOSTA_SEM_ENVIADO = 'Para ir para Proposta, envie o orçamento ao cliente.';

/** A frase do banco (PU001) para quem tenta Ganho sem orçamento enviado. */
export const FRASE_GANHO_SEM_ENVIADO = 'Sem orçamento enviado ao cliente, não há Ganho.';

/** A frase do banco (PU001) para quem tenta tirar a Oportunidade de Proposta para trás. */
export const FRASE_PROPOSTA_SO_SAI_PARA_DESFECHO = 'Da Proposta, a Oportunidade só sai para Ganho ou Perda.';

/** A frase do banco (PU001) para quem tenta tirar a Oportunidade do Ganho sem Desfazer nem Perda. */
export const FRASE_GANHO_SO_SAI_POR_DESFAZER = 'Do Ganho, a Oportunidade só sai por Desfazer ganho ou Perda.';

/** A frase do banco (PU001) para o "Aceito" num orçamento de Oportunidade fora de Proposta. */
export const FRASE_ACEITO_PEDE_PROPOSTA = 'Qualifique a Oportunidade e envie o orçamento antes de registrar o aceite.';

/** O motivo próprio do Enviado que outro orçamento aceito no Ganho recusou (não é motivo de Perda). */
export const MOTIVO_OUTRA_VERSAO_ACEITA = 'outra_versao_aceita';

/** A frase do banco (PU001) para o Ganho com mais de um Enviado, sem dizer qual foi aceito. */
export const FRASE_ESCOLHA_O_ORCAMENTO = 'Com mais de um orçamento enviado, escolha qual o cliente aceitou.';

const ETAPA_PROPOSTA = 'proposta';
const ETAPA_GANHO = 'ganho';
const ETAPA_PERDA = 'descartado';
const SAIDAS_DA_PROPOSTA: ReadonlySet<string> = new Set([ETAPA_PROPOSTA, ETAPA_GANHO, ETAPA_PERDA]);
const SAIDAS_DO_GANHO_NO_QUADRO: ReadonlySet<string> = new Set([ETAPA_GANHO, ETAPA_PERDA]);
/** Etapas em que o "Aceito" vale: Proposta (abre o Ganho) e o próprio Ganho (só a resposta). */
const ETAPAS_DO_ACEITO: ReadonlySet<string> = new Set([ETAPA_PROPOSTA, ETAPA_GANHO]);

const ehDoEstado = (estado: string) => (o: OrcamentoComEstado) => estadoDoOrcamento(o.status) === estado;
const enviadosDa = <T extends OrcamentoComEstado>(lista: readonly T[]) => lista.filter(ehDoEstado(ESTADO_DO_ORCAMENTO.ENVIADO));

/** Como a Oportunidade entra em Proposta, pelos orçamentos dela. */
export function entradaEmProposta<T extends OrcamentoComEstado>(lista: readonly T[]): EntradaEmProposta<T> {
  if (lista.some(ehDoEstado(ESTADO_DO_ORCAMENTO.ENVIADO))) return { tipo: ENTRADA_EM_PROPOSTA.MOVER };
  const rascunho = lista.find(ehDoEstado(ESTADO_DO_ORCAMENTO.RASCUNHO));
  return rascunho
    ? { tipo: ENTRADA_EM_PROPOSTA.CONFIRMAR_ENVIO, rascunho }
    : { tipo: ENTRADA_EM_PROPOSTA.SEM_ORCAMENTO };
}

/** Sair de Proposta só para Ganho ou Perda: a frase para a pessoa, ou `null` quando pode. */
export function travaDaProposta(origem: string, destino: string): string | null {
  if (origem !== ETAPA_PROPOSTA || SAIDAS_DA_PROPOSTA.has(destino)) return null;
  return FRASE_PROPOSTA_SO_SAI_PARA_DESFECHO;
}

/**
 * Sair de Ganho só por Desfazer ganho (a ação da ficha, que volta a Proposta) ou Perda (decidido em
 * 03/12/2026). O banco aceita o Desfazer como Ganho → Proposta; o arrasto do quadro não desfaz.
 */
export function travaDoGanho(origem: string, destino: string): string | null {
  if (origem !== ETAPA_GANHO || SAIDAS_DO_GANHO_NO_QUADRO.has(destino)) return null;
  return FRASE_GANHO_SO_SAI_POR_DESFAZER;
}

/** Entre quais orçamentos o Ganho escolhe: o já Aceito (só ele), ou os Enviados. */
export function opcoesDoGanho<T extends OrcamentoComEstado>(lista: readonly T[]): T[] {
  const aceito = lista.find(ehDoEstado(ESTADO_DO_ORCAMENTO.ACEITO));
  return aceito ? [aceito] : enviadosDa(lista);
}

/**
 * O orçamento que o Ganho aceita: o já Aceito; senão, o Enviado escolhido; sem escolha, o único
 * Enviado. Com mais de um Enviado e sem escolha (ou sem Enviado), nenhum.
 */
export function orcamentoDoGanho<T extends OrcamentoComEstado>(lista: readonly T[], escolhido?: string | null): T | null {
  const opcoes = opcoesDoGanho(lista);
  if (escolhido) return opcoes.find((o) => o.id === escolhido) ?? null;
  return opcoes.length === 1 ? opcoes[0] : null;
}

/**
 * "Aceito" na página do orçamento abre o Ganho da Oportunidade com ele (decidido em 03/12/2026): só
 * com a Oportunidade em Proposta. Sem Oportunidade (os orçamentos de antes) ou já em Ganho, registra
 * só a resposta, como antes.
 */
export const aceitoAbreOGanho = (etapaDaOportunidade: string | null | undefined): boolean =>
  etapaDaOportunidade === ETAPA_PROPOSTA;

/**
 * Por que o "Aceito" está travado: a Oportunidade ainda não está em Proposta (Respondeu, Reunião
 * feita, qualificada sem envio) — qualificar e enviar antes (decidido em 03/12/2026). `null` sem
 * Oportunidade, em Proposta ou em Ganho.
 */
export function travaDoAceito(etapaDaOportunidade: string | null | undefined): string | null {
  if (!etapaDaOportunidade || ETAPAS_DO_ACEITO.has(etapaDaOportunidade)) return null;
  return FRASE_ACEITO_PEDE_PROPOSTA;
}

/** Os motivos de recusa que não são de Perda, com o rótulo deles. */
const ROTULO_DO_MOTIVO_PROPRIO: Readonly<Record<string, string>> = {
  [MOTIVO_OUTRA_VERSAO_ACEITA]: 'Outra versão aceita',
};

/** O rótulo do motivo da recusa: o próprio ("Outra versão aceita"), senão o do motivo de Perda. */
export const rotuloDoMotivoDaRecusa = (motivo: string, rotuloDaPerda: (m: string) => string): string =>
  ROTULO_DO_MOTIVO_PROPRIO[motivo] ?? rotuloDaPerda(motivo);

/** Com mais de um Enviado (e nenhum Aceito), a pessoa diz qual o cliente aceitou. */
export const ganhoPedeEscolha = (lista: readonly OrcamentoComEstado[]): boolean => opcoesDoGanho(lista).length > 1;

/** O aviso da Oportunidade em Proposta sem orçamento Enviado nem Aceito (decisão 4, 03/12/2026). */
export const AVISO_DA_PROPOSTA = {
  VENCIDO: 'vencido',
  RECUSADO: 'recusado',
  EM_RASCUNHO: 'rascunho',
} as const satisfies Record<string, AvisoDaProposta>;

export const ROTULO_DO_AVISO: Readonly<Record<AvisoDaProposta, string>> = {
  [AVISO_DA_PROPOSTA.VENCIDO]: 'Orçamento vencido',
  [AVISO_DA_PROPOSTA.RECUSADO]: 'Orçamento recusado',
  [AVISO_DA_PROPOSTA.EM_RASCUNHO]: 'Orçamento em rascunho',
};

/** Como o orçamento terminou: o estado dele, ou, na versão nova em Rascunho, o da anterior. */
const AVISO_DO_ESTADO: Readonly<Record<string, AvisoDaProposta>> = {
  [ESTADO_DO_ORCAMENTO.VENCIDO]: AVISO_DA_PROPOSTA.VENCIDO,
  [ESTADO_DO_ORCAMENTO.RECUSADO]: AVISO_DA_PROPOSTA.RECUSADO,
  [ESTADO_DO_ORCAMENTO.ENVIADO]: AVISO_DA_PROPOSTA.EM_RASCUNHO,
};

function avisoDoOrcamento(o: OrcamentoComEstado): AvisoDaProposta | null {
  const estado = estadoDoOrcamento(o.status);
  if (estado === ESTADO_DO_ORCAMENTO.RASCUNHO) return AVISO_DO_ESTADO[o.estado_da_versao_anterior ?? ''] ?? null;
  return estado === ESTADO_DO_ORCAMENTO.ENVIADO ? null : AVISO_DO_ESTADO[estado] ?? null;
}

/**
 * Em Proposta, sem orçamento Enviado nem Aceito: o aviso do último que terminou (vencido ou
 * recusado). Continua com a versão nova em Rascunho e sai quando ela é enviada. Fora de Proposta,
 * ou com um Enviado (ou Aceito), nenhum.
 */
export function avisoDaProposta(etapa: string, lista: readonly OrcamentoComEstado[]): AvisoDaProposta | null {
  if (etapa !== ETAPA_PROPOSTA || opcoesDoGanho(lista).length > 0) return null;
  for (const orcamento of lista) {
    const aviso = avisoDoOrcamento(orcamento);
    if (aviso) return aviso;
  }
  return null;
}

/** O orçamento do aviso: o último que terminou (ou a versão nova dele em Rascunho). */
export function orcamentoDoAviso<T extends OrcamentoComEstado>(etapa: string, lista: readonly T[]): T | null {
  if (!avisoDaProposta(etapa, lista)) return null;
  return lista.find((o) => avisoDoOrcamento(o) !== null) ?? null;
}
