import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ employee: null }) }));

import { pivotarPorFrente } from '@/hooks/useUnloggedHours';
import { fimDoProjetoEncerrado, SEMPRE_ENCERRADO, type LinhaDeHorasNaoLancadas } from '@/lib/unloggedHours';

// US-0097: o projeto encerrado aparece no mês em que acabou e cobra só até a data do fim
// (cancelado ou concluído, Victor Couto, 04/12/2026). Novembro de 2026 tem 21 dias úteis; até
// 20/11 são 15, até 05/11 são 4.

const NOVEMBRO = { startDate: new Date(2026, 10, 1), endDate: new Date(2026, 10, 30) };
const OUTUBRO = { startDate: new Date(2026, 9, 1), endDate: new Date(2026, 9, 31) };
const DEZEMBRO = { startDate: new Date(2026, 11, 1), endDate: new Date(2026, 11, 31) };

function linhaCom(projectId: string, planejado: number, apontado: number): LinhaDeHorasNaoLancadas {
  return {
    employeeId: 'pessoa-1',
    nome: 'Pessoa',
    cargo: null,
    diasUteis: 21,
    capacidade: 168,
    lancado: apontado,
    planejado,
    naoLancadas: 0,
    cobertura: 0,
    frentes: [{ id: projectId, nome: 'Projeto', planejado, apontado, tipo: 'projeto' }],
  };
}

function frenteDo(periodo: typeof NOVEMBRO, fim: string | undefined) {
  const fins = new Map<string, string>(fim ? [['p1', fim]] : []);
  return pivotarPorFrente([linhaCom('p1', 84, 20)], periodo, [], fins).find((f) => f.id === 'p1');
}

describe('US-0097 — o fim do projeto encerrado', () => {
  it('cancelado: o dia do cancelamento em São Paulo', () => {
    expect(fimDoProjetoEncerrado({ completed_date: null, cancelled_at: '2026-11-20T12:00:00Z' })).toBe('2026-11-20');
  });

  it('cancelado: 22h de São Paulo ainda é o mesmo dia (o fuso do navegador não muda o corte)', () => {
    expect(fimDoProjetoEncerrado({ completed_date: null, cancelled_at: '2026-11-21T01:00:00Z' })).toBe('2026-11-20');
  });

  it('concluído: a data de conclusão', () => {
    expect(fimDoProjetoEncerrado({ completed_date: '2026-11-05', cancelled_at: null })).toBe('2026-11-05');
  });

  it('concluído sem data: encerrado desde sempre', () => {
    expect(fimDoProjetoEncerrado({ completed_date: null, cancelled_at: null })).toBe(SEMPRE_ENCERRADO);
  });
});

describe('US-0097 — a visão por projeto cobra até o fim', () => {
  beforeAll(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 4, 10, 0, 0));
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it('cenário 1: cancelado em 20/11 aparece em novembro e cobra só até 20/11', () => {
    const frente = frenteDo(NOVEMBRO, '2026-11-20');
    expect(frente).toBeDefined();
    expect(frente!.esperadoAteHoje).toBeCloseTo((84 * 15) / 21);
    expect(frente!.naoRealizado).toBeCloseTo((84 * 15) / 21 - 20);
  });

  it('cenário 1: depois do mês do cancelamento o projeto não pede mais hora', () => {
    expect(frenteDo(DEZEMBRO, '2026-11-20')).toBeUndefined();
  });

  it('cenário 1: no mês anterior ao cancelamento o projeto aparece inteiro', () => {
    const frente = frenteDo(OUTUBRO, '2026-11-20');
    expect(frente!.esperadoAteHoje).toBeCloseTo(84);
    expect(frente!.naoRealizado).toBeCloseTo(64);
  });

  it('cenário 3: concluído em 05/11 aparece em novembro e cobra só até 05/11', () => {
    const frente = frenteDo(NOVEMBRO, '2026-11-05');
    expect(frente!.esperadoAteHoje).toBeCloseTo((84 * 4) / 21);
    expect(frente!.naoRealizado).toBe(0);
  });

  it('cenário 3: concluído sem data não aparece', () => {
    expect(frenteDo(NOVEMBRO, SEMPRE_ENCERRADO)).toBeUndefined();
  });

  it('cenário 4: cancelamento desfeito (fora da lista de encerrados) cobra como em andamento', () => {
    const frente = frenteDo(NOVEMBRO, undefined);
    expect(frente!.esperadoAteHoje).toBeCloseTo(84);
    expect(frente!.naoRealizado).toBeCloseTo(64);
  });
});
