import type { ReactNode } from 'react';
import { act, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Holiday } from '@/types/holiday';

/**
 * US-0078 — integração da tela /configuracoes/feriados com a visão Calendário.
 *
 * Tudo de verdade (página, calendário, diálogos, hooks, React Query, serviço), menos três
 * fronteiras: o cliente do Supabase (PostgREST falso), a sessão (`useAuth`) e a moldura do
 * `AppLayout` (só o título e a barra de ações). A data é presa em 15/07/2027 (só o `Date`).
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'auth-rafael' }, employee: { tenant_id: 'tenant-origami' }, can: () => true }),
}));
vi.mock('@/components/layout/AppLayout', () => ({
  AppLayout: ({ title, children }: { title: string; children: ReactNode }) => (
    <div>
      <header>
        <h1>{title}</h1>
        <div id="pulse-acoes-da-pagina" data-testid="barra" />
      </header>
      <main>{children}</main>
    </div>
  ),
}));

import AdminFeriados from '@/pages/AdminFeriados';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

// O ano tem ~380 botões: buscar por papel e nome leva mais que o padrão quando a suíte roda inteira.
configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => {};

const feriado = (f: Partial<Holiday> & Pick<Holiday, 'id' | 'name'>): Holiday => ({
  tenant_id: 'tenant-origami',
  holiday_type: 'floating',
  fixed_day: null,
  fixed_month: null,
  specific_date: null,
  reference_year: 2027,
  is_active: true,
  feriado_nacional: null,
  created_at: '',
  updated_at: '',
  ...f,
});

const FERIADOS = [
  feriado({ id: 'tir', name: 'Tiradentes', specific_date: '2027-04-21', feriado_nacional: 'tiradentes' }),
  feriado({ id: 'cor', name: 'Corpus Christi', specific_date: '2027-05-28', feriado_nacional: 'corpus_christi' }),
  feriado({ id: 'fin', name: 'Finados', specific_date: '2027-11-02', feriado_nacional: 'finados', is_active: false }),
  feriado({ id: 'fol', name: 'Folga da equipe', holiday_type: 'one_time', specific_date: '2027-04-30', reference_year: null }),
];

const temChamada = (consulta: { chamadas: unknown[][] }, metodo: string) => consulta.chamadas.some((c) => c[0] === metodo);

function abrir(endereco = '/configuracoes/feriados') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[endereco]}>
        <Routes>
          <Route path="/configuracoes/feriados" element={<AdminFeriados />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const diaDoCalendario = (rotulo: RegExp) => screen.findByRole('button', { name: rotulo });
const acoesDoDia = (titulo: string) => within(screen.getByRole('dialog', { name: titulo }));
const gravacoes = (metodo: string) => supabaseFalso.daTabela('company_holidays').filter((c) => temChamada(c, metodo));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 6, 15, 10));
  supabaseFalso.limpar();
  supabaseFalso.responder('company_holidays', (consulta) => {
    if (temChamada(consulta, 'insert')) return { data: feriado({ id: 'novo', name: 'Nova' }) };
    if (temChamada(consulta, 'update') || temChamada(consulta, 'delete')) return { data: null };
    return { data: FERIADOS };
  });
});

afterEach(() => vi.useRealTimers());

describe('abre no calendário do ano', () => {
  it('os 12 meses em grade, legenda e o total do ano na barra', async () => {
    abrir();
    expect(await screen.findByRole('grid', { name: 'Janeiro de 2027' })).toBeInTheDocument();
    expect(screen.getAllByRole('grid')).toHaveLength(12);
    expect(screen.queryByRole('table')).toBeNull();
    const legenda = within(screen.getByRole('list', { name: 'Legenda' }));
    expect(legenda.getAllByRole('listitem').map((i) => i.textContent)).toEqual([
      'Feriado nacional',
      'Feriado com o dia trocado',
      'Folga ou feriado da cidade',
      'Desligado',
    ]);
    // Tiradentes e Corpus Christi ligados; a folga; 261 seg–sex menos 3.
    expect(screen.getByText('2 feriados · 1 folga · 258 dias úteis')).toBeInTheDocument();
    expect(within(screen.getByTestId('barra')).getByRole('button', { name: 'Feriado ou folga' })).toBeInTheDocument();
  });

  it('cada dia é um botão com o nome completo; hoje é a data corrente e o único no Tab', async () => {
    abrir();
    const hoje = await diaDoCalendario(/^quinta, 15 de julho de 2027, dia útil, hoje$/);
    expect(hoje).toHaveAttribute('aria-current', 'date');
    expect(hoje).toHaveAttribute('tabindex', '0');
    expect(document.querySelectorAll('[data-dia][tabindex="0"]')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'quarta, 21 de abril de 2027, Tiradentes, feriado nacional' })).toBeInTheDocument();
  });

  it('o feriado movido mostra "era dd/mm"', async () => {
    abrir();
    expect(await diaDoCalendario(/28 de maio de 2027, Corpus Christi, feriado nacional com o dia trocado, era 27\/05/)).toBeInTheDocument();
  });

  it('trocar de ano pela lista refaz o calendário; a lista vai do primeiro ano com feriado ao atual + 3', async () => {
    abrir();
    await screen.findByRole('grid', { name: 'Janeiro de 2027' });
    expect(screen.queryByRole('button', { name: /Ano anterior|Próximo ano/ })).toBeNull();
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Ano' }), { key: 'Enter' });
    const lista = within(screen.getByRole('listbox'));
    expect(lista.getAllByRole('option').map((o) => o.textContent)).toEqual(['2030', '2029', '2028', '2027']);
    expect(lista.queryByRole('option', { name: 'Ano atual' })).toBeNull();
    fireEvent.click(lista.getByRole('option', { name: '2028' }));
    expect(await screen.findByRole('grid', { name: 'Janeiro de 2028' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Ano' })).toHaveTextContent('2028');
    expect(screen.getByRole('button', { name: /^terça, 29 de fevereiro de 2028/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tiradentes/ })).toBeNull();
    expect(screen.getByText('0 feriados · 0 folgas · 260 dias úteis')).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Ano' }), { key: 'Enter' });
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: '2027' }));
    expect(await screen.findByRole('grid', { name: 'Janeiro de 2027' })).toBeInTheDocument();
    expect(screen.getByText('2 feriados · 1 folga · 258 dias úteis')).toBeInTheDocument();
  });
});

describe('ações do dia', () => {
  it('clique num nacional: Trocar o dia e Desligar', async () => {
    abrir();
    fireEvent.click(await diaDoCalendario(/21 de abril de 2027, Tiradentes/));
    const acoes = acoesDoDia('Tiradentes');
    expect(acoes.getByText('Nacional')).toBeInTheDocument();
    expect(acoes.getAllByRole('button').map((b) => b.textContent)).toEqual(['Trocar o dia', 'Desligar']);
  });

  it('Trocar o dia abre a data presa ao ano e grava só a data', async () => {
    abrir();
    fireEvent.click(await diaDoCalendario(/21 de abril de 2027, Tiradentes/));
    fireEvent.click(acoesDoDia('Tiradentes').getByRole('button', { name: 'Trocar o dia' }));
    const campo = await screen.findByLabelText('Data em 2027');
    expect(campo).toHaveValue('2027-04-21');
    expect(campo).toHaveAttribute('min', '2027-01-01');
    expect(campo).toHaveAttribute('max', '2027-12-31');
    fireEvent.change(campo, { target: { value: '2027-04-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(gravacoes('update')).toHaveLength(1));
    const [update] = gravacoes('update');
    expect(chamadasDe(update, 'update')).toEqual([[{ specific_date: '2027-04-20' }]]);
    expect(chamadasDe(update, 'eq')).toEqual([['id', 'tir']]);
  });

  it('Desligar grava só o ligado; o desligado oferece Ligar', async () => {
    abrir();
    fireEvent.click(await diaDoCalendario(/21 de abril de 2027, Tiradentes/));
    fireEvent.click(acoesDoDia('Tiradentes').getByRole('button', { name: 'Desligar' }));
    await waitFor(() => expect(gravacoes('update')).toHaveLength(1));
    expect(chamadasDe(gravacoes('update')[0], 'update')).toEqual([[{ is_active: false }]]);
    fireEvent.click(screen.getByRole('button', { name: /2 de novembro de 2027, Finados, feriado nacional desligado/ }));
    expect(acoesDoDia('Finados').getAllByRole('button').map((b) => b.textContent)).toEqual(['Trocar o dia', 'Ligar']);
  });

  it('clique num dia útil: Criar folga abre o formulário com a data preenchida e grava a folga', async () => {
    abrir();
    fireEvent.click(await diaDoCalendario(/^quinta, 15 de julho de 2027/));
    const acoes = acoesDoDia('quinta, 15/07/2027');
    expect(acoes.getAllByRole('button').map((b) => b.textContent)).toEqual(['Criar folga', 'Criar feriado da cidade']);
    fireEvent.click(acoes.getByRole('button', { name: 'Criar folga' }));
    const formulario = within(await screen.findByRole('dialog', { name: 'Nova folga' }));
    expect(formulario.getByLabelText('Data *')).toHaveValue('2027-07-15');
    expect(formulario.getByRole('radio', { name: /Pontual/ })).toBeChecked();
    fireEvent.change(formulario.getByLabelText('Nome do Feriado *'), { target: { value: 'Emenda' } });
    fireEvent.click(formulario.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(gravacoes('insert')).toHaveLength(1));
    expect(chamadasDe(gravacoes('insert')[0], 'insert')).toEqual([
      [{ tenant_id: 'tenant-origami', name: 'Emenda', holiday_type: 'one_time', specific_date: '2027-07-15' }],
    ]);
  });

  it('Criar feriado da cidade abre o formulário fixo, no dia e mês do clique', async () => {
    abrir();
    fireEvent.click(await diaDoCalendario(/^quinta, 15 de julho de 2027/));
    fireEvent.click(acoesDoDia('quinta, 15/07/2027').getByRole('button', { name: 'Criar feriado da cidade' }));
    const formulario = within(await screen.findByRole('dialog', { name: 'Novo feriado da cidade' }));
    expect(formulario.getByRole('radio', { name: /Fixo/ })).toBeChecked();
    expect(formulario.getByLabelText('Dia *')).toHaveValue(15);
    expect(formulario.getByRole('combobox')).toHaveTextContent('Julho');
  });

  it('clique numa folga: Editar e Remover; Remover pede confirmação com o botão vermelho', async () => {
    abrir();
    fireEvent.click(await diaDoCalendario(/30 de abril de 2027, Folga da equipe/));
    const acoes = acoesDoDia('Folga da equipe');
    expect(acoes.getAllByRole('button').map((b) => b.textContent)).toEqual(['Editar', 'Remover']);
    fireEvent.click(acoes.getByRole('button', { name: 'Remover' }));
    const confirmacao = within(await screen.findByRole('alertdialog', { name: 'Remover Folga da equipe?' }));
    expect(gravacoes('delete')).toHaveLength(0);
    const remover = confirmacao.getByRole('button', { name: 'Remover' });
    expect(remover).toHaveClass('bg-destructive');
    expect(remover).not.toHaveClass('bg-primary');
    fireEvent.click(remover);
    await waitFor(() => expect(gravacoes('delete')).toHaveLength(1));
    expect(chamadasDe(gravacoes('delete')[0], 'eq')).toEqual([['id', 'fol']]);
  });

  it('Editar abre o formulário da folga', async () => {
    abrir();
    fireEvent.click(await diaDoCalendario(/30 de abril de 2027, Folga da equipe/));
    fireEvent.click(acoesDoDia('Folga da equipe').getByRole('button', { name: 'Editar' }));
    const formulario = within(await screen.findByRole('dialog', { name: 'Editar Feriado' }));
    expect(formulario.getByLabelText('Nome do Feriado *')).toHaveValue('Folga da equipe');
    expect(formulario.getByLabelText('Data *')).toHaveValue('2027-04-30');
  });
});

describe('dois registros no mesmo dia', () => {
  // Folga criada no dia do Tiradentes; um avulso no dia do Finados desligado.
  const EMENDA = feriado({ id: 'eme', name: 'Emenda', holiday_type: 'one_time', specific_date: '2027-04-21', reference_year: null });
  const PONTE = feriado({ id: 'pon', name: 'Ponte', holiday_type: 'one_time', specific_date: '2027-11-02', reference_year: null });

  beforeEach(() => {
    supabaseFalso.responder('company_holidays', (consulta) => {
      if (temChamada(consulta, 'update') || temChamada(consulta, 'delete')) return { data: null };
      return { data: [...FERIADOS, EMENDA, PONTE] };
    });
  });

  const grupo = (dialogo: ReturnType<typeof acoesDoDia>, nome: string) => within(dialogo.getByRole('group', { name: nome }));

  it('o dia mostra os dois nomes; as ações vêm agrupadas por registro', async () => {
    abrir();
    const tiradentes = await diaDoCalendario(/^quarta, 21 de abril de 2027, Tiradentes, feriado nacional; Emenda, folga ou feriado da cidade$/);
    act(() => tiradentes.focus());
    expect(await screen.findByRole('tooltip')).toHaveTextContent('TiradentesEmenda');
    fireEvent.click(tiradentes);
    const acoes = acoesDoDia('quarta, 21/04/2027');
    expect(grupo(acoes, 'Tiradentes').getAllByRole('button').map((b) => b.textContent)).toEqual(['Trocar o dia', 'Desligar']);
    expect(grupo(acoes, 'Emenda').getAllByRole('button').map((b) => b.textContent)).toEqual(['Editar', 'Remover']);
    expect(acoes.queryByRole('button', { name: 'Criar folga' })).toBeNull();
  });

  it('a folga que divide o dia com o nacional continua removível', async () => {
    abrir();
    fireEvent.click(await diaDoCalendario(/21 de abril de 2027, Tiradentes, feriado nacional; Emenda/));
    fireEvent.click(grupo(acoesDoDia('quarta, 21/04/2027'), 'Emenda').getByRole('button', { name: 'Remover' }));
    fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Remover Emenda?' })).getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(gravacoes('delete')).toHaveLength(1));
    expect(chamadasDe(gravacoes('delete')[0], 'eq')).toEqual([['id', 'eme']]);
  });

  it('o nacional desligado que divide o dia com um avulso continua com Ligar', async () => {
    abrir();
    fireEvent.click(await diaDoCalendario(/2 de novembro de 2027, Ponte, folga ou feriado da cidade; Finados, feriado nacional desligado$/));
    const acoes = acoesDoDia('terça, 02/11/2027');
    expect(grupo(acoes, 'Finados').getAllByRole('button').map((b) => b.textContent)).toEqual(['Trocar o dia', 'Ligar']);
    fireEvent.click(grupo(acoes, 'Finados').getByRole('button', { name: 'Ligar' }));
    await waitFor(() => expect(gravacoes('update')).toHaveLength(1));
    expect(chamadasDe(gravacoes('update')[0], 'update')).toEqual([[{ is_active: true }]]);
    expect(chamadasDe(gravacoes('update')[0], 'eq')).toEqual([['id', 'fin']]);
  });
});

describe('tooltip e teclado', () => {
  it('o foco num feriado mostra o tooltip com o nome', async () => {
    abrir();
    const tiradentes = await diaDoCalendario(/21 de abril de 2027, Tiradentes/);
    act(() => tiradentes.focus());
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Tiradentes');
  });

  it('setas andam entre os dias e entre os meses; Esc fecha as ações e devolve o foco ao dia', async () => {
    abrir();
    const hoje = await diaDoCalendario(/^quinta, 15 de julho de 2027/);
    act(() => hoje.focus());
    fireEvent.keyDown(hoje, { key: 'ArrowRight' });
    expect(document.activeElement).toHaveAccessibleName(/^sexta, 16 de julho de 2027/);
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(document.activeElement).toHaveAccessibleName(/^sexta, 23 de julho de 2027/);
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(document.activeElement).toHaveAccessibleName(/^sexta, 6 de agosto de 2027/);
    expect(document.activeElement).toHaveAttribute('tabindex', '0');
    expect(hoje).toHaveAttribute('tabindex', '-1');

    const dia = document.activeElement as HTMLElement;
    fireEvent.click(dia);
    expect(screen.getByRole('dialog', { name: 'sexta, 06/08/2027' })).toBeInTheDocument();
    expect(dia).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(dia));
  });
});

describe('só o calendário (a Lista saiu em 02/12/2026)', () => {
  it('não há o controle "Calendário | Lista" nem a tabela', async () => {
    abrir();
    await screen.findByRole('grid', { name: 'Janeiro de 2027' });
    expect(screen.queryByRole('radio', { name: 'Calendário' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Lista' })).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('o endereço antigo com ?visao=lista abre o calendário', async () => {
    abrir('/configuracoes/feriados?visao=lista');
    expect(await screen.findByRole('grid', { name: 'Janeiro de 2027' })).toBeInTheDocument();
    expect(screen.getAllByRole('grid')).toHaveLength(12);
    expect(screen.queryByRole('table')).toBeNull();
  });
});
