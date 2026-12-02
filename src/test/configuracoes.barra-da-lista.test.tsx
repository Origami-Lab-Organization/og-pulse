import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ALVO_DAS_ACOES_ID, ProvedorDasAcoesDaPagina, ReservaDasAcoes } from '@/components/layout/AcoesDaPagina';
import type { Service } from '@/types/service';
import type { ServiceLine } from '@/types/serviceLine';
import type { CostCenter } from '@/types/costCenter';

/**
 * Padrão de busca, filtros e toggles (Victor, 02/12/2026) nas telas de Configurações: o topo fica
 * só com título e ações, as abas em linha própria e busca, filtros e toggles na barra da lista.
 */

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));

const dados = vi.hoisted(() => {
  const consulta = <T,>(data: T) => ({ data, isLoading: false, isError: false, refetch: () => undefined });
  const mutacao = () => ({ mutate: () => undefined, mutateAsync: async () => undefined, isPending: false });
  return {
    consulta,
    mutacao,
    linhas: [{ id: 'proj', name: 'Projetos', icone: 'maleta', isActive: true }] as unknown as ServiceLine[],
    servicos: [
      { id: 's1', name: 'Sprint 0', serviceLineId: 'proj', desativado: false, isActive: true, costCenterId: null },
      { id: 's2', name: 'Discovery', serviceLineId: 'proj', desativado: false, isActive: true, costCenterId: null },
    ] as unknown as Service[],
    centros: [
      { id: 'c1', name: 'Projetos', is_active: true },
      { id: 'c2', name: 'Antigo', is_active: false },
    ] as unknown as CostCenter[],
  };
});
vi.mock('@/hooks/useServiceLines', () => ({
  useServiceLines: () => dados.consulta(dados.linhas),
  useCreateServiceLine: dados.mutacao,
  useUpdateServiceLine: dados.mutacao,
  useToggleServiceLineActive: dados.mutacao,
}));
vi.mock('@/hooks/useServices', () => ({
  useServices: () => dados.consulta(dados.servicos),
  useProjetosPorServico: () => dados.consulta({}),
  useDeleteService: dados.mutacao,
  useToggleServiceActive: dados.mutacao,
}));
vi.mock('@/hooks/useServiceRevenueModels', () => ({ useServiceRevenueModels: () => dados.consulta([]) }));

vi.mock('@/hooks/useCostCenters', () => ({
  useCostCenters: () => dados.consulta(dados.centros),
  useCreateCostCenter: dados.mutacao,
  useUpdateCostCenter: dados.mutacao,
  useSetCostCenterActive: dados.mutacao,
  useUsoDosCentros: () => dados.consulta({}),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ can: () => true, user: { id: 'eu' } }) }));

vi.mock('@/hooks/useImpostos', () => ({
  useGuiasDoDas: () => dados.consulta([]),
  usePrimeiroAnoDoDas: () => dados.consulta(2025),
  useAbrirPdfDoDas: () => () => undefined,
}));

vi.mock('@/components/services/ServiceSheet', () => ({ ServiceSheet: () => null }));
vi.mock('@/components/services/ServiceLineFormDialog', () => ({ ServiceLineFormDialog: () => null }));
vi.mock('@/components/settings/CostCenterFormDialog', () => ({ CostCenterFormDialog: () => null }));

import Services from '@/pages/Services';
import { CostCentersSettings } from '@/components/settings/CostCentersSettings';
import { GuiasDoDas } from '@/components/financeiro/GuiasDoDas';

function comBarra(ui: ReactNode) {
  return render(
    <MemoryRouter>
      <div id={ALVO_DAS_ACOES_ID} data-testid="barra" />
      {ui}
    </MemoryRouter>,
  );
}
const barra = () => within(screen.getByTestId('barra'));

/** Com o provedor do `AppLayout`: as ações vão ao encaixe da primeira linha da tela (02/12/2026). */
function comProvedor(ui: ReactNode) {
  return render(
    <MemoryRouter>
      <ProvedorDasAcoesDaPagina>
        <ReservaDasAcoes />
        {ui}
      </ProvedorDasAcoesDaPagina>
    </MemoryRouter>,
  );
}
const reserva = () => document.querySelector('[data-acoes-da-pagina="reserva"]');

