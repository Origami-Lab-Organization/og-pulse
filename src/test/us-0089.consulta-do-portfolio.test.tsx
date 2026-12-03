import type { ReactNode } from 'react';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePortfolioProjects, type PortfolioProject } from '@/hooks/usePortfolioProjects';
import { PortfolioTable } from '@/components/portfolio/PortfolioTable';

/**
 * US-0089 — a consulta do Portfólio: sem `financeiro:ler` não pede valor nem parcelas (nada de R$ 0
 * calculado); sem `portfolio:ler`, recorta pela equipe e preenche o GP pelo diretório. E a tabela
 * sem a coluna de valor.
 */

const chamadas = vi.hoisted(() => ({
  select: [] as string[],
  or: [] as string[],
  eq: [] as [string, unknown][],
  linhas: [] as Record<string, unknown>[],
}));

vi.mock('@/integrations/supabase/client', () => {
  const cadeia = {
    select: (colunas: string) => { chamadas.select.push(colunas); return cadeia; },
    eq: (coluna: string, valor: unknown) => { chamadas.eq.push([coluna, valor]); return cadeia; },
    neq: () => cadeia,
    in: () => cadeia,
    is: () => cadeia,
    or: (filtro: string) => { chamadas.or.push(filtro); return cadeia; },
    order: () => Promise.resolve({ data: chamadas.linhas, error: null }),
  };
  return { supabase: { from: () => cadeia } };
});
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ employee: { id: 'emp-bruno', tenant_id: 't1' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/services/projectMembershipService', () => ({ projetosDaEquipe: async () => ['p-compete'] }));
vi.mock('@/services/employeeDirectoryService', async () => {
  const real = await vi.importActual<typeof import('@/services/employeeDirectoryService')>('@/services/employeeDirectoryService');
  return {
    ...real,
    getEmployeeDirectoryMap: async () =>
      new Map([['emp-lucas', { id: 'emp-lucas', nome: 'Lucas Martins', cargo: 'GP', foto_url: null, email: 'l@e2e.test' }]]),
  };
});
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));

function embrulho() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const linha = (extra: Record<string, unknown> = {}) => ({
  id: 'p-compete', name: 'Compete Minas', manager_id: 'emp-lucas', start_date: '2026-06-01', end_date: '2027-03-31',
  is_continuous: false, portfolio_stage: 'value_delivery', prospect_id: null, service_line: null, client: null, manager: null,
  ...extra,
});

describe('usePortfolioProjects (US-0089)', () => {
  beforeEach(() => {
    chamadas.select = [];
    chamadas.or = [];
    chamadas.eq = [];
  });

  it('sem financeiro:ler e sem portfolio:ler: não pede valor nem parcelas, recorta pela equipe e traz o GP do diretório', async () => {
    chamadas.linhas = [linha()];
    const { result } = renderHook(
      () => usePortfolioProjects('', { comValores: false, equipeDe: 'emp-bruno' }),
      { wrapper: embrulho() },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(chamadas.select[0]).not.toMatch(/project_financials|project_installments/);
    expect(chamadas.or).toEqual(['manager_id.eq.emp-bruno,id.in.(p-compete)']);
    const [projeto] = result.current.data as PortfolioProject[];
    expect(projeto.total_value).toBeUndefined();
    expect(projeto.installments).toBeUndefined();
    expect(projeto.manager?.nome).toBe('Lucas Martins');
  });

  it('com financeiro:ler e portfolio:ler: o valor do contrato e as parcelas, sem recorte (nada muda)', async () => {
    chamadas.linhas = [linha({ financials: { total_value: 120000 }, installments: [], manager: { id: 'emp-lucas', nome: 'Lucas', cargo: 'GP' } })];
    const { result } = renderHook(() => usePortfolioProjects('', {}), { wrapper: embrulho() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(chamadas.select[0]).toMatch(/financials:project_financials\(total_value\)/);
    expect(chamadas.select[0]).toMatch(/installments:project_installments/);
    expect(chamadas.or).toEqual([]);
    expect((result.current.data as PortfolioProject[])[0].total_value).toBe(120000);
  });
});

describe('PortfolioTable (US-0089)', () => {
  const projeto: PortfolioProject = {
    id: 'p1', name: 'Compete Minas', manager_id: 'emp-lucas', start_date: '2026-06-01', end_date: null,
    is_continuous: false, portfolio_stage: 'value_delivery', prospect_id: null,
  };

  it('sem financeiro:ler, sem a coluna de valor nem a de recebimento', () => {
    render(<PortfolioTable projects={[projeto]} mostraValores={false} />);
    expect(screen.getByText('Compete Minas')).toBeInTheDocument();
    expect(screen.queryByText('Valor do Contrato')).not.toBeInTheDocument();
    expect(screen.queryByText('Recebimento')).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('R$');
  });

  it('com financeiro:ler, as duas colunas como antes', () => {
    render(<PortfolioTable projects={[{ ...projeto, total_value: 1000 }]} />);
    expect(screen.getByText('Valor do Contrato')).toBeInTheDocument();
    expect(screen.getByText('Recebimento')).toBeInTheDocument();
  });
});
