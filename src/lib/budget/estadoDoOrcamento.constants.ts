/** Estados do orçamento (US-0058): Rascunho → Enviado → Aceito ou Recusado; Enviado sem resposta vira Vencido. */

export const ESTADO_DO_ORCAMENTO = {
  RASCUNHO: 'draft',
  ENVIADO: 'sent',
  ACEITO: 'approved',
  RECUSADO: 'rejected',
  VENCIDO: 'expired',
} as const;
export type EstadoDoOrcamento = (typeof ESTADO_DO_ORCAMENTO)[keyof typeof ESTADO_DO_ORCAMENTO];

/** Estados de antes da US-0058, lidos como os novos até o de-para do merge (migration 20261202230000). */
export const ESTADO_LEGADO: Readonly<Record<string, EstadoDoOrcamento>> = {
  active: ESTADO_DO_ORCAMENTO.ACEITO,
  proposal: ESTADO_DO_ORCAMENTO.ENVIADO,
  negotiation: ESTADO_DO_ORCAMENTO.ENVIADO,
};

export const ROTULO_DO_ESTADO: Readonly<Record<EstadoDoOrcamento, string>> = {
  [ESTADO_DO_ORCAMENTO.RASCUNHO]: 'Rascunho',
  [ESTADO_DO_ORCAMENTO.ENVIADO]: 'Enviado',
  [ESTADO_DO_ORCAMENTO.ACEITO]: 'Aceito',
  [ESTADO_DO_ORCAMENTO.RECUSADO]: 'Recusado',
  [ESTADO_DO_ORCAMENTO.VENCIDO]: 'Vencido',
};

/** Cores do tema (tokens), sem hex avulso. */
export const ESTILO_DO_ESTADO: Readonly<Record<EstadoDoOrcamento, string>> = {
  [ESTADO_DO_ORCAMENTO.RASCUNHO]: 'bg-muted text-muted-foreground',
  [ESTADO_DO_ORCAMENTO.ENVIADO]: 'bg-info-subtle text-info-emphasis',
  [ESTADO_DO_ORCAMENTO.ACEITO]: 'bg-success-subtle text-success-emphasis',
  [ESTADO_DO_ORCAMENTO.RECUSADO]: 'bg-destructive/10 text-destructive',
  [ESTADO_DO_ORCAMENTO.VENCIDO]: 'bg-warning-subtle text-warning-emphasis',
};

export const ACAO_DO_ORCAMENTO = {
  EDITAR: 'editar',
  ENVIAR: 'enviar',
  RESPONDER: 'responder',
  PRORROGAR: 'prorrogar',
  NOVA_VERSAO: 'nova_versao',
} as const;
export type AcaoDoOrcamento = (typeof ACAO_DO_ORCAMENTO)[keyof typeof ACAO_DO_ORCAMENTO];

/** Só as ações que valem em cada estado (decisão de 30/11/2026). */
export const ACOES_DO_ESTADO: Readonly<Record<EstadoDoOrcamento, readonly AcaoDoOrcamento[]>> = {
  [ESTADO_DO_ORCAMENTO.RASCUNHO]: [ACAO_DO_ORCAMENTO.EDITAR, ACAO_DO_ORCAMENTO.ENVIAR],
  [ESTADO_DO_ORCAMENTO.ENVIADO]: [ACAO_DO_ORCAMENTO.RESPONDER, ACAO_DO_ORCAMENTO.PRORROGAR, ACAO_DO_ORCAMENTO.NOVA_VERSAO],
  [ESTADO_DO_ORCAMENTO.RECUSADO]: [ACAO_DO_ORCAMENTO.NOVA_VERSAO],
  [ESTADO_DO_ORCAMENTO.VENCIDO]: [ACAO_DO_ORCAMENTO.PRORROGAR, ACAO_DO_ORCAMENTO.NOVA_VERSAO],
  [ESTADO_DO_ORCAMENTO.ACEITO]: [],
};

/** Quem pode cada ação: registrar a resposta tem capacidade própria; o resto é de quem edita. */
export const CAPACIDADE_DA_ACAO: Readonly<Record<AcaoDoOrcamento, string>> = {
  [ACAO_DO_ORCAMENTO.EDITAR]: 'orcamento:editar',
  [ACAO_DO_ORCAMENTO.ENVIAR]: 'orcamento:editar',
  [ACAO_DO_ORCAMENTO.RESPONDER]: 'orcamento:registrar-resposta',
  [ACAO_DO_ORCAMENTO.PRORROGAR]: 'orcamento:editar',
  [ACAO_DO_ORCAMENTO.NOVA_VERSAO]: 'orcamento:editar',
};

/**
 * Etapas da Oportunidade em que o orçamento pode nascer: Oportunidade qualificada, Proposta (que é a
 * qualificada com orçamento enviado, US-0092) e Ganho. Mesma regra de `budgets_nasce_na_oportunidade`.
 */
export const ETAPAS_COM_ORCAMENTO: ReadonlySet<string> = new Set(['qualificado', 'proposta', 'ganho']);

/** Sem a configuração do admin, o Enviado vale 15 dias (decisão de 30/11/2026). */
export const VALIDADE_PADRAO_DIAS = 15;
