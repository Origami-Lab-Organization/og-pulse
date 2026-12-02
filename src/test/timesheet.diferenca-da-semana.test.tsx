import type { ReactNode } from 'react';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { diasDeFeriasNaSemana, diferencaDaSemana, horasEmTexto, totalParaComparar } from '@/lib/timesheet/diferencaDaSemana';
import { SentidoDaDiferenca } from '@/types/timesheetSubmission';

/**
 * US-0071: no envio da semana, quantas horas faltam ou sobram em relação ao esperado (jornada × dias
 * úteis, sem feriados e férias aprovadas, calculado no banco). A pessoa envia mesmo assim.
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));

import { SubmitAllProjectsDialog } from '@/components/timesheets/SubmitWeekDialog';
import { useDiasDeFeriasNaSemana, useHorasEsperadasNaSemana } from '@/hooks/useHorasEsperadasNaSemana';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

beforeEach(() => supabaseFalso.limpar());

describe('diferença da semana', () => {
  it('cenário 1: 32h numa semana de 40h ficam 8h abaixo', () => {
    expect(diferencaDaSemana(32, 40)).toEqual({ sentido: SentidoDaDiferenca.ABAIXO, horas: 8 });
  });

  it('cenário 2: no esperado não há diferença', () => {
    expect(diferencaDaSemana(40, 40)).toBeNull();
  });

  it('acima do esperado', () => {
    expect(diferencaDaSemana(44, 40)).toEqual({ sentido: SentidoDaDiferenca.ACIMA, horas: 4 });
  });

  it('cenário 5: semana com feriado tem esperado de 4 dias, e 32h fecham a conta', () => {
    expect(diferencaDaSemana(32, 32)).toBeNull();
    expect(diferencaDaSemana(40, 32)).toEqual({ sentido: SentidoDaDiferenca.ACIMA, horas: 8 });
  });

  it('férias aprovadas a semana toda: esperado zero, sem diferença', () => {
    expect(diferencaDaSemana(0, 0)).toBeNull();
    expect(diferencaDaSemana(4, 0)).toBeNull();
  });

  it('esperado ainda carregando não mostra diferença', () => {
    expect(diferencaDaSemana(32, null)).toBeNull();
    expect(diferencaDaSemana(32, undefined)).toBeNull();
  });

  it('resto de ponto flutuante não vira diferença; meia hora vira', () => {
    expect(diferencaDaSemana(0.1 + 0.2 + 39.7, 40)).toBeNull();
    expect(diferencaDaSemana(39.5, 40)).toEqual({ sentido: SentidoDaDiferenca.ABAIXO, horas: 0.5 });
  });

  it('horas em texto curto, com vírgula', () => {
    expect(horasEmTexto(8)).toBe('8h');
    expect(horasEmTexto(7.5)).toBe('7,5h');
    expect(horasEmTexto(0.25)).toBe('0,3h');
  });
});

describe('diálogo de envio da semana', () => {
  const SEGUNDA = new Date(2026, 10, 23);
  const SEXTA = new Date(2026, 10, 27);
  function abrir(props: { total: number; esperado: number | null; atividades?: number; paraComparar?: number }) {
    const enviar = vi.fn();
    render(
      <SubmitAllProjectsDialog
        open
        onOpenChange={vi.fn()}
        pendingCount={3}
        activityCount={props.atividades}
        weekStart={SEGUNDA}
        weekEnd={SEXTA}
        totalHours={props.total}
        totalParaComparar={props.paraComparar}
        esperadoHoras={props.esperado}
        onConfirm={enviar}
        isSubmitting={false}
      />,
    );
    return enviar;
  }

  it('cenário 1: mostra "8h abaixo do esperado" e a pessoa envia mesmo assim', () => {
    const enviar = abrir({ total: 32, esperado: 40 });
    expect(screen.getByRole('heading', { name: 'Enviar semana de 23 a 27/11' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('8h abaixo do esperado');
    expect(screen.getByRole('status')).toHaveTextContent('esperado 40h');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar semana' }));
    expect(enviar).toHaveBeenCalled();
  });

  it('acima do esperado também avisa', () => {
    abrir({ total: 44, esperado: 40 });
    expect(screen.getByRole('status')).toHaveTextContent('4h acima do esperado');
  });

  it('cenário 2: no esperado, sem faixa', () => {
    abrir({ total: 40, esperado: 40 });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByText('40h')).toBeInTheDocument();
  });

  it('enquanto o esperado carrega, sem faixa e com o envio liberado', () => {
    abrir({ total: 32, esperado: null });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: 'Enviar semana' })).toBeEnabled();
  });

  it('atividades internas só aparecem quando há horas nelas', () => {
    abrir({ total: 40, esperado: 40, atividades: 0 });
    expect(screen.queryByText('Atividades internas')).toBeNull();
    expect(screen.getByText('Projetos').nextSibling).toHaveTextContent('3');
  });

  it('férias aprovadas em 3 dias: 24h em Férias e 16h em projeto fecham o esperado de 16h', () => {
    abrir({ total: 40, paraComparar: 16, esperado: 16 });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByText('40h')).toBeInTheDocument();
  });

  it('férias aprovadas a semana toda: 40h em Férias não ficam "acima"', () => {
    abrir({ total: 40, paraComparar: 0, esperado: 0 });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('a diferença sai do total sem os dias de férias', () => {
    abrir({ total: 40, paraComparar: 12, esperado: 16 });
    expect(screen.getByRole('status')).toHaveTextContent('4h abaixo do esperado');
  });

  it('sem a frase de "valores travados" (nada de texto explicativo)', () => {
    abrir({ total: 32, esperado: 40, atividades: 2 });
    expect(screen.getByText('Atividades internas').nextSibling).toHaveTextContent('2');
    expect(screen.queryByText(/ficarão travados/)).toBeNull();
  });
});

describe('esperado da própria semana', () => {
  const comQuery = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
  );

  it('pergunta ao banco pela pessoa e pela semana, e devolve número', async () => {
    supabaseFalso.responder('rpc:horas_esperadas_na_minha_semana', { data: '32.00' });
    const { result } = renderHook(() => useHorasEsperadasNaSemana('e-1', '2026-11-30', true), { wrapper: comQuery });
    await waitFor(() => expect(result.current.data).toBe(32));
    expect(supabaseFalso.rpcs).toEqual([{ nome: 'horas_esperadas_na_minha_semana', args: { p_employee_id: 'e-1', p_semana: '2026-11-30' } }]);
  });

  it('só pergunta com o diálogo aberto', () => {
    renderHook(() => useHorasEsperadasNaSemana('e-1', '2026-11-30', false), { wrapper: comQuery });
    expect(supabaseFalso.rpcs).toHaveLength(0);
  });

  it('outra pessoa é recusada pelo banco e vira erro', async () => {
    supabaseFalso.responder('rpc:horas_esperadas_na_minha_semana', { error: { message: 'permission denied', code: '42501' } });
    const { result } = renderHook(() => useHorasEsperadasNaSemana('e-2', '2026-11-30', true), { wrapper: comQuery });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('dias de férias aprovadas fora da comparação', () => {
  const SEMANA = '2027-03-01';
  const comQuery = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
  );

  it('só os dias da semana cobertos pelo período, de segunda a domingo', () => {
    const dias = diasDeFeriasNaSemana([{ start_date: '2027-02-20', end_date: '2027-03-03' }], SEMANA);
    expect([...dias]).toEqual(['2027-03-01', '2027-03-02', '2027-03-03']);
  });

  it('férias que atravessam a semana cobrem os 7 dias; sem férias, nenhum', () => {
    expect(diasDeFeriasNaSemana([{ start_date: '2027-02-15', end_date: '2027-03-20' }], SEMANA).size).toBe(7);
    expect(diasDeFeriasNaSemana([], SEMANA).size).toBe(0);
  });

  it('cenário 1: 3 dias de férias, 24h em Férias e 16h em projeto contam 16h', () => {
    const ferias = diasDeFeriasNaSemana([{ start_date: '2027-03-01', end_date: '2027-03-03' }], SEMANA);
    const atividadeFerias = { '2027-03-01': 8, '2027-03-02': 8, '2027-03-03': 8 };
    const projeto = { '2027-03-04': 8, '2027-03-05': 8 };
    expect(totalParaComparar([atividadeFerias, projeto], ferias)).toBe(16);
    expect(diferencaDaSemana(16, 16)).toBeNull();
  });

  it('cenário 2: semana inteira de férias, 40h em Férias contam 0', () => {
    const ferias = diasDeFeriasNaSemana([{ start_date: '2027-03-01', end_date: '2027-03-05' }], SEMANA);
    const atividadeFerias = { '2027-03-01': 8, '2027-03-02': 8, '2027-03-03': 8, '2027-03-04': 8, '2027-03-05': 8 };
    expect(totalParaComparar([atividadeFerias], ferias)).toBe(0);
  });

  it('sem férias aprovadas, o total é o de sempre (atestado continua contando)', () => {
    const atestado = { '2027-03-01': 8 };
    const projeto = { '2027-03-02': 8, '2027-03-03': 0 };
    expect(totalParaComparar([atestado, projeto], new Set())).toBe(16);
  });

  it('busca só as férias aprovadas da pessoa que tocam a semana', async () => {
    supabaseFalso.responder('vacation_requests', { data: [{ start_date: '2027-03-04', end_date: '2027-03-12' }] });
    const { result } = renderHook(() => useDiasDeFeriasNaSemana('e-1', SEMANA, true), { wrapper: comQuery });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect([...(result.current.data ?? [])]).toEqual(['2027-03-04', '2027-03-05', '2027-03-06', '2027-03-07']);
    const [consulta] = supabaseFalso.daTabela('vacation_requests');
    expect(chamadasDe(consulta, 'eq')).toEqual([
      ['employee_id', 'e-1'],
      ['status', 'approved'],
    ]);
    expect(chamadasDe(consulta, 'lte')).toEqual([['start_date', '2027-03-07']]);
    expect(chamadasDe(consulta, 'gte')).toEqual([['end_date', SEMANA]]);
  });

  it('só busca com o diálogo aberto', () => {
    renderHook(() => useDiasDeFeriasNaSemana('e-1', SEMANA, false), { wrapper: comQuery });
    expect(supabaseFalso.daTabela('vacation_requests')).toHaveLength(0);
  });
});
