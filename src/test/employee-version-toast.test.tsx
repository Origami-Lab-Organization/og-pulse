import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const toast = vi.hoisted(() => vi.fn());
const update = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ employee: null }) }));
vi.mock('@/services/projectService', () => ({ projectService: { recalculateMemberCosts: vi.fn() } }));
vi.mock('@/services/employeeService', () => ({ employeeService: { update } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { useUpdateEmployee, VERSION_NOT_SAVED_TITLE, VERSION_SAVED_WITH_WARNING_TITLE } from '@/hooks/useEmployees';
import { EmployeeVersionFreezeError, EmployeeVersionNotSavedError } from '@/services/employeeVersionService';

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useUpdateEmployee(), { wrapper });
  return { result, invalidate };
}

beforeEach(() => vi.clearAllMocks());

describe('useUpdateEmployee: marco financeiro que não foi gravado', () => {
  it('mostra toast de erro com a mensagem do banco e atualiza a ficha na tela', async () => {
    update.mockRejectedValue(
      new EmployeeVersionNotSavedError({ message: "Could not find the 'nome' column" }),
    );
    const { result, invalidate } = setup();

    result.current.mutate({ id: 'emp-1', updates: {}, createNewVersion: true, effectiveFrom: '2026-09-01' });

    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast).toHaveBeenCalledWith({
      title: VERSION_NOT_SAVED_TITLE,
      description: "Could not find the 'nome' column",
      variant: 'destructive',
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['employee', 'emp-1'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['employee-versions', 'emp-1'] });
  });

  it('mantém o toast de erro de sempre quando a própria ficha falha', async () => {
    update.mockRejectedValue(new Error('sem permissão'));
    const { result, invalidate } = setup();

    result.current.mutate({ id: 'emp-1', updates: {} });

    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast).toHaveBeenCalledWith({
      title: 'Erro ao atualizar funcionário',
      description: 'sem permissão',
      variant: 'destructive',
    });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('não anuncia marco criado quando ele não foi gravado', async () => {
    update.mockRejectedValue(new EmployeeVersionNotSavedError(new Error('x')));
    const { result } = setup();

    result.current.mutate({ id: 'emp-1', updates: {}, createNewVersion: true });

    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Funcionário atualizado' }));
  });

  it('marco salvo e congelamento falho: atualiza a tela e os custos como num sucesso, com aviso', async () => {
    update.mockRejectedValue(new EmployeeVersionFreezeError({ message: 'timeout' }));
    const { result, invalidate } = setup();

    result.current.mutate({ id: 'emp-1', updates: {}, createNewVersion: true, effectiveFrom: '2026-09-01' });

    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast).toHaveBeenCalledWith({
      title: VERSION_SAVED_WITH_WARNING_TITLE,
      description: 'O marco financeiro foi salvo, mas o período anterior não ficou com os totais da época (timeout).',
      variant: 'destructive',
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['employee-versions', 'emp-1'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['payroll-history-versions'] });
  });
});
