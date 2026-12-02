import { parseISO } from 'date-fns';
import type { Holiday } from '@/types/holiday';
import type { FeriadoNoAno } from '@/types/configuracaoTelas';
import { anoMaisAntigo, anoMaisRecente } from '@/lib/layout/seletorDeAno';
import type { AnosComDado } from '@/types/layout';

/**
 * Os feriados que valem num ano, com a data daquele ano (US-0069).
 *
 * Fixo vale todo ano no mesmo dia e mês. Móvel e pontual valem na data gravada, só no ano dela.
 * Ordenado pela data, para a tela ler como um calendário.
 */
export function feriadosDoAno(holidays: readonly Holiday[], ano: number): FeriadoNoAno[] {
  const doAno: FeriadoNoAno[] = [];
  for (const feriado of holidays) {
    const data = dataNoAno(feriado, ano);
    if (data) doAno.push({ feriado, data });
  }
  return doAno.sort((a, b) => a.data.getTime() - b.data.getTime());
}

function dataNoAno(feriado: Holiday, ano: number): Date | null {
  if (feriado.holiday_type === 'fixed') {
    if (!feriado.fixed_day || !feriado.fixed_month) return null;
    return new Date(ano, feriado.fixed_month - 1, feriado.fixed_day);
  }
  if (!feriado.specific_date) return null;
  const data = parseISO(feriado.specific_date);
  return data.getFullYear() === ano ? data : null;
}

/**
 * O primeiro e o último ano com feriado gravado (US-0081), para o seletor de ano. O fixo vale todo
 * ano e não marca começo nem fim; o móvel e o pontual valem no ano da data.
 */
export function anosComFeriado(holidays: readonly Holiday[]): AnosComDado {
  const datas = holidays.map((f) => (f.holiday_type === 'fixed' ? null : f.specific_date ?? f.reference_year));
  return { primeiro: anoMaisAntigo(datas), ultimo: anoMaisRecente(datas) };
}
