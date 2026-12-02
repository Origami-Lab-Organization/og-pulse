import { RegimeTributario } from '@/types/regimeTributario';

/** Nome do regime como a tela fala (US-0066). Só Simples Nacional até 2027. */
const ROTULOS: Record<RegimeTributario, string> = {
  [RegimeTributario.SIMPLES]: 'Simples Nacional',
  [RegimeTributario.PRESUMIDO]: 'Lucro Presumido',
  [RegimeTributario.REAL]: 'Lucro Real',
};

export function rotuloDoRegime(regime: RegimeTributario | null): string | null {
  return regime ? ROTULOS[regime] : null;
}

export function ehRegime(valor: unknown): valor is RegimeTributario {
  return Object.values(RegimeTributario).includes(valor as RegimeTributario);
}
