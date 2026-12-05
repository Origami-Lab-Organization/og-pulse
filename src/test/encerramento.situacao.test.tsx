import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSituacaoDoEncerramento } from '@/hooks/useEncerramento';

// US-0043 (decisão de 02/12/2026): sem linha no catálogo segue a linha Projetos, então a página
// espera o catálogo antes de dizer que o projeto entra no encerramento com renovação.

const catalogo = vi.hoisted(() => ({ carregando: true, linha: null as null | { nome: string; portfolio: string } }));

vi.mock('@/hooks/useCatalogoDosProjetos', () => ({
  useCatalogoDosProjetos: () => ({
    carregando: catalogo.carregando,
    linhaEServico: () => (catalogo.linha ? { linha: { ...catalogo.linha, icone: 'camadas' }, servico: 'Serviço' } : null),
  }),
}));
const regra = vi.hoisted(() => ({ carregando: false, prazo: 45 as number | null }));
vi.mock('@/hooks/useRegrasDeRenovacao', () => ({
  usePrazoDaRenovacao: () => ({ carregando: regra.carregando, prazoDe: () => regra.prazo }),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ employee: { id: 'e1', tenant_id: 't1' } }) }));
vi.mock('@/services/encerramentoService', () => ({
  buscarEncerramentos: vi.fn(async () => new Map()),
  encerramentoService: {},
}));

const projeto = {
  id: 'p1',
  service_line: 'svc',
  end_date: '2026-12-31',
  portfolio_stage: 'value_delivery',
  is_billable: true,
  is_internal_product: false,
  is_continuous: false,
};

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

describe('useSituacaoDoEncerramento espera o catálogo', () => {
  beforeEach(() => {
    catalogo.carregando = true;
    catalogo.linha = null;
    regra.carregando = false;
    regra.prazo = 45;
  });

  it('com o catálogo carregando, não entra e segue carregando', () => {
    const { result } = renderHook(() => useSituacaoDoEncerramento(projeto), { wrapper });
    expect(result.current.entra).toBe(false);
    expect(result.current.isLoading).toBe(true);
  });

  it('catálogo carregado: a marca decide, não o nome; sem linha entra', async () => {
    catalogo.carregando = false;
    catalogo.linha = { nome: 'Governo Federal (renomeada)', portfolio: 'governo' };
    const governo = renderHook(() => useSituacaoDoEncerramento(projeto), { wrapper });
    await waitFor(() => expect(governo.result.current.isLoading).toBe(false));
    expect(governo.result.current.entra).toBe(false);

    catalogo.linha = { nome: 'Serviços Gerais', portfolio: 'projetos' };
    expect(renderHook(() => useSituacaoDoEncerramento(projeto), { wrapper }).result.current.entra).toBe(true);

    catalogo.linha = null;
    expect(renderHook(() => useSituacaoDoEncerramento(projeto), { wrapper }).result.current.entra).toBe(true);
  });

  it('US-0098: espera a regra de renovação e devolve o prazo dela', async () => {
    catalogo.carregando = false;
    regra.carregando = true;
    const carregando = renderHook(() => useSituacaoDoEncerramento(projeto), { wrapper });
    expect(carregando.result.current.isLoading).toBe(true);
    expect(carregando.result.current.entraNaRenovacao).toBe(false);

    regra.carregando = false;
    regra.prazo = 90;
    const comPrazo = renderHook(() => useSituacaoDoEncerramento(projeto), { wrapper });
    expect(comPrazo.result.current.prazoDaRenovacao).toBe(90);
    expect(comPrazo.result.current.entraNaRenovacao).toBe(true);

    regra.prazo = null;
    const desligada = renderHook(() => useSituacaoDoEncerramento(projeto), { wrapper });
    expect(desligada.result.current.entraNaRenovacao).toBe(false);
    expect(desligada.result.current.entra).toBe(true);
  });
});
