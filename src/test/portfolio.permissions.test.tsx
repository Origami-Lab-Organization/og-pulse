import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Portfolio from '@/pages/Portfolio';
import type { PortfolioScope } from '@/types/portfolio';

const authState = vi.hoisted(() => ({
  employee: {
    id: 'manager-1',
    tenant_id: 'tenant-1',
    isAdmin: false,
    is_gerente: true,
  } as {
    id: string;
    tenant_id: string;
    isAdmin: boolean;
    is_gerente: boolean;
  },
}));

const portfolioState = vi.hoisted(() => ({
  lastFilters: undefined as undefined | {
    clientId?: string;
    servicos?: string[];
    managerId?: string;
  },
}));

// Gerente e admin leem o portfólio inteiro e o financeiro (US-0089: a tela segue as capacidades).
const podeTudo = () => true;
// Quem cancelou, na aba Cancelados (US-0095), vem do diretório.
vi.mock('@/hooks/useEmployeeDirectory', () => ({ useEmployeeDirectoryMap: () => ({ byId: new Map(), isLoading: false }) }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ employee: authState.employee, can: podeTudo }),
}));

vi.mock('@/contexts/HideValuesContext', () => ({
  useHideValuesPreference: () => [false, vi.fn()],
}));

vi.mock('@/components/layout/AppLayout', () => ({
  AppLayout: ({ children, actions }: { children: ReactNode; actions?: ReactNode }) => (
    <div>
      <div>{actions}</div>
      {children}
    </div>
  ),
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TooltipProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/portfolio/PortfolioKPIBar', () => ({
  PortfolioKPIBar: () => <div data-testid="kpi-bar" />,
}));

vi.mock('@/components/portfolio/PortfolioKanbanBoard', () => ({
  PortfolioKanbanBoard: () => <div data-testid="kanban-board" />,
}));

vi.mock('@/hooks/usePortfolioProjects', () => ({
  usePortfolioProjects: (_search: string, filters: typeof portfolioState.lastFilters) => {
    portfolioState.lastFilters = filters;
    return {
      isLoading: false,
      data: [
        {
          id: 'project-1',
          name: 'Projeto Alpha',
          manager_id: 'manager-1',
          total_value: 0,
          start_date: '2026-01-01',
          end_date: null,
          is_continuous: false,
          portfolio_stage: 'planning',
          prospect_id: null,
          installments: [],
        },
      ],
    };
  },
}));

// US-0035 (27/11/2026): o filtro de gerente deu lugar ao alcance "Meus projetos | Todos".
// O GP abre em "Meus projetos" (managerId = o próprio id); o admin, em "Todos"; os dois trocam.
vi.mock('@/components/portfolio/PortfolioFilters', () => ({
  PortfolioFilters: ({
    scope,
    onScopeChange,
  }: {
    scope: PortfolioScope;
    onScopeChange: (value: PortfolioScope) => void;
  }) => (
    <div>
      <span data-testid="scope">{scope}</span>
      <button onClick={() => onScopeChange('all')}>Todos</button>
    </div>
  ),
}));

// A página passou a ler catálogo, metas, previsões e prontidão do planejamento (US-0034,
// US-0039, US-0048). São leituras do banco, fora do que este teste cobre: ficam inertes.
// A linha de base (US-0094) tem testes próprios; aqui nenhum projeto a tem.
vi.mock('@/hooks/useLinhaDeBase', () => ({ useProjetosComLinhaDeBase: () => ({ data: new Set<string>() }) }));

vi.mock('@/hooks/useRegrasDeRenovacao', () => ({ usePrazoDaRenovacao: () => ({ prazoDe: () => 45, carregando: false }) }));
vi.mock('@/hooks/useCatalogoDosProjetos', () => ({
  useCatalogoDosProjetos: () => ({ services: [], lines: [], linhaEServico: () => null }),
}));

// Decisões de renovação e entregáveis do quadro (US-0043): leitura do banco, inerte aqui.
vi.mock('@/hooks/useEncerramento', () => ({
  useEncerramentosDoPortfolio: () => ({ data: new Map() }),
}));

vi.mock('@/hooks/usePortfolioGoals', () => ({
  usePortfolioGoals: () => ({ data: null }),
}));

vi.mock('@/hooks/usePortfolioForecasts', () => ({
  usePortfolioForecasts: () => ({ byProject: new Map(), isLoading: false }),
}));

vi.mock('@/hooks/useProjectPlanning', () => ({
  usePlanningReadiness: () => ({ data: undefined }),
}));

describe('Portfolio PM permissions', () => {
  beforeEach(() => {
    portfolioState.lastFilters = undefined;
    authState.employee = {
      id: 'manager-1',
      tenant_id: 'tenant-1',
      isAdmin: false,
      is_gerente: true,
    };
  });

  it('GP abre em Meus projetos: filtra pelos proprios projetos', async () => {
    render(<Portfolio />);

    await waitFor(() => {
      expect(portfolioState.lastFilters?.managerId).toBe('manager-1');
    });
    expect(screen.getByTestId('scope')).toHaveTextContent('mine');
  });

  it('GP pode trocar para Todos e ver todos os projetos', async () => {
    render(<Portfolio />);

    await waitFor(() => {
      expect(portfolioState.lastFilters?.managerId).toBe('manager-1');
    });

    fireEvent.click(screen.getByText('Todos'));

    await waitFor(() => {
      expect(portfolioState.lastFilters?.managerId).toBe('');
    });
    expect(screen.getByTestId('scope')).toHaveTextContent('all');
  });

  it('admin abre em Todos, sem filtro de gerente', async () => {
    authState.employee = {
      id: 'admin-1',
      tenant_id: 'tenant-1',
      isAdmin: true,
      is_gerente: true,
    };

    render(<Portfolio />);

    await waitFor(() => {
      expect(portfolioState.lastFilters?.managerId).toBe('');
    });
    expect(screen.getByTestId('scope')).toHaveTextContent('all');
  });
});
