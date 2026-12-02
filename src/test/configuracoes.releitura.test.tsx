import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALVO_DAS_ACOES_ID } from '@/components/layout/AcoesDaPagina';
import { formatarData, partesDoPreco, percentualBr } from '@/lib/configuracoes/composicaoDoPreco';
import { dataOriginalDoNacional, dataOriginalSeMovido } from '@/lib/configuracoes/feriadosNacionais';
import { CAMPOS_OBRIGATORIOS_DA_EMPRESA, EMPRESA_VAZIA, camposQueFaltam } from '@/lib/configuracoes/empresa';
import { FusoHorario, type DadosDaEmpresa } from '@/types/empresa';
import type { Holiday } from '@/types/holiday';
import { OUTROS_ALERTAS } from '@/lib/configuracoes/alertas';
import { AreaDoAlerta } from '@/types/alertas';

/**
 * Releitura das Configurações (US-0069, 01/12/2026): a composição do preço no Financeiro, a data
 * original do feriado nacional movido e a tela Empresa (abre com o salvo; Salvar desativado com
 * obrigatório vazio).
 */

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

// O salvo vem por uma query de verdade: foi o render do React Query que fazia a tela abrir em branco.
const empresa = vi.hoisted(() => ({ salvo: undefined as DadosDaEmpresa | undefined }));
const salvarEmpresa = vi.fn();
vi.mock('@/hooks/useEmpresa', () => ({
  useEmpresa: () => useQuery({ queryKey: ['empresa'], queryFn: async () => empresa.salvo }),
  useSalvarEmpresa: () => ({ mutate: salvarEmpresa, isPending: false }),
}));
vi.mock('@/components/prospeccao/CnpjLookupField', () => ({
  CnpjLookupField: (p: { id: string; value: string; onChange: (v: string) => void }) => (
    <input id={p.id} value={p.value} onChange={(e) => p.onChange(e.target.value)} />
  ),
}));
vi.mock('@/components/configuracoes/PreviaDaEmpresa', () => ({ PreviaDaEmpresa: () => null }));
vi.mock('@/components/configuracoes/LogoDaEmpresaDialog', () => ({ LogoDaEmpresaDialog: () => null }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));

