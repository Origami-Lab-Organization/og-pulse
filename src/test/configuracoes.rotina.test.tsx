import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALVO_DAS_ACOES_ID } from '@/components/layout/AcoesDaPagina';
import type { Holiday } from '@/types/holiday';

/**
 * US-0066 parte 3b (cenários 6, 7 e 7b): feriado nacional muda a data dentro do ano ou desliga,
 * nunca se apaga. Os lembretes de timesheet (cenários 7 e 7b) estão em Configurações › Alertas,
 * testados em configuracoes.alertas.test.tsx.
 */

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const ANO = new Date().getFullYear();
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const feriado = (f: Partial<Holiday> & Pick<Holiday, 'id' | 'name'>): Holiday => ({
  tenant_id: 't',
  holiday_type: 'floating',
  fixed_day: null,
  fixed_month: null,
  specific_date: null,
  reference_year: ANO,
  is_active: true,
  feriado_nacional: null,
  created_at: '',
  updated_at: '',
  ...f,
});

const dados = vi.hoisted(() => ({ feriados: [] as Holiday[] }));
const ajustar = vi.fn((_v: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.());
vi.mock('@/hooks/useHolidays', () => ({
  useFeriadosDaConfiguracao: () => ({ data: dados.feriados, isLoading: false }),
  useAjustarFeriadoNacional: () => ({ mutate: ajustar, isPending: false }),
}));
// Os dois diálogos do avulso viram marcas com o título: aqui interessa só qual abre, e com o quê.
vi.mock('@/components/settings/HolidayFormDialog', () => ({
  HolidayFormDialog: (p: { open: boolean; titulo?: string; holiday?: Holiday | null }) =>
    p.open ? <div role="dialog" aria-label={p.titulo ?? (p.holiday ? `Editar ${p.holiday.name}` : 'Novo')} /> : null,
}));
vi.mock('@/components/settings/DeleteHolidayDialog', () => ({
  DeleteHolidayDialog: (p: { open: boolean; holiday: Holiday | null }) =>
    p.open ? <div role="alertdialog" aria-label={`Remover ${p.holiday?.name}?`} /> : null,
}));

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));

import { HolidaysSettingsForm } from '@/components/settings/HolidaysSettingsForm';
import { MudarDataDoFeriadoDialog } from '@/components/settings/MudarDataDoFeriadoDialog';
import { holidayService } from '@/services/holidayService';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

const TIRADENTES = feriado({ id: 'tir', name: 'Tiradentes', specific_date: `${ANO}-04-21`, feriado_nacional: 'tiradentes' });
const CARNAVAL_DESLIGADO = feriado({ id: 'car', name: 'Carnaval', specific_date: `${ANO}-02-16`, feriado_nacional: 'carnaval', is_active: false });
const ANIVERSARIO = feriado({ id: 'cid', name: 'Aniversário da cidade', specific_date: `${ANO}-08-15` });

/** Feriados e folgas é só o calendário do ano desde 02/12/2026 (US-0078): a Lista saiu. */
function comBarra(ui: ReactNode) {
  return render(
    <MemoryRouter initialEntries={['/configuracoes/feriados']}>
      <div id={ALVO_DAS_ACOES_ID} data-testid="barra" />
      {ui}
    </MemoryRouter>,
  );
}

// O ano tem ~380 botões: buscar por papel e nome leva mais que o padrão quando a suíte roda inteira.
vi.setConfig({ testTimeout: 20_000 });
Element.prototype.scrollIntoView ??= () => {};

/** Um dia útil de julho que não é hoje (julho não tem feriado aqui). */
function diaUtilDeJulho(): Date {
  const hoje = new Date().toDateString();
  for (let d = 6; ; d++) {
    const data = new Date(ANO, 6, d);
    if (data.getDay() % 6 !== 0 && data.toDateString() !== hoje) return data;
  }
}

