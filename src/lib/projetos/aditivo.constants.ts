import type { PrazoDoAditivo, SentidoDoAditivo, StatusDoAditivo } from '@/types/aditivo';

/** Aditivo do orçamento (US-0064). */
export const ROTULO_DO_STATUS_DO_ADITIVO: Readonly<Record<StatusDoAditivo, string>> = {
  aguardando_admin: 'Aguardando o admin',
  aplicado: 'Aplicado',
  recusado: 'Recusado',
};

export const ROTULO_DO_PRAZO: Readonly<Record<PrazoDoAditivo, string>> = {
  dentro: 'Dentro do prazo',
  mais_prazo: 'Com mais prazo',
};

export const ROTULO_DO_SENTIDO: Readonly<Record<SentidoDoAditivo, string>> = {
  aumenta: 'Aumenta',
  reduz: 'Reduz',
};

export const MAXIMO_DE_PARCELAS_NOVAS = 60;
