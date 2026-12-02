import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WeekDay } from '@/hooks/useTimesheetData';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { useCellAutosave, type UseCellAutosaveOptions } from '@/hooks/useCellAutosave';
import { WeeklyGridRow } from '@/components/timesheets/weekly/WeeklyGridRow';

/**
 * US-0083, Cenário 3: depois da correção do laço de renderização (#162), lançar, apagar e aceitar
 * sugestão de horas continuam gravando como antes, com autosave, sugestões e totais do dia. O teste
 * do #162 prova que a linha não se redesenha sozinha; este prova que ela continua gravando, numa
 * linha de projeto com sugestão (`trackSuggestions` ligado), o caminho que o #162 mexeu.
 */

const SEG = '2026-11-30';
const TER = '2026-12-01';
const QUA = '2026-12-02';
const DATAS = [SEG, TER, QUA];
const SUGESTOES = { TER: 6 } as const;
const SUGESTAO_TER: Record<string, number> = { [TER]: SUGESTOES.TER };
const SALVO_SEG: Record<string, number> = { [SEG]: 8 };
const SEM_LANCAMENTO: Record<string, number> = {};

function abrirLinha(entryHours: Record<string, number>) {
  const persist = vi.fn<(date: string, hours: number) => Promise<unknown>>(async () => undefined);
  const onRealValuesChange = vi.fn();
  const opcoes: UseCellAutosaveOptions = {
    id: 'membro-1',
    dates: DATAS,
    entryHours,
    suggestions: SUGESTAO_TER,
    trackSuggestions: true,
    persist,
    isOnline: true,
    onRealValuesChange,
  };
  const hook = renderHook(() => useCellAutosave(opcoes));
  return { ...hook, persist, onRealValuesChange };
}

const ultimaChamada = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls[fn.mock.calls.length - 1];

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('US-0083 Cenário 3: a linha de projeto continua gravando depois da correção', () => {
  it('abre mostrando a sugestão na célula vazia, sem contá-la como lançamento', () => {
    const { result, onRealValuesChange } = abrirLinha(SALVO_SEG);
    expect(result.current.isSuggested(TER)).toBe(true);
    expect(result.current.isReal(TER)).toBe(false);
    expect(result.current.isReal(SEG)).toBe(true);
    expect(ultimaChamada(onRealValuesChange)).toEqual(['membro-1', { [SEG]: 8 }]);
  });

  it('lançar horas e sair da célula grava na hora', async () => {
    const { result, persist } = abrirLinha(SEM_LANCAMENTO);
    act(() => result.current.handleHoursChange(QUA, '4'));
    expect(result.current.saveStatus).toBe('unsaved');
    await act(async () => result.current.handleBlur(QUA));
    expect(persist).toHaveBeenCalledWith(QUA, 4);
    expect(result.current.saveStatus).toBe('saved');
  });

  it('lançar sem sair da célula grava sozinho depois de 2 segundos', async () => {
    const { result, persist } = abrirLinha(SEM_LANCAMENTO);
    act(() => result.current.handleHoursChange(QUA, '3.5'));
    expect(persist).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(2000));
    expect(persist).toHaveBeenCalledWith(QUA, 3.5);
  });

  it('apagar um lançamento salvo grava zero', async () => {
    const { result, persist } = abrirLinha(SALVO_SEG);
    act(() => result.current.handleHoursChange(SEG, ''));
    await act(async () => result.current.handleBlur(SEG));
    expect(persist).toHaveBeenCalledWith(SEG, 0);
    expect(result.current.hours[SEG]).toBe(0);
  });

  it('apagar um lançamento numa célula com sugestão grava zero e a sugestão não volta, nem depois da releitura', async () => {
    const persist = vi.fn(async () => undefined);
    const { result, rerender } = renderHook(
      ({ entry }: { entry: Record<string, number> }) =>
        useCellAutosave({ id: 'membro-1', dates: DATAS, entryHours: entry, suggestions: SUGESTAO_TER, trackSuggestions: true, persist, isOnline: true }),
      { initialProps: { entry: { ...SALVO_SEG, [TER]: SUGESTOES.TER } } },
    );
    act(() => result.current.handleHoursChange(TER, ''));
    await act(async () => result.current.handleBlur(TER));
    expect(persist).toHaveBeenCalledWith(TER, 0);
    expect(result.current.isReal(TER)).toBe(true);
    expect(result.current.isSuggested(TER)).toBe(false);
    // A releitura com o zero gravado: continua lançamento, sem o tracejado da sugestão.
    rerender({ entry: { ...SALVO_SEG, [TER]: 0 } });
    expect(result.current.hours[TER]).toBe(0);
    expect(result.current.isReal(TER)).toBe(true);
    expect(result.current.isSuggested(TER)).toBe(false);
  });

  it('preencher a célula sugerida com o valor da sugestão grava e a célula vira lançamento', async () => {
    const { result, persist, onRealValuesChange } = abrirLinha(SALVO_SEG);
    // É o que o Enter faz na grade (provado com a WeeklyGridRow no fim deste arquivo).
    act(() => result.current.handleHoursChange(TER, String(SUGESTOES.TER)));
    expect(result.current.isSuggested(TER)).toBe(false);
    expect(result.current.isReal(TER)).toBe(true);
    await act(async () => result.current.handleBlur(TER));
    expect(persist).toHaveBeenCalledWith(TER, SUGESTOES.TER);
    expect(ultimaChamada(onRealValuesChange)).toEqual(['membro-1', { [SEG]: 8, [TER]: 6 }]);
  });

  it('os totais do dia acompanham o lançamento, sem contar a sugestão', () => {
    const { result, onRealValuesChange } = abrirLinha(SALVO_SEG);
    act(() => result.current.handleHoursChange(QUA, '2'));
    // O total do dia da grade sai de onRealValuesChange (WeeklyTimesheetGrid): a sugestão da terça não entra.
    expect(ultimaChamada(onRealValuesChange)).toEqual(['membro-1', { [SEG]: 8, [QUA]: 2 }]);
  });

  it('aceitar a sugestão e o servidor devolver o valor: a célula fica no lançamento, não volta à sugestão', async () => {
    const persist = vi.fn(async () => undefined);
    const { result, rerender } = renderHook(
      ({ entry }: { entry: Record<string, number> }) =>
        useCellAutosave({ id: 'membro-1', dates: DATAS, entryHours: entry, suggestions: SUGESTAO_TER, trackSuggestions: true, persist, isOnline: true }),
      { initialProps: { entry: SALVO_SEG } },
    );
    act(() => result.current.handleHoursChange(TER, String(SUGESTOES.TER)));
    await act(async () => result.current.handleBlur(TER));
    // A releitura chega antes de refletir o que foi gravado: a célula mantém o que a pessoa lançou.
    rerender({ entry: { ...SALVO_SEG } });
    expect(result.current.hours[TER]).toBe(SUGESTOES.TER);
    expect(result.current.isReal(TER)).toBe(true);
    expect(result.current.isSuggested(TER)).toBe(false);
    // A releitura com o valor gravado: vira lançamento do servidor e continua sem sugestão.
    rerender({ entry: { ...SALVO_SEG, [TER]: SUGESTOES.TER } });
    expect(result.current.hours[TER]).toBe(SUGESTOES.TER);
    expect(result.current.isReal(TER)).toBe(true);
    expect(result.current.isSuggested(TER)).toBe(false);
  });

  it('com datas e sugestões recriadas a cada render (como a tela fazia), a linha não entra em laço', async () => {
    // Antes do #162 a linha recriava `dates` e `suggestions` a cada render; com o efeito gravando
    // estado novo sempre, isso virava laço. O limite interrompe o teste em vez de travar.
    let renders = 0;
    const persist = vi.fn(async () => undefined);
    const { result } = renderHook(() => {
      renders += 1;
      if (renders > 200) throw new Error('laço de render');
      return useCellAutosave({
        id: 'membro-1',
        dates: [...DATAS],
        entryHours: SALVO_SEG,
        suggestions: { ...SUGESTAO_TER },
        trackSuggestions: true,
        persist,
        isOnline: true,
      });
    });
    act(() => result.current.handleHoursChange(QUA, '4'));
    await act(async () => result.current.handleBlur(QUA));
    const depois = renders;
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(renders).toBe(depois);
    expect(persist).toHaveBeenCalledWith(QUA, 4);
  });
});

