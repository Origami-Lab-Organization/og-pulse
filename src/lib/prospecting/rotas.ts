/**
 * Endereço do quadro de Oportunidades (US-0100). Até 05/12/2026 era `/comercial/prospeccao`, que
 * continua valendo por redirecionamento: notificações já enviadas e favoritos guardam o antigo.
 */
export const ROTA_DAS_OPORTUNIDADES = '/comercial/oportunidades';
export const ROTA_ANTIGA_DAS_OPORTUNIDADES = '/comercial/prospeccao';

/** Abre o quadro com a ficha da Oportunidade (`?contato=` continua aceito para link antigo). */
export function linkDaOportunidade(id: string): string {
  return `${ROTA_DAS_OPORTUNIDADES}?oportunidade=${encodeURIComponent(id)}`;
}