describe('Serviços', () => {
  it('a busca sai da linha das abas e vai para a barra logo abaixo; "+ Linha" fica no fim das abas', () => {
    comBarra(<Services />);
    const abas = screen.getByRole('tablist', { name: 'Linhas de serviço' });
    const linhaDasAbas = abas.parentElement as HTMLElement;
    const busca = screen.getByRole('searchbox', { name: 'Buscar serviço ou modelo de receita' });
    expect(within(linhaDasAbas).queryByRole('searchbox')).toBeNull();
    expect(within(linhaDasAbas).getByRole('button', { name: 'Linha' })).toBeInTheDocument();
    expect(linhaDasAbas.nextElementSibling).toContainElement(busca);
    expect(busca).toHaveClass('h-9');
    expect(barra().queryByRole('searchbox')).toBeNull();
  });

  it('"+ Novo serviço" vai à direita da linha das abas, depois do "+ Linha"', () => {
    comProvedor(<Services />);
    const linhaDasAbas = screen.getByRole('tablist', { name: 'Linhas de serviço' }).parentElement as HTMLElement;
    const novo = screen.getByRole('button', { name: 'Novo serviço' });
    expect(linhaDasAbas).toContainElement(novo);
    const linha = within(linhaDasAbas).getByRole('button', { name: 'Linha' });
    expect(linha.compareDocumentPosition(novo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(reserva()).toBeEmptyDOMElement();
  });

  it('a busca filtra a lista da aba, e Esc limpa', () => {
    comBarra(<Services />);
    const busca = screen.getByRole('searchbox', { name: 'Buscar serviço ou modelo de receita' });
    fireEvent.change(busca, { target: { value: 'sprint' } });
    expect(screen.getByText('Sprint 0')).toBeInTheDocument();
    expect(screen.queryByText('Discovery')).toBeNull();
    fireEvent.keyDown(busca, { key: 'Escape' });
    expect(screen.getByText('Discovery')).toBeInTheDocument();
  });
});

describe('Centros de custo', () => {
  it('o "Inativos" sai do topo e fica na barra da lista', () => {
    comBarra(<CostCentersSettings />);
    expect(barra().queryByRole('switch')).toBeNull();
    expect(barra().getByRole('button', { name: 'Novo centro de custo' })).toBeInTheDocument();
    const inativos = screen.getByRole('switch', { name: 'Inativos (1)' });
    expect(screen.queryByText('Antigo')).toBeNull();
    fireEvent.click(inativos);
    expect(screen.getByText('Antigo')).toBeInTheDocument();
  });
});

describe('Centros de custo, com o provedor', () => {
  it('com inativos, a primeira linha é a barra da lista, e o "+ Novo" vai à direita dela', () => {
    comProvedor(<CostCentersSettings />);
    const novo = screen.getByRole('button', { name: 'Novo centro de custo' });
    expect(screen.getByRole('switch', { name: 'Inativos (1)' }).closest('div.flex-wrap')).toContainElement(novo);
    expect(screen.getByRole('heading', { name: 'Centros de custo' }).parentElement).not.toContainElement(novo);
    expect(document.querySelectorAll(`#${ALVO_DAS_ACOES_ID}`)).toHaveLength(1);
    expect(reserva()).toBeEmptyDOMElement();
  });
});

describe('Guias do DAS', () => {
  it('o ano sai do cabeçalho do cartão e vai para a barra da lista, na altura dos filtros', () => {
    render(<GuiasDoDas podeEditar={false} onEditar={() => undefined} />);
    const titulo = screen.getByRole('heading', { name: 'Guias do DAS' });
    const ano = screen.getByRole('combobox', { name: 'Ano' });
    expect(titulo.parentElement).not.toContainElement(ano);
    expect(ano).toHaveClass('h-9');
  });
});