describe('US-0083 Cenário 3: Enter na célula sugerida da linha de projeto', () => {
  const WEEK_DAYS: WeekDay[] = [
    { date: SEG, dayOfWeek: 1, label: 'Seg' },
    { date: TER, dayOfWeek: 2, label: 'Ter' },
    { date: QUA, dayOfWeek: 3, label: 'Qua' },
  ];

  function abrirLinhaNaGrade(entryHours: Record<string, number>) {
    const persist = vi.fn<(date: string, hours: number) => Promise<unknown>>(async () => undefined);
    render(
      <WeeklyGridRow
        rowId="membro-1"
        rowIndex={0}
        name="Projeto Alfa"
        subtitle=""
        weekDays={WEEK_DAYS}
        weekdayLabels={['Segunda', 'Terça', 'Quarta']}
        dateLabels={['30/11', '01/12', '02/12']}
        gridCols="1fr repeat(3, 80px) 60px 40px"
        isOnline
        trackSuggestions
        suggestions={SUGESTAO_TER}
        entryHours={entryHours}
        persist={persist}
        cellMode={() => 'edit'}
        holidayName={() => undefined}
        overByDate={{}}
        statusContent={null}
        onExceedMax={vi.fn()}
        onRealValuesChange={vi.fn()}
        onSaveStatusChange={vi.fn()}
        registerRef={vi.fn()}
        onArrowNavigate={vi.fn()}
      />,
    );
    return { persist, celulaDeTerca: () => screen.getByLabelText('Projeto Alfa – Terça 01/12') };
  }

  it('Enter aceita a sugestão: a célula recebe o valor sugerido e grava ao sair', async () => {
    const { persist, celulaDeTerca } = abrirLinhaNaGrade(SALVO_SEG);
    expect(celulaDeTerca()).toHaveAttribute('placeholder', String(SUGESTOES.TER));
    fireEvent.keyDown(celulaDeTerca(), { key: 'Enter' });
    expect(celulaDeTerca()).toHaveValue(String(SUGESTOES.TER));
    await act(async () => fireEvent.blur(celulaDeTerca()));
    expect(persist).toHaveBeenCalledWith(TER, SUGESTOES.TER);
  });

  it('Enter numa célula já lançada não troca o lançamento pela sugestão', async () => {
    const { persist, celulaDeTerca } = abrirLinhaNaGrade({ ...SALVO_SEG, [TER]: 2 });
    fireEvent.keyDown(celulaDeTerca(), { key: 'Enter' });
    expect(celulaDeTerca()).toHaveValue('2');
    await act(async () => fireEvent.blur(celulaDeTerca()));
    expect(persist).not.toHaveBeenCalled();
  });
});
