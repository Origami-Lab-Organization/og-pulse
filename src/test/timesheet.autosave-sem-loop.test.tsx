import { act, render, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_HOURS_BY_DATE, sameDateSet, sameHours } from '@/lib/timesheet/horasPorData';
import type { TimesheetEntry, WeekDay } from '@/hooks/useTimesheetData';

/**
 * Regressão: com a Timesheet aberta, a memória da aba crescia sem parar até o Chrome
 * derrubá-la (SIGILL). Uma dependência recriada a cada render (`dates`, `suggestions = {}`)
 * fazia a reconciliação das células chamar `setHours` com um objeto novo a cada render,
 * num loop de effects. Cada volta deixava um `setState` pendente na fila do grid.
 */

vi.mock('@/hooks/useProjectTimesheets', () => ({ useUpsertTimesheet: () => ({ mutateAsync: vi.fn() }) }));
vi.mock('@/hooks/use-pwa-environment', () => ({ usePwaEnvironment: () => ({ isOnline: true }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({}) }));

import { useCellAutosave } from '@/hooks/useCellAutosave';
import { WeeklyGridRow } from '@/components/timesheets/weekly/WeeklyGridRow';
import { TimesheetWeekRow } from '@/components/timesheets/TimesheetWeekRow';

const LIMITE_DE_RENDERS = 50;
const SEG = '2026-11-30';
const TER = '2026-12-01';
const WEEK_DAYS: WeekDay[] = [
  { date: SEG, dayOfWeek: 1, label: 'Seg' },
  { date: TER, dayOfWeek: 2, label: 'Ter' },
];

/** Interrompe o teste em vez de travar o processo se o loop voltar. */
function contadorComLimite() {
  let total = 0;
  const contar = () => {
    total += 1;
    if (total > LIMITE_DE_RENDERS) throw new Error(`loop de render: mais de ${LIMITE_DE_RENDERS}`);
  };
  return { contar, total: () => total };
}

describe('horasPorData', () => {
  it('compara horas pelo conteúdo, não pela referência', () => {
    expect(sameHours({ [SEG]: 8 }, { [SEG]: 8 })).toBe(true);
    expect(sameHours({ [SEG]: 8 }, { [SEG]: 7 })).toBe(false);
    expect(sameHours({ [SEG]: 8 }, { [TER]: 8 })).toBe(false);
    expect(sameHours({ [SEG]: 0 }, {})).toBe(false);
    expect(sameHours(EMPTY_HOURS_BY_DATE, {})).toBe(true);
  });

  it('compara conjuntos de datas pelo conteúdo', () => {
    expect(sameDateSet(new Set([SEG, TER]), new Set([TER, SEG]))).toBe(true);
    expect(sameDateSet(new Set([SEG]), new Set([TER]))).toBe(false);
    expect(sameDateSet(new Set([SEG]), new Set([SEG, TER]))).toBe(false);
  });

  it('o registro vazio é imutável, para não virar estado compartilhado', () => {
    expect(Object.isFrozen(EMPTY_HOURS_BY_DATE)).toBe(true);
  });
});

describe('useCellAutosave sem loop de effects', () => {
  it('estabiliza mesmo com dates e entryHours recriados a cada render e sem suggestions', () => {
    const renders = contadorComLimite();
    const onRealValuesChange = vi.fn();

    renderHook(() => {
      renders.contar();
      return useCellAutosave({
        id: 'linha-1',
        dates: WEEK_DAYS.map((d) => d.date),
        entryHours: { [SEG]: 8 },
        persist: vi.fn(),
        isOnline: true,
        onRealValuesChange,
      });
    });

    expect(renders.total()).toBeLessThanOrEqual(3);
    expect(onRealValuesChange).toHaveBeenLastCalledWith('linha-1', { [SEG]: 8 });
  });

  it('mantém a referência de hours quando o conteúdo das entradas não muda', () => {
    const renders = contadorComLimite();
    const { result, rerender } = renderHook(
      ({ entryHours }) => {
        renders.contar();
        return useCellAutosave({ id: 'linha-1', dates: [SEG, TER], entryHours, persist: vi.fn(), isOnline: true });
      },
      { initialProps: { entryHours: { [SEG]: 8 } } },
    );
    const antes = result.current.hours;

    rerender({ entryHours: { [SEG]: 8 } });

    expect(result.current.hours).toBe(antes);
  });

  it('ainda reflete entrada salva nova e edição do usuário', () => {
    const renders = contadorComLimite();
    const { result, rerender } = renderHook(
      ({ entryHours }) => {
        renders.contar();
        return useCellAutosave({ id: 'linha-1', dates: [SEG, TER], entryHours, persist: vi.fn(), isOnline: true });
      },
      { initialProps: { entryHours: { [SEG]: 8 } as Record<string, number> } },
    );

    rerender({ entryHours: { [SEG]: 8, [TER]: 4 } });
    expect(result.current.hours).toEqual({ [SEG]: 8, [TER]: 4 });

    act(() => result.current.handleHoursChange(TER, '6'));
    expect(result.current.hours[TER]).toBe(6);
  });
});

describe('linhas da grade sem loop de effects', () => {
  function propsDaLinhaSemanal(onRealValuesChange: (id: string, real: Record<string, number>) => void) {
    return {
      rowId: 'act:atividade-1',
      rowIndex: 0,
      name: 'Atividade interna',
      subtitle: '',
      weekDays: WEEK_DAYS,
      weekdayLabels: ['Segunda', 'Terça'],
      dateLabels: ['30/11', '01/12'],
      gridCols: '1fr repeat(2, 80px) 60px 40px',
      isOnline: true,
      trackSuggestions: false,
      entryHours: EMPTY_HOURS_BY_DATE,
      persist: vi.fn(),
      cellMode: () => 'edit' as const,
      holidayName: () => undefined,
      overByDate: {},
      statusContent: null,
      onExceedMax: vi.fn(),
      onRealValuesChange,
      onSaveStatusChange: vi.fn(),
      registerRef: vi.fn(),
      onArrowNavigate: vi.fn(),
    };
  }

  it('WeeklyGridRow sem suggestions não reporta valores a cada render', () => {
    const chamadas = contadorComLimite();
    const onRealValuesChange = vi.fn(() => chamadas.contar());

    const { rerender } = render(<WeeklyGridRow {...propsDaLinhaSemanal(onRealValuesChange)} />);
    const depoisDoMount = onRealValuesChange.mock.calls.length;
    rerender(<WeeklyGridRow {...propsDaLinhaSemanal(onRealValuesChange)} />);

    expect(depoisDoMount).toBeLessThanOrEqual(2);
    expect(onRealValuesChange.mock.calls.length).toBe(depoisDoMount);
  });

  it('TimesheetWeekRow (telas de gestão) sem suggestions estabiliza', () => {
    const chamadas = contadorComLimite();
    const onLocalDayHoursChange = vi.fn(() => chamadas.contar());
    const entradas: TimesheetEntry[] = [
      { id: 'e1', projectId: 'p1', projectMemberId: 'm1', workDate: SEG, hours: 8, description: null, isLocked: false },
    ];

    render(
      <TimesheetWeekRow
        label="Pessoa"
        projectId="p1"
        memberId="m1"
        weekDays={WEEK_DAYS}
        existingEntries={entradas}
        onLocalDayHoursChange={onLocalDayHoursChange}
      />,
    );

    expect(onLocalDayHoursChange.mock.calls.length).toBeLessThanOrEqual(2);
    expect(onLocalDayHoursChange).toHaveBeenLastCalledWith('m1', { [SEG]: 8, [TER]: 0 });
  });
});
