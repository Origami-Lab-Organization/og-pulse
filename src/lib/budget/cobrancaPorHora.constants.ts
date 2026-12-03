/** Cobrança por hora no orçamento (US-0061). */
import type { AoBaterOTeto } from '@/types/cobrancaPorHora';

export const COBRANCA_POR_HORA = 'hourly';

/** O combinado com o cliente ao bater o teto de horas; uma escolha do orçamento todo. */
export const AO_BATER_O_TETO = {
  BLOQUEAR: 'bloquear',
  LANCAR_SEM_FATURAR: 'lancar_sem_faturar',
  LANCAR_COBRANDO: 'lancar_cobrando',
} as const;

export const ROTULO_AO_BATER_O_TETO: Readonly<Record<AoBaterOTeto, string>> = {
  bloquear: 'Bloquear o lançamento',
  lancar_sem_faturar: 'Lançar sem faturar',
  lancar_cobrando: 'Lançar e cobrar, com consentimento do cliente',
};

export const OPCOES_AO_BATER_O_TETO = Object.values(AO_BATER_O_TETO);