const dia = (nome: RegExp) => screen.getByRole('button', { name: nome });
/** Clica no dia e devolve as ações dele (o Popover com o título do dia). */
function abrirDia(nome: RegExp, titulo: string) {
  fireEvent.click(dia(nome));
  return within(screen.getByRole('dialog', { name: titulo }));
}
const botoes = (acoes: ReturnType<typeof within>) => acoes.getAllByRole('button').map((b) => b.textContent);

beforeEach(() => {
  dados.feriados = [TIRADENTES, CARNAVAL_DESLIGADO, ANIVERSARIO];
  ajustar.mockClear();
  supabaseFalso.limpar();
});

describe('cenário 6: feriado nacional no calendário', () => {
  it('nacional tem selo, Trocar o dia e Desligar; não tem editar nem remover', () => {
    comBarra(<HolidaysSettingsForm />);
    expect(dia(new RegExp(`21 de abril de ${ANO}, Tiradentes, feriado nacional$`))).toBeInTheDocument();
    const tiradentes = abrirDia(/21 de abril de \d{4}, Tiradentes/, 'Tiradentes');
    expect(tiradentes.getByText('Nacional')).toBeInTheDocument();
    expect(botoes(tiradentes)).toEqual(['Trocar o dia', 'Desligar']);
  });

  it('nacional desligado continua no calendário, como desligado, para religar', () => {
    comBarra(<HolidaysSettingsForm />);
    expect(dia(/16 de fevereiro de \d{4}, Carnaval, feriado nacional desligado$/)).toBeInTheDocument();
    const carnaval = abrirDia(/16 de fevereiro de \d{4}, Carnaval/, 'Carnaval');
    expect(carnaval.getByText('Desligado')).toBeInTheDocument();
    expect(botoes(carnaval)).toEqual(['Trocar o dia', 'Ligar']);
    fireEvent.click(carnaval.getByRole('button', { name: 'Ligar' }));
    expect(ajustar).toHaveBeenCalledWith({ id: 'car', mudanca: { is_active: true } });
  });

  it('desligar um nacional grava só o ligado, sem apagar', () => {
    comBarra(<HolidaysSettingsForm />);
    fireEvent.click(abrirDia(/21 de abril de \d{4}, Tiradentes/, 'Tiradentes').getByRole('button', { name: 'Desligar' }));
    expect(ajustar).toHaveBeenCalledWith({ id: 'tir', mudanca: { is_active: false } });
  });

  it('o da cidade e a folga continuam com editar e remover, sem desligar', () => {
    comBarra(<HolidaysSettingsForm />);
    const cidade = abrirDia(/15 de agosto de \d{4}, Aniversário da cidade/, 'Aniversário da cidade');
    expect(botoes(cidade)).toEqual(['Editar', 'Remover']);
    fireEvent.click(cidade.getByRole('button', { name: 'Remover' }));
    expect(screen.getByRole('alertdialog', { name: 'Remover Aniversário da cidade?' })).toBeInTheDocument();
  });

  it('editar o avulso abre o formulário dele', () => {
    comBarra(<HolidaysSettingsForm />);
    fireEvent.click(abrirDia(/15 de agosto de \d{4}, Aniversário da cidade/, 'Aniversário da cidade').getByRole('button', { name: 'Editar' }));
    expect(screen.getByRole('dialog', { name: 'Editar Aniversário da cidade' })).toBeInTheDocument();
  });

  it('criar avulso: pelo dia (Criar folga) e pelo "+ Feriado ou folga" da barra', () => {
    comBarra(<HolidaysSettingsForm />);
    const util = diaUtilDeJulho();
    const nome = new RegExp(`^${SEMANA[util.getDay()]}, ${util.getDate()} de julho de ${ANO}, dia útil`);
    const titulo = `${SEMANA[util.getDay()]}, ${String(util.getDate()).padStart(2, '0')}/07/${ANO}`;
    fireEvent.click(abrirDia(nome, titulo).getByRole('button', { name: 'Criar folga' }));
    expect(screen.getByRole('dialog', { name: 'Nova folga' })).toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId('barra')).getByRole('button', { name: 'Feriado ou folga' }));
    expect(screen.getByRole('dialog', { name: 'Novo' })).toBeInTheDocument();
  });

  it('Trocar o dia abre o diálogo do feriado, com a data presa ao ano', () => {
    comBarra(<HolidaysSettingsForm />);
    fireEvent.click(abrirDia(/21 de abril de \d{4}, Tiradentes/, 'Tiradentes').getByRole('button', { name: 'Trocar o dia' }));
    expect(screen.getByRole('dialog', { name: 'Tiradentes' })).toBeInTheDocument();
    expect(screen.getByLabelText(`Data em ${ANO}`)).toHaveValue(`${ANO}-04-21`);
    expect(screen.getByLabelText(`Data em ${ANO}`)).toHaveAttribute('max', `${ANO}-12-31`);
  });
});

