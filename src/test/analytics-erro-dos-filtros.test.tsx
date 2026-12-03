import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

const filtros = vi.hoisted(() => ({ resultado: { data: undefined as unknown, error: null as unknown } }));

vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/components/layout/HideValuesToggle', () => ({ HideValuesToggle: () => null }));
vi.mock('@/contexts/HideValuesContext', () => ({ useHideValuesOnScreen: () => undefined }));
vi.mock('@/components/catalogo/FiltroDeLinhaEServico', () => ({ FiltroDeLinhaEServico: () => null }));
vi.mock('@/hooks/useCatalogoDosProjetos', () => ({ useCatalogoDosProjetos: () => ({ data: [] }) }));
vi.mock('@/hooks/useFinancialReport', () => ({ useFinancialReport: () => ({ data: undefined, isLoading: true }) }));
vi.mock('@/hooks/useCostByCostCenter', () => ({ useCostByCostCenter: () => ({ data: undefined, isLoading: true }) }));
vi.mock('@/hooks/useAnalyticsData', () => ({ useAnalyticsFilterOptions: () => filtros.resultado }));

import Analytics from '@/pages/Analytics';

describe('Análises: filtros que não carregam', () => {
  it('mostram o erro em vez de lista vazia', () => {
    filtros.resultado = { data: undefined, error: { code: '22P02', message: 'invalid input value for enum project_status' } };
    render(<Analytics />);
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar os filtros. Tente de novo em instantes.');
  });

  it('sem erro, nada de alerta', () => {
    filtros.resultado = { data: { clients: [], managers: [], projects: [] }, error: null };
    render(<Analytics />);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