const feriados = vi.hoisted(() => ({ lista: [] as Holiday[] }));
vi.mock('@/hooks/useHolidays', () => ({
  useFeriadosDaConfiguracao: () => ({ data: feriados.lista, isLoading: false }),
  useAjustarFeriadoNacional: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('@/components/settings/HolidayFormDialog', () => ({ HolidayFormDialog: () => null }));
vi.mock('@/components/settings/DeleteHolidayDialog', () => ({ DeleteHolidayDialog: () => null }));

import ConfiguracoesEmpresa from '@/pages/ConfiguracoesEmpresa';
import { HolidaysSettingsForm } from '@/components/settings/HolidaysSettingsForm';

const ORIGAMI: DadosDaEmpresa = {
  cnpj: '12.345.678/0001-90',
  razao_social: 'Origami Lab Consultoria Ltda',
  nome_fantasia: 'Origami Lab',
  cep: '30130-000',
  logradouro: 'Rua da Bahia',
  numero: '1000',
  complemento: '',
  bairro: 'Centro',
  cidade: 'Belo Horizonte',
  uf: 'MG',
  fuso_horario: FusoHorario.BRASILIA,
  logo_url: null,
};

function comBarra(ui: ReactNode) {
  return render(
    <MemoryRouter>
      <div id={ALVO_DAS_ACOES_ID} data-testid="barra" />
      {ui}
    </MemoryRouter>,
  );
}
async function abrirEmpresa() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <div id={ALVO_DAS_ACOES_ID} data-testid="barra" />
        <ConfiguracoesEmpresa />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return screen.findByLabelText('Razão social');
}
const botaoSalvar = () => within(screen.getByTestId('barra')).getByRole('button', { name: 'Salvar' });

beforeEach(() => {
  empresa.salvo = ORIGAMI;
  salvarEmpresa.mockClear();
  feriados.lista = [];
});

describe('composição do preço no Financeiro', () => {
  it('cada percentual é a sua fatia do preço e o custo é o resto', () => {
    const partes = partesDoPreco({ admin_expenses_percent: 10, commission_percent: 4, taxes_percent: 6, net_margin_percent: 20 });
    expect(partes.map((p) => [p.rotulo, p.valor])).toEqual([
      ['Custo', 60],
      ['Despesas adm.', 10],
      ['Comissão', 4],
      ['Impostos', 6],
      ['Margem líquida', 20],
    ]);
    expect(partes.reduce((t, p) => t + p.valor, 0)).toBe(100);
  });

  it('aceita o valor do formulário em texto e trata vazio e negativo como zero', () => {
    const partes = partesDoPreco({ admin_expenses_percent: '12.5', commission_percent: '', taxes_percent: -3 });
    expect(partes.map((p) => p.valor)).toEqual([87.5, 12.5, 0, 0, 0]);
  });

  it('percentuais acima de 100% não deixam o custo negativo', () => {
    const [custo] = partesDoPreco({ admin_expenses_percent: 60, net_margin_percent: 50 });
    expect(custo.valor).toBe(0);
  });

  it('vizinhas com cores diferentes, para a barra não confundir as fatias', () => {
    const cores = partesDoPreco({}).map((p) => p.cor);
    expect(new Set(cores).size).toBe(cores.length);
  });

  it('percentual com vírgula e data no formato brasileiro', () => {
    expect(percentualBr(12.5)).toBe('12,5%');
    expect(percentualBr(6)).toBe('6%');
    expect(percentualBr(3.333)).toBe('3,33%');
    expect(formatarData('2026-09-17')).toBe('17/09/2026');
    expect(formatarData('2026-09-17T10:00:00Z')).toBe('17/09/2026');
  });
});

describe('data original do feriado nacional', () => {
  it('fixos pelo dia e mês do ano pedido', () => {
    expect(dataOriginalDoNacional('tiradentes', 2027)).toBe('2027-04-21');
    expect(dataOriginalDoNacional('natal', 2026)).toBe('2026-12-25');
    expect(dataOriginalDoNacional('consciencia_negra', 2026)).toBe('2026-11-20');
  });

  it('móveis pela Páscoa: Carnaval, Sexta-feira Santa e Corpus Christi', () => {
    // Páscoa de 2026 em 05/04 e de 2027 em 28/03.
    expect(dataOriginalDoNacional('carnaval_segunda', 2026)).toBe('2026-02-16');
    expect(dataOriginalDoNacional('carnaval_terca', 2026)).toBe('2026-02-17');
    expect(dataOriginalDoNacional('sexta_santa', 2026)).toBe('2026-04-03');
    expect(dataOriginalDoNacional('corpus_christi', 2026)).toBe('2026-06-04');
    expect(dataOriginalDoNacional('corpus_christi', 2027)).toBe('2027-05-27');
    expect(dataOriginalDoNacional('carnaval_terca', 2025)).toBe('2025-03-04');
  });

  it('chave desconhecida não tem data', () => {
    expect(dataOriginalDoNacional('aniversario_da_cidade', 2026)).toBeNull();
  });

  it('"era dd/mm" só quando a conta mudou a data', () => {
    expect(dataOriginalSeMovido('corpus_christi', 2027, '2027-05-28')).toBe('27/05');
    expect(dataOriginalSeMovido('corpus_christi', 2027, '2027-05-27')).toBeNull();
    expect(dataOriginalSeMovido(null, 2027, '2027-05-28')).toBeNull();
    expect(dataOriginalSeMovido('corpus_christi', null, '2027-05-28')).toBeNull();
    expect(dataOriginalSeMovido('corpus_christi', 2027, null)).toBeNull();
  });

  it('na tela, o nacional movido mostra a data de antes', () => {
    const ano = new Date().getFullYear();
    const original = dataOriginalDoNacional('tiradentes', ano)!;
    feriados.lista = [
      {
        id: 'tir', tenant_id: 't', name: 'Tiradentes', holiday_type: 'floating', fixed_day: null, fixed_month: null,
        specific_date: `${ano}-04-20`, reference_year: ano, is_active: true, feriado_nacional: 'tiradentes', created_at: '', updated_at: '',
      },
    ];
    comBarra(<HolidaysSettingsForm />);
    expect(screen.getByText(`era ${original.slice(8, 10)}/${original.slice(5, 7)}`)).toBeInTheDocument();
  });
});

describe('Empresa', () => {
  it('obrigatórios são todos menos complemento, logo e fuso', () => {
    expect(camposQueFaltam(EMPRESA_VAZIA)).toEqual(CAMPOS_OBRIGATORIOS_DA_EMPRESA);
    expect(camposQueFaltam(ORIGAMI)).toEqual([]);
    expect(camposQueFaltam({ ...ORIGAMI, numero: '   ', cidade: '' })).toEqual(['numero', 'cidade']);
    expect(CAMPOS_OBRIGATORIOS_DA_EMPRESA).not.toContain('complemento');
  });

  it('a tela abre com os dados salvos, não em branco', async () => {
    expect(await abrirEmpresa()).toHaveValue('Origami Lab Consultoria Ltda');
    expect(screen.getByLabelText('Cidade')).toHaveValue('Belo Horizonte');
    expect(screen.getByLabelText('CNPJ')).toHaveValue('12.345.678/0001-90');
    expect(botaoSalvar()).toBeDisabled();
  });

  it('obrigatório vazio desativa o Salvar; preenchido, salva o formulário', async () => {
    await abrirEmpresa();
    fireEvent.change(screen.getByLabelText('Número'), { target: { value: '' } });
    expect(botaoSalvar()).toBeDisabled();
    expect(screen.getByLabelText('Número')).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(screen.getByLabelText('Número'), { target: { value: '1200' } });
    expect(botaoSalvar()).toBeEnabled();
    await act(async () => fireEvent.click(botaoSalvar()));
    expect(salvarEmpresa).toHaveBeenCalledWith(expect.objectContaining({ numero: '1200', cidade: 'Belo Horizonte' }), expect.anything());
  });

  it('complemento não é obrigatório: preencher ativa o Salvar, limpar volta ao salvo', async () => {
    await abrirEmpresa();
    fireEvent.change(screen.getByLabelText('Complemento'), { target: { value: 'Sala 2' } });
    expect(botaoSalvar()).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Complemento'), { target: { value: '' } });
    expect(botaoSalvar()).toBeDisabled();
  });

  it('conta nova, formulário em branco: Salvar desativado e sem aviso nos campos', async () => {
    empresa.salvo = EMPRESA_VAZIA;
    expect(await abrirEmpresa()).not.toHaveAttribute('aria-invalid');
    expect(botaoSalvar()).toBeDisabled();
  });
});

describe('Alertas: o mapa dos outros avisos', () => {
  it('cada aviso tem área, quando sai e para quem, sem repetir', () => {
    const areas = Object.values(AreaDoAlerta);
    for (const a of OUTROS_ALERTAS) {
      expect(areas).toContain(a.area);
      expect(a.quando.trim()).not.toBe('');
      expect(a.paraQuem.trim()).not.toBe('');
    }
    expect(new Set(OUTROS_ALERTAS.map((a) => a.nome)).size).toBe(OUTROS_ALERTAS.length);
  });

  it('os de timesheet não entram no mapa: se configuram na mesma tela', () => {
    expect(OUTROS_ALERTAS.some((a) => /timesheet|lembrete de horas/i.test(a.nome))).toBe(false);
  });
});
