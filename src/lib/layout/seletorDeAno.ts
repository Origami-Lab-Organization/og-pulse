import type { IntervaloDeAnos, ParametrosDoIntervalo } from '@/types/layout';

/**
 * A regra do seletor de ano único (US-0081, Victor, 02/12/2026), igual em todas as telas: a lista
 * vai do primeiro ano com dado (ou do atual, sem dado) até o atual + 3, do mais recente para trás.
 * Se a tela já tem dado depois disso (alocação planejada mais longe), vai até o último ano com dado.
 */

/** Quantos anos depois do atual a lista sempre mostra. */
export const ANOS_A_FRENTE = 3;

export function intervaloDeAnos(p: ParametrosDoIntervalo): IntervaloDeAnos {
  const min = Math.min(p.primeiroComDado ?? p.atual, p.atual);
  const max = Math.max(p.atual + ANOS_A_FRENTE, p.ultimoComDado ?? p.atual);
  return { min, max };
}

/** Os anos do intervalo, do mais recente para trás. */
export function anosDoIntervalo({ min, max }: IntervaloDeAnos): number[] {
  if (max < min) return [];
  return Array.from({ length: max - min + 1 }, (_, i) => max - i);
}

function anosValidos(datas: readonly (string | number | null | undefined)[]): number[] {
  return datas.map((d) => (d == null ? NaN : Number(String(d).slice(0, 4)))).filter((a) => Number.isInteger(a) && a > 0);
}

/** O ano mais antigo entre datas "yyyy-MM-dd" (ou anos); `null` sem nenhuma válida. */
export function anoMaisAntigo(datas: readonly (string | number | null | undefined)[]): number | null {
  const anos = anosValidos(datas);
  return anos.length ? Math.min(...anos) : null;
}

/** O ano mais recente entre datas "yyyy-MM-dd" (ou anos); `null` sem nenhuma válida. */
export function anoMaisRecente(datas: readonly (string | number | null | undefined)[]): number | null {
  const anos = anosValidos(datas);
  return anos.length ? Math.max(...anos) : null;
}
