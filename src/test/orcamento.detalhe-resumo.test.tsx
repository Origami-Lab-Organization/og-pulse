import type { ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { BudgetWithDetails } from '@/types/budget';
import type { ComissaoPagaDB } from '@/types/custosDoOrcamento';

/**
 * A página do orçamento não pode mostrar dois "Valor Final" diferentes (decisão do Victor,
 * 02/12/2026): o do cartão de cima é o `final_total` gravado, e o do Resumo Financeiro sai da mesma
 * regra do formulário, com as comissões pagas.
 */

const { orcamento, comissoes } = vi.hoisted(() => {
  const orcamento = {
    id: 'b1', tenant_id: 't1', budget_number: 'ORC-1', title: 'Squad', status: 'draft', valid_until: null, client_id: null,
    lead_name: 'Bry', lead_contact: null, start_date: '2026-12-01', duration_months: 1,
    admin_expenses_percent: 12, taxes_percent: 14, commission_percent: 5, net_margin_percent: 20, discount_value: 0,
    // Custo R$ 100.000 + comissão paga de R$ 5.000 em valor, com 51%: R$ 105.000 ÷ 0,49.
    subtotal: 100_000, total_with_fees: 105_000 / 0.49, final_total: 105_000 / 0.49,
    is_recurring: false, billing_type: 'fixed_scope', project_start_date: null, notes: null, created_by: null, created_at: '', updated_at: '',
    is_template: false, template_for_service_id: null,
    roles: [{ id: 'r1', budget_id: 'b1', role_rate_id: null, role_name: 'Dev', seniority: 'pleno', hourly_rate: 100, created_at: '', months: [{ id: 'm1', budget_role_id: 'r1', month_number: 1, hours: 1000 }] }],
    materials: [], suppliers: [],
  };
  const comissoes = [{ id: 'c1', budget_id: 'b1', beneficiario: 'parceiro', empresa_id: 'pin', employee_id: null, forma: 'valor', percentual: null, valor: 5000, created_at: '' }];
  return { orcamento, comissoes };
});

vi.mock('@/hooks/useBudgets', () => ({ useBudget: () => ({ data: orcamento as unknown as BudgetWithDetails, isLoading: false }) }));
vi.mock('@/hooks/useComissoesPagas', () => ({ useComissoesGravadas: () => ({ data: comissoes as unknown as ComissaoPagaDB[], isLoading: false }) }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@/components/budgets/AcoesDoOrcamento', () => ({ AcoesDoOrcamento: () => null }));
vi.mock('@/components/budgets/PercentualDoOrcamento', () => ({ PercentualNoDetalhe: () => null }));
vi.mock('@/components/budgets/CobrancaPorHora', () => ({ CobrancaPorHoraNoDetalhe: () => null }));
vi.mock('@/components/budgets/ComissaoPorIndicacao', () => ({ IndicacaoNoDetalhe: () => null }));
vi.mock('@/components/budgets/ComissoesPagas', () => ({ ComissoesPagasNoDetalhe: () => null }));
vi.mock('@/components/budgets/BudgetHoursChart', () => ({ BudgetHoursChart: () => null }));
vi.mock('@/components/budgets/BudgetCostBreakdownChart', () => ({ BudgetCostBreakdownChart: () => null }));
vi.mock('@/components/budgets/BudgetVersionsSection', () => ({ BudgetVersionsSection: () => null }));

import BudgetDetail from '@/pages/BudgetDetail';

describe('página do orçamento: um Valor Final só', () => {
  it('o Resumo Financeiro mostra o mesmo Valor Final do cartão, com as comissões pagas no custo', () => {
    render(
      <MemoryRouter initialEntries={['/budgets/b1']}>
        <Routes>
          <Route path="/budgets/:id" element={<BudgetDetail />} />
        </Routes>
      </MemoryRouter>,
    );
    const valores = screen.getAllByText('Valor Final').map((rotulo) => within(rotulo.parentElement as HTMLElement).getByText(/R\$/).textContent);
    expect(valores).toHaveLength(2);
    expect(valores[0]).toBe(valores[1]);
    expect(valores[0]).toMatch(/214\.285,71/);
    // A lista das comissões (ComissoesPagasNoDetalhe) está desligada aqui: esta é a linha do custo.
    expect(screen.getByText('Comissões pagas')).toBeInTheDocument();
  });
});
