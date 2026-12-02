/**
 * Data original de cada feriado nacional (US-0066), a mesma regra da função `feriados_nacionais`
 * do banco: fixos pelo dia e mês, móveis pela Páscoa (Meeus/Jones/Butcher). Serve para mostrar
 * "era 27/05" quando a conta mudou a data.
 */

const FIXOS: Record<string, [number, number]> = {
  confraternizacao: [1, 1],
  tiradentes: [21, 4],
  trabalho: [1, 5],
  independencia: [7, 9],
  aparecida: [12, 10],
  finados: [2, 11],
  republica: [15, 11],
  consciencia_negra: [20, 11],
  natal: [25, 12],
};

const DESVIO_DA_PASCOA: Record<string, number> = {
  carnaval_segunda: -48,
  carnaval_terca: -47,
  sexta_santa: -2,
  corpus_christi: 60,
};

function domingoDePascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "yyyy-MM-dd" da data original do nacional naquele ano; nula para chave desconhecida. */
export function dataOriginalDoNacional(chave: string, ano: number): string | null {
  const fixo = FIXOS[chave];
  if (fixo) return iso(new Date(ano, fixo[1] - 1, fixo[0]));
  const desvio = DESVIO_DA_PASCOA[chave];
  if (desvio === undefined) return null;
  const pascoa = domingoDePascoa(ano);
  pascoa.setDate(pascoa.getDate() + desvio);
  return iso(pascoa);
}

/** "dd/MM" da data original, só quando a conta mudou a data do nacional. */
export function dataOriginalSeMovido(chave: string | null | undefined, ano: number | null, atual: string | null): string | null {
  if (!chave || !ano || !atual) return null;
  const original = dataOriginalDoNacional(chave, ano);
  if (!original || original === atual) return null;
  return `${original.slice(8, 10)}/${original.slice(5, 7)}`;
}
