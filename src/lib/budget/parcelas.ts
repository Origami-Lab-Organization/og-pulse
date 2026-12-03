/** Parcelas do escopo fixo (US-0059). */

export const ESCOPO_FIXO = 'fixed_scope';
export const MAXIMO_DE_PARCELAS = 120;

/** O valor de cada parcela igual, truncado no centavo (ADR-0011). */
export function valorDaParcela(total: number, parcelas: number): number {
  return parcelas >= 1 ? Math.trunc((total / parcelas) * 100) / 100 : 0;
}

/** "6 × R$ 20.000,00", ou nulo sem parcelas válidas. */
export function textoDasParcelas(total: number, parcelas: number, formatar: (v: number) => string): string | null {
  return Number.isInteger(parcelas) && parcelas >= 1 ? `${parcelas} × ${formatar(valorDaParcela(total, parcelas))}` : null;
}
