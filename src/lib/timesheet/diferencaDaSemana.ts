import { SentidoDaDiferenca, type DiferencaDaSemana } from '@/types/timesheetSubmission';

/** Horas em texto curto: "8h", "7,5h". */
export function horasEmTexto(horas: number): string {
  const arredondado = Math.round(horas * 10) / 10;
  return `${String(arredondado).replace('.', ',')}h`;
}

/**
 * Quanto o total da semana fica abaixo ou acima do esperado (US-0071). Sem esperado ou no esperado,
 * não há diferença.
 */
export function diferencaDaSemana(total: number, esperado: number | null | undefined): DiferencaDaSemana | null {
  if (!esperado) return null;
  const diferenca = Math.round((total - esperado) * 100) / 100;
  if (diferenca === 0) return null;
  return {
    sentido: diferenca < 0 ? SentidoDaDiferenca.ABAIXO : SentidoDaDiferenca.ACIMA,
    horas: Math.abs(diferenca),
  };
}