describe('cenário 6: mudar a data de um nacional', () => {
  const abrir = (f: Holiday | null = TIRADENTES) => {
    const fechar = vi.fn();
    render(<MudarDataDoFeriadoDialog feriado={f} onOpenChange={fechar} />);
    return fechar;
  };
  const salvar = () => screen.getByRole('button', { name: 'Salvar' });
  const data = () => screen.getByLabelText(`Data em ${ANO}`);

  it('a data fica presa ao ano do feriado', () => {
    abrir();
    expect(data()).toHaveAttribute('min', `${ANO}-01-01`);
    expect(data()).toHaveAttribute('max', `${ANO}-12-31`);
  });

  it('sem mudar a data, não salva', () => {
    abrir();
    expect(salvar()).toBeDisabled();
  });

  it('data em outro ano não salva', () => {
    abrir();
    fireEvent.change(data(), { target: { value: `${ANO + 1}-04-20` } });
    expect(salvar()).toBeDisabled();
  });

  it('data nova dentro do ano grava só a data e fecha', () => {
    const fechar = abrir();
    fireEvent.change(data(), { target: { value: `${ANO}-04-20` } });
    fireEvent.click(salvar());
    expect(ajustar).toHaveBeenCalledWith({ id: 'tir', mudanca: { specific_date: `${ANO}-04-20` } }, expect.anything());
    expect(fechar).toHaveBeenCalledWith(false);
  });

  it('sem feriado, o diálogo fica fechado', () => {
    abrir(null);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('holidayService (US-0066)', () => {
  it('a configuração lista os ligados e também os nacionais desligados', async () => {
    supabaseFalso.responder('company_holidays', { data: [TIRADENTES] });
    await expect(holidayService.getDaConfiguracao()).resolves.toEqual([TIRADENTES]);
    const [consulta] = supabaseFalso.daTabela('company_holidays');
    expect(chamadasDe(consulta, 'or')).toEqual([['is_active.eq.true,feriado_nacional.not.is.null']]);
  });

  it('ajustar um nacional atualiza só o que mudou, pelo id', async () => {
    await holidayService.ajustarNacional('tir', { is_active: false });
    const [consulta] = supabaseFalso.daTabela('company_holidays');
    expect(chamadasDe(consulta, 'update')).toEqual([[{ is_active: false }]]);
    expect(chamadasDe(consulta, 'eq')).toEqual([['id', 'tir']]);
    expect(chamadasDe(consulta, 'delete')).toEqual([]);
  });

  it('a recusa do banco (data fora do ano, nome trocado) chega à tela como erro', async () => {
    supabaseFalso.responder('company_holidays', { error: { message: 'feriado nacional: só a data, dentro do ano' } });
    await expect(holidayService.ajustarNacional('tir', { specific_date: `${ANO + 1}-01-01` })).rejects.toMatchObject({
      message: 'feriado nacional: só a data, dentro do ano',
    });
  });
});
