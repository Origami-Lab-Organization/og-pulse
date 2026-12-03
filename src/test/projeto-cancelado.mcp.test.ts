import { describe, expect, it } from 'vitest';
import { fracaoDoMesAteOCancelamento } from '../../apps/mcp-drive/src/cancelado';

/** US-0088 no chat: o time do projeto cancelado mostra o planejado só até o cancelamento. */
describe('MCP: planejado do projeto cancelado', () => {
  const cancelado = { status: 'cancelled', cancelled_at: '2026-12-17T12:00:00+00:00' };

  it('80 h/mês cancelado em 17/12: dezembro na proporção, janeiro nada, novembro inteiro', () => {
    expect(80 * fracaoDoMesAteOCancelamento(cancelado, 2026, 12)).toBeCloseTo((80 * 17) / 31);
    expect(fracaoDoMesAteOCancelamento(cancelado, 2027, 1)).toBe(0);
    expect(fracaoDoMesAteOCancelamento(cancelado, 2026, 11)).toBe(1);
  });

  it('o dia é o de São Paulo, como no banco', () => {
    expect(fracaoDoMesAteOCancelamento({ status: 'cancelled', cancelled_at: '2026-12-18T01:00:00+00:00' }, 2026, 12)).toBeCloseTo(17 / 31);
  });

  it('projeto não cancelado conta inteiro; cancelado sem data, nada', () => {
    expect(fracaoDoMesAteOCancelamento({ status: 'active', cancelled_at: null }, 2030, 1)).toBe(1);
    expect(fracaoDoMesAteOCancelamento(null, 2030, 1)).toBe(1);
    expect(fracaoDoMesAteOCancelamento({ status: 'cancelled', cancelled_at: null }, 2020, 1)).toBe(0);
  });
});
