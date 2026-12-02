import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { todayLocalDateString } from '@/lib/formatters';

/**
 * Victor, 02/12/2026: o Financeiro tem um Salvar só, no cabeçalho do primeiro cartão da coluna da
 * direita ("Meta de projeto"). Ele grava o que mudou: a política de preço vira versão (ADR-0036)
 * só quando um percentual dela mudou, e as metas do portfólio gravam sem versão. Se uma parte
 * falha, a outra grava e a que falhou continua alterada. "Versões (N)" fica no cabeçalho da
 * política de preço.
 */

// O Select do Radix mede o próprio tamanho; o jsdom não tem ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

// Mesmo objeto a cada render, como o React Query entrega.
const { politica, historico, metas } = vi.hoisted(() => {
  const politica = {
    id: 'v3',
    tenant_id: 't',
    effective_from: '2026-12-01',
    admin_expenses_percent: 10,
    taxes_percent: 8,
    commission_percent: 5,
    net_margin_percent: 15,
    gross_margin_target_percent: 35,
    created_at: '2026-12-01T12:00:00Z',
    created_by: null,
  };
  return {
    politica,
    historico: [politica, { ...politica, id: 'v2', effective_from: '2026-06-01' }, { ...politica, id: 'v1', effective_from: '2026-01-01' }],
    metas: { year: new Date().getFullYear(), revenueTarget: 1_000_000, grossMarginTargetPercent: 30 },
  };
});

const salvarPolitica = vi.fn(async (dados: unknown) => ({ ...politica, ...(dados as object) }));
const salvarMetas = vi.fn(async (_metas: unknown) => undefined);
const salvarValidade = vi.fn(async (_dias: number) => undefined);

vi.mock('@/hooks/useFinancialSettings', () => ({
  useFinancialSettings: () => ({ data: politica, isLoading: false }),
  useFinancialSettingsHistory: () => ({ data: historico }),
  useSaveFinancialSettings: () => ({ mutateAsync: salvarPolitica, isPending: false }),
}));
vi.mock('@/hooks/usePortfolioGoals', () => ({
  usePortfolioGoals: () => ({ data: metas, isLoading: false }),
  useAnosDasMetas: () => ({ data: { primeiro: new Date().getFullYear() - 1, ultimo: new Date().getFullYear() } }),
  useSavePortfolioGoals: () => ({ mutateAsync: salvarMetas, isPending: false }),
}));
vi.mock('@/hooks/useEstadoDoOrcamento', () => ({
  useValidadePadrao: () => ({ data: 15, isLoading: false }),
  useGravarValidadePadrao: () => ({ mutateAsync: salvarValidade, isPending: false }),
}));
// O AppLayout de verdade traz menu, sino e sessão; aqui basta o provedor das ações e a reserva.
vi.mock('@/components/layout/AppLayout', async () => {
  const { ProvedorDasAcoesDaPagina, ReservaDasAcoes } = await import('@/components/layout/AcoesDaPagina');
  return {
    AppLayout: ({ children }: { children: ReactNode }) => (
      <ProvedorDasAcoesDaPagina>
        <ReservaDasAcoes />
        {children}
      </ProvedorDasAcoesDaPagina>
    ),
  };
});

import AdminFinanceiro from '@/pages/AdminFinanceiro';

function abrir() {
  return render(
    <MemoryRouter initialEntries={['/configuracoes/financeiro']}>
      <AdminFinanceiro />
    </MemoryRouter>,
  );
}

