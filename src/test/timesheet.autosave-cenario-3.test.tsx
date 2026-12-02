import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCellAutosave, type UseCellAutosaveOptions } from '@/hooks/useCellAutosave';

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
  const onLocalDayHoursChange = vi.fn();
  let renders = 0;
  const opcoes: UseCellAutosaveOptions = {
    id: 'membro-1',
    dates: DATAS,
    entryHours,
    suggestions: SUGESTAO_TER,
    trackSuggestions: true,
    persist,
    isOnline: true,
    onRealValuesChange,
    onLocalDayHoursChange,
  };
  const hook = renderHook(() => {
    renders += 1;
    return useCellAutosave(opcoes);
  });
  return { ...hook, persist, onRealValuesChange, onLocalDayHoursChange, renders: () => renders };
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

  it('aceitar a sugestão grava o valor sugerido e a célula vira lançamento', async () => {
    const { result, persist, onRealValuesChange } = abrirLinha(SALVO_SEG);
    // O Enter na célula sugerida aceita a sugestão com o valor dela (WeeklyGridRow).
    act(() => result.current.handleHoursChange(TER, String(SUGESTOES.TER)));
    expect(result.current.isSuggested(TER)).toBe(false);
    expect(result.current.isReal(TER)).toBe(true);
    await act(async () => result.current.handleBlur(TER));
    expect(persist).toHaveBeenCalledWith(TER, SUGESTOES.TER);
    expect(ultimaChamada(onRealValuesChange)).toEqual(['membro-1', { [SEG]: 8, [TER]: 6 }]);
  });

  it('os totais do dia acompanham o lançamento', () => {
    const { result, onLocalDayHoursChange } = abrirLinha(SALVO_SEG);
    act(() => result.current.handleHoursChange(QUA, '2'));
    expect(ultimaChamada(onLocalDayHoursChange)).toEqual(['membro-1', { [SEG]: 8, [TER]: 6, [QUA]: 2 }]);
    expect(result.current.totalHours).toBe(16);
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
