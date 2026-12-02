import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  banco,
  EU,
  MENSAGEM_RLS,
  MENSAGEM_SUPER_ADMIN,
  MENSAGEM_ULTIMO_ADMIN,
  reiniciarBanco,
  SUPER_ADMIN,
  TENANT,
} from './fakes/bancoDosPerfis';

/**
 * US-0075: o serviço e o hook da aba Pessoas sobre um PostgREST falso. O que se confere é o que vai
 * para o banco e como a recusa volta para a tela.
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./fakes/bancoDosPerfis')).supabaseFalso }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'auth-rafael' }, employee: { tenant_id: 'tenant-origami' } }) }));
const toast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

import { accessProfileService } from '@/services/accessProfileService';
import { humanizeError, useAssignRoles } from '@/hooks/useAccessProfiles';

function comCliente() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidar = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { wrapper, invalidar };
}

beforeEach(() => {
  reiniciarBanco();
  toast.mockClear();
});

describe('accessProfileService.getPeopleWithRole', () => {
  it('só quem tem conta, com o perfil e o convite pendente', async () => {
    banco.estado.employees.push({ id: 'e-x', tenant_id: TENANT, auth_id: 'auth-x', nome: 'Xavier', cargo: 'Consultor', status: 'aguardando_confirmacao', must_change_password: false });
    const pessoas = await accessProfileService.getPeopleWithRole(TENANT);
    expect(pessoas.map((p) => p.nome)).not.toContain('Sem Conta');
    expect(pessoas.find((p) => p.userId === 'auth-carla')).toMatchObject({ roleId: 'admin', convitePendente: false, cargo: 'Gerente de projetos' });
    expect(pessoas.find((p) => p.userId === 'auth-elisa')?.convitePendente).toBe(true);
    expect(pessoas.find((p) => p.userId === 'auth-x')).toMatchObject({ convitePendente: true, roleId: null });
  });
});

describe('accessProfileService.assignRole', () => {
  it('upsert pela chave (user_id, tenant_id), com quem trocou', async () => {
    await accessProfileService.assignRole('auth-carla', TENANT, 'gp', EU);
    expect(banco.upserts).toHaveLength(1);
    expect(banco.upserts[0]).toMatchObject({
      tabela: 'user_tenant_roles',
      linha: { user_id: 'auth-carla', tenant_id: TENANT, role_id: 'gp', updated_by: EU },
      opcoes: { onConflict: 'user_id,tenant_id' },
    });
  });

  it('a recusa do banco estoura como erro', async () => {
    banco.recusar.set('auth-carla', MENSAGEM_RLS);
    await expect(accessProfileService.assignRole('auth-carla', TENANT, 'gp', EU)).rejects.toMatchObject({ message: MENSAGEM_RLS });
  });
});

describe('humanizeError', () => {
  it('traduz as recusas do banco', () => {
    expect(humanizeError({ message: MENSAGEM_RLS })).toMatch(/não tem permissão/);
    expect(humanizeError({ message: MENSAGEM_SUPER_ADMIN })).toBe(
      'O perfil do super-admin não muda. Para trocá-lo, o super-admin transfere o papel antes.',
    );
    expect(humanizeError({ message: MENSAGEM_ULTIMO_ADMIN })).toMatch(/última fonte da capacidade de gerir perfis/);
    expect(humanizeError({})).toBe('Não foi possível concluir a alteração.');
  });
});

describe('useAssignRoles', () => {
  it('grava todas, avisa uma vez e recarrega pessoas e perfis', async () => {
    const { wrapper, invalidar } = comCliente();
    const { result } = renderHook(() => useAssignRoles(), { wrapper });
    let resultado;
    await act(async () => {
      resultado = await result.current.mutateAsync([
        { userId: 'auth-carla', roleId: 'gp', nome: 'Carla Souza' },
        { userId: 'auth-lucas', roleId: 'admin', nome: 'Lucas Martins' },
      ]);
    });
    expect(resultado).toEqual({ gravadas: ['auth-carla', 'auth-lucas'], falhas: [] });
    expect(banco.upserts.map((u) => [u.linha.user_id, u.linha.role_id])).toEqual([
      ['auth-carla', 'gp'],
      ['auth-lucas', 'admin'],
    ]);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({ title: '2 perfis atualizados' });
    const chaves = invalidar.mock.calls.map(([f]) => (f as { queryKey: unknown[] }).queryKey[0]);
    expect(chaves).toEqual(expect.arrayContaining(['people-with-role', 'tenant-roles']));
  });

  it('falha parcial: a recusada volta com o motivo claro e a outra grava', async () => {
    banco.recusar.set(SUPER_ADMIN, MENSAGEM_SUPER_ADMIN);
    const { wrapper } = comCliente();
    const { result } = renderHook(() => useAssignRoles(), { wrapper });
    let resultado;
    await act(async () => {
      resultado = await result.current.mutateAsync([
        { userId: 'auth-carla', roleId: 'gp', nome: 'Carla Souza' },
        { userId: SUPER_ADMIN, roleId: 'gp', nome: 'Marina Alves' },
      ]);
    });
    expect(resultado).toEqual({
      gravadas: ['auth-carla'],
      falhas: [{ userId: SUPER_ADMIN, nome: 'Marina Alves', mensagem: humanizeError({ message: MENSAGEM_SUPER_ADMIN }) }],
    });
    expect(banco.estado.user_tenant_roles.find((v) => v.user_id === 'auth-carla')?.role_id).toBe('gp');
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'O perfil de Marina Alves não mudou', variant: 'destructive' }),
    );
  });

  it('todas recusadas: não recarrega nada e o aviso conta quantas', async () => {
    banco.recusar.set('auth-carla', MENSAGEM_RLS);
    banco.recusar.set('auth-lucas', MENSAGEM_RLS);
    const { wrapper, invalidar } = comCliente();
    const { result } = renderHook(() => useAssignRoles(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync([
        { userId: 'auth-carla', roleId: 'gp', nome: 'Carla Souza' },
        { userId: 'auth-lucas', roleId: 'admin', nome: 'Lucas Martins' },
      ]);
    });
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: '2 perfis não mudaram', variant: 'destructive' }));
    expect(invalidar).not.toHaveBeenCalled();
  });

  it('uma só gravada: aviso no singular', async () => {
    const { wrapper } = comCliente();
    const { result } = renderHook(() => useAssignRoles(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync([{ userId: 'auth-carla', roleId: 'gp', nome: 'Carla Souza' }]);
    });
    expect(toast).toHaveBeenCalledWith({ title: 'Perfil atualizado' });
  });
});
