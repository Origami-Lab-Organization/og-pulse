import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * US-0087 (Victor Couto, 02/12/2026) — na aba Financeiro, o financeiro (`financeiro:editar` +
 * `conciliacao:receber`) registra NF emitida e recebimento da parcela em qualquer projeto, sem gerir
 * o projeto: não cria, não gera, não apaga e não muda valor nem vencimento.
 */

const mutate = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useProjects', () => ({
  useUpdateInstallment: () => ({ mutate, isPending: false }),
  useCreateInstallment: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteInstallment: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('@/components/projects/detail/financial/GenerateInstallmentsWizard', () => ({ GenerateInstallmentsWizard: () => null }));

import { FinanceInstallmentsTable } from '@/components/projects/detail/financial/FinanceInstallmentsTable';
import type { ProjectWithRelations } from '@/types/project';

const parcela = (n: number, status: string, due_date: string) => ({
  id: `i${n}`, project_id: 'p1', installment_number: n, value: 1000, due_date, status,
  invoice_number: status === 'pending' ? null : `NF-${n}`, invoice_date: null, payment_date: null, notes: null,
});

const projeto = {
  id: 'p1',
  portfolio_stage: 'value_delivery',
  installments: [parcela(1, 'pending', '2099-01-10'), parcela(2, 'invoiced', '2099-02-10')],
} as unknown as ProjectWithRelations;

describe('parcelas pelo financeiro, sem gerir o projeto', () => {
  beforeEach(() => mutate.mockClear());

  it('vê "Marcar NF emitida" e "Registrar recebimento", mas não cria, não gera nem apaga', () => {
    render(<FinanceInstallmentsTable project={projeto} canManage={false} canRegister />);

    expect(screen.getByRole('button', { name: /Marcar NF emitida/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Registrar recebimento/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nova parcela/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gerar automaticamente/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir parcela' })).not.toBeInTheDocument();
  });

  it('registrar o recebimento grava só o status e a data (o UPDATE da parcela)', () => {
    render(<FinanceInstallmentsTable project={projeto} canManage={false} canRegister />);
    fireEvent.click(screen.getByRole('button', { name: /Registrar recebimento/ }));

    const { id, updates } = mutate.mock.calls[0][0];
    expect(id).toBe('i2');
    expect(Object.keys(updates).sort()).toEqual(['paymentDate', 'status']);
    expect(updates.status).toBe('received');
  });

  it('na edição, só NF e datas: valor e vencimento não mudam nem são enviados', () => {
    render(<FinanceInstallmentsTable project={projeto} canManage={false} canRegister />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar parcela' })[0]);

    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Nº NF'), { target: { value: 'NF-77' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    const { updates } = mutate.mock.calls[0][0];
    expect(updates).not.toHaveProperty('value');
    expect(updates).not.toHaveProperty('dueDate');
    expect(updates).toMatchObject({ invoiceNumber: 'NF-77', status: 'invoiced' });
  });

  it('quem gere o projeto continua com tudo, valor e vencimento inclusive', () => {
    render(<FinanceInstallmentsTable project={projeto} canManage />);

    expect(screen.getByRole('button', { name: /Nova parcela/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Excluir parcela' })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar parcela' })[0]);
    expect(screen.getByRole('spinbutton')).toBeInTheDocument();
  });

  it('sem nenhuma das duas, só leitura', () => {
    render(<FinanceInstallmentsTable project={projeto} canManage={false} canRegister={false} />);

    expect(screen.queryByRole('button', { name: /Marcar NF emitida|Registrar recebimento|Editar parcela/ })).not.toBeInTheDocument();
  });
});
