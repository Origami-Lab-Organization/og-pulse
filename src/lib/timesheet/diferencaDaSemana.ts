import { addDays, format, parseISO } from 'date-fns';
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

/** Período de férias aprovadas, com início e fim inclusive ('yyyy-MM-dd'). */
export interface PeriodoDeFerias {
  start_date: string;
  end_date: string;
}

/** Dias da semana (segunda a domingo) cobertos por férias aprovadas, em 'yyyy-MM-dd'. */
export function diasDeFeriasNaSemana(periodos: readonly PeriodoDeFerias[], semana: string): Set<string> {
  const dias = new Set<string>();
  const segunda = parseISO(semana);
  for (let i = 0; i < 7; i++) {
    const dia = format(addDays(segunda, i), 'yyyy-MM-dd');
    if (periodos.some((p) => p.start_date <= dia && dia <= p.end_date)) dias.add(dia);
  }
  return dias;
}

/**
 * Total da semana que se compara com o esperado: as horas lançadas em dias de férias aprovadas ficam
 * de fora, porque o esperado também não conta esses dias (mesma regra de horas_enviadas_na_semana).
 */
export function totalParaComparar(linhas: ReadonlyArray<Record<string, number>>, diasDeFerias: ReadonlySet<string>): number {
  let total = 0;
  for (const linha of linhas) {
    for (const [dia, horas] of Object.entries(linha)) {
      if (!diasDeFerias.has(dia)) total += horas || 0;
    }
  }
  return total;
}