const salvar = () => screen.getByRole('button', { name: 'Salvar' });
const cabecalhoDo = (titulo: string) => within(screen.getByRole('heading', { name: titulo }).parentElement as HTMLElement);
const mudar = (rotulo: string, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
const clicarEmSalvar = () => act(async () => fireEvent.click(salvar()));

beforeEach(() => {
  salvarPolitica.mockReset();
  salvarPolitica.mockImplementation(async (dados: unknown) => ({ ...politica, ...(dados as object) }));
  salvarMetas.mockReset();
  salvarMetas.mockImplementation(async () => undefined);
  salvarValidade.mockReset();
  salvarValidade.mockImplementation(async () => undefined);
});

describe('Financeiro: um Salvar só', () => {
  it('um único "Salvar" na tela, desativado sem alteração e sem vigência', () => {
    abrir();
    expect(screen.getAllByRole('button', { name: /salvar/i })).toHaveLength(1);
    expect(salvar()).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Descartar' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Vale a partir de')).not.toBeInTheDocument();
  });

  it('o Salvar fica fora dos cartões, numa linha acima das duas colunas', () => {
    abrir();
    const encaixe = document.querySelector('[data-acoes-da-pagina="encaixe"]') as HTMLElement;
    expect(within(encaixe).getByRole('button', { name: 'Salvar' })).toBeInTheDocument();
    expect(cabecalhoDo('Meta de projeto').queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument();
    expect(cabecalhoDo('Política de preço').queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument();
    // A linha do Salvar vem antes da grade: as duas colunas começam abaixo dela.
    expect(encaixe.nextElementSibling).toHaveTextContent('Política de preço');
    expect(encaixe.nextElementSibling).toHaveTextContent('Meta de projeto');
    expect(document.querySelector('[data-acoes-da-pagina="reserva"]')).toBeEmptyDOMElement();
  });

  it('"Versões (3)" fica no cabeçalho da política de preço e abre o histórico', async () => {
    abrir();
    const versoes = cabecalhoDo('Política de preço').getByRole('button', { name: 'Versões (3)' });
    expect(cabecalhoDo('Política de preço').getByText('01/12/2026')).toBeInTheDocument();
    await act(async () => fireEvent.click(versoes));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Versões do financeiro');
  });

  it('mudar só a meta do portfólio grava a meta e não cria versão da política', async () => {
    abrir();
    mudar('Margem bruta do portfólio', '40');
    expect(salvar()).toBeEnabled();
    expect(screen.queryByLabelText('Vale a partir de')).not.toBeInTheDocument();
    await clicarEmSalvar();
    await waitFor(() => expect(salvarMetas).toHaveBeenCalledWith({ year: metas.year, revenueTarget: 1_000_000, grossMarginTargetPercent: 40 }));
    expect(salvarPolitica).not.toHaveBeenCalled();
  });

  it('ano das metas no SeletorDeAno: do primeiro ano com meta ao atual + 3; travado com alteração pendente (US-0081)', () => {
    abrir();
    const ano = new Date().getFullYear();
    const seletor = () => screen.getByRole('combobox', { name: 'Ano das metas' });
    expect(seletor()).toHaveTextContent(String(ano));
    fireEvent.keyDown(seletor(), { key: 'Enter' });
    const anos = within(screen.getByRole('listbox'));
    expect(anos.getAllByRole('option').map((o) => o.textContent)).toEqual([ano + 3, ano + 2, ano + 1, ano, ano - 1].map(String));
    fireEvent.click(anos.getByRole('option', { name: String(ano + 2) }));
    expect(screen.getByText(`Receita de ${ano + 2}`)).toBeInTheDocument();
    mudar('Margem bruta do portfólio', '40');
    expect(seletor()).toBeDisabled();
  });

  it('mudar a comissão mostra "Vale a partir de" (hoje) e grava a versão na data escolhida', async () => {
    abrir();
    mudar('Comissão máxima', '7');
    const vigencia = screen.getByLabelText('Vale a partir de');
    expect(vigencia).toHaveValue(todayLocalDateString());
    expect(within(document.querySelector('[data-acoes-da-pagina="encaixe"]') as HTMLElement).getByLabelText('Vale a partir de')).toBe(vigencia);
    fireEvent.change(vigencia, { target: { value: '2027-01-01' } });
    await clicarEmSalvar();
    await waitFor(() =>
      expect(salvarPolitica).toHaveBeenCalledWith({
        admin_expenses_percent: 10,
        taxes_percent: 8,
        commission_percent: 7,
        net_margin_percent: 15,
        gross_margin_target_percent: 35,
        effective_from: '2027-01-01',
      }),
    );
    expect(salvarMetas).not.toHaveBeenCalled();
    await waitFor(() => expect(salvar()).toBeDisabled());
    expect(screen.queryByLabelText('Vale a partir de')).not.toBeInTheDocument();
  });

  it('mudar a margem bruta mínima por projeto também gera versão da política', async () => {
    abrir();
    mudar('Margem bruta mínima por projeto', '38');
    expect(screen.getByLabelText('Vale a partir de')).toBeInTheDocument();
    await clicarEmSalvar();
    await waitFor(() =>
      expect(salvarPolitica).toHaveBeenCalledWith(
        expect.objectContaining({ gross_margin_target_percent: 38, effective_from: todayLocalDateString() }),
      ),
    );
    expect(salvarMetas).not.toHaveBeenCalled();
  });

  it('redigitar o valor gravado não é alteração', () => {
    abrir();
    mudar('Comissão máxima', '7');
    mudar('Comissão máxima', '5');
    expect(salvar()).toBeDisabled();
    expect(screen.queryByLabelText('Vale a partir de')).not.toBeInTheDocument();
  });

  it('mudar as duas partes grava as duas', async () => {
    abrir();
    mudar('Despesas administrativas', '12');
    mudar('Margem bruta do portfólio', '41');
    await clicarEmSalvar();
    await waitFor(() => expect(salvarPolitica).toHaveBeenCalledWith(expect.objectContaining({ admin_expenses_percent: 12 })));
    expect(salvarMetas).toHaveBeenCalledWith(expect.objectContaining({ grossMarginTargetPercent: 41 }));
  });

  it('falha da política: as metas gravam e a política continua alterada', async () => {
    salvarPolitica.mockRejectedValueOnce(new Error('RLS'));
    abrir();
    mudar('Comissão máxima', '7');
    mudar('Margem bruta do portfólio', '41');
    await clicarEmSalvar();
    await waitFor(() => expect(salvarMetas).toHaveBeenCalledTimes(1));
    expect(salvarPolitica).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Comissão máxima')).toHaveValue(7);
    expect(screen.getByLabelText('Vale a partir de')).toBeInTheDocument();
    expect(salvar()).toBeEnabled();
  });

  it('falha das metas: a política grava e as metas continuam alteradas', async () => {
    salvarMetas.mockRejectedValueOnce(new Error('RLS'));
    abrir();
    mudar('Comissão máxima', '7');
    mudar('Margem bruta do portfólio', '41');
    await clicarEmSalvar();
    await waitFor(() => expect(salvarPolitica).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByLabelText('Vale a partir de')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Margem bruta do portfólio')).toHaveValue('41');
    expect(salvar()).toBeEnabled();
  });

  it('Descartar volta tudo ao gravado', () => {
    abrir();
    mudar('Comissão máxima', '7');
    mudar('Margem bruta do portfólio', '41');
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(screen.getByLabelText('Comissão máxima')).toHaveValue(5);
    expect(screen.getByLabelText('Margem bruta do portfólio')).toHaveValue('30');
    expect(salvar()).toBeDisabled();
    expect(screen.queryByLabelText('Vale a partir de')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Descartar' })).not.toBeInTheDocument();
  });
});

describe('Financeiro: validade padrão do orçamento (US-0058) no Salvar da tela', () => {
  it('fica na coluna da direita, sem botão próprio', () => {
    abrir();
    expect(screen.getByLabelText('Dias depois do envio')).toHaveValue(15);
    expect(cabecalhoDo('Validade do orçamento').queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /salvar/i })).toHaveLength(1);
  });

  it('mudar só a validade grava a validade, sem versão da política nem metas', async () => {
    abrir();
    mudar('Dias depois do envio', '30');
    expect(salvar()).toBeEnabled();
    expect(screen.queryByLabelText('Vale a partir de')).not.toBeInTheDocument();
    await clicarEmSalvar();
    await waitFor(() => expect(salvarValidade).toHaveBeenCalledWith(30));
    expect(salvarPolitica).not.toHaveBeenCalled();
    expect(salvarMetas).not.toHaveBeenCalled();
  });

  it('validade fora de 1 a 365 trava o Salvar da tela', () => {
    abrir();
    mudar('Dias depois do envio', '0');
    expect(salvar()).toBeDisabled();
    mudar('Dias depois do envio', '400');
    expect(salvar()).toBeDisabled();
    mudar('Dias depois do envio', '20');
    expect(salvar()).toBeEnabled();
  });

  it('Descartar volta a validade ao gravado', () => {
    abrir();
    mudar('Dias depois do envio', '30');
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(screen.getByLabelText('Dias depois do envio')).toHaveValue(15);
    expect(salvar()).toBeDisabled();
  });
});
