/**
 * Registro vazio de horas por data, com referência estável. Use no lugar de `{}`
 * como default ou fallback de `entryHours`/`suggestions`: um `{}` novo a cada
 * render muda as dependências da reconciliação das células e a deixa rodando sem parar.
 */
export const EMPTY_HOURS_BY_DATE: Readonly<Record<string, number>> = Object.freeze({});

export function sameHours(a: Record<string, number>, b: Record<string, number>): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((k) => k in b && a[k] === b[k]);
}

export function sameDateSet(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const date of a) if (!b.has(date)) return false;
  return true;
}
