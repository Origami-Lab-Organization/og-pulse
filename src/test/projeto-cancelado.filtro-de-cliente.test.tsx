import type { ReactNode } from 'react';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

/**
 * US-0090, cenário 3: o cliente cujo único projeto recente foi cancelado no período dos concluídos
 * recentes (12 meses) aparece no filtro de cliente das Análises e não no do Portfólio. Hoje é
 * 03/12/2026: o período começa em 03/12/2025.
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ employee: { id: 'gp-1', tenant_id: 'conta-1', isAdmin: true } }),
}));
vi.mock('@/hooks/useAnosComDado', () => ({ useAnosDosProjetos: () => ({ data: undefined }) }));
vi.mock('@/components/layout/SeletorDeAno', () => ({ SeletorDeAno: () => null }));
vi.mock('@/components/catalogo/FiltroDeLinhaEServico', () => ({ FiltroDeLinhaEServico: () => null }));
// O Select do Radix só monta as opções aberto; aqui cada item vira uma opção visível.
vi.mock('@/components/ui/select', () => ({
  Select: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SelectTrigger: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <div role="listbox">{children}</div>,
  SelectItem: ({ children }: { children: ReactNode }) => <div role="option">{children}</div>,
}));

import { clientService } from '@/services/clientService';
import { useAnalyticsFilterOptions } from '@/hooks/useAnalyticsData';
import { PortfolioFilters } from '@/components/portfolio/PortfolioFilters';
import { FILTRO_VAZIO } from '@/lib/catalogo';

/** Cancelado é marca (US-0095): o cancelado guarda a fase em que estava. */
interface ProjetoFalso {
  portfolio_stage: string;
  completed_date: string | null;
  cancelled_at: string | null;
  client: { id: string; company_name: string; trading_name: string | null };
}

function cliente(id: string, company_name: string) {
  return { id, company_name, trading_name: null };
}

const PROJETOS: ProjetoFalso[] = [
  { portfolio_stage: 'value_delivery', completed_date: null, cancelled_at: '2026-11-20T12:00:00+00:00', client: cliente('c-cancelado', 'Cancelado Recente') },
  { portfolio_stage: 'planning', completed_date: null, cancelled_at: '2025-10-01T12:00:00+00:00', client: cliente('c-antigo', 'Cancelado Antigo') },
  { portfolio_stage: 'value_delivery', completed_date: null, cancelled_at: null, client: cliente('c-ativo', 'Em Andamento') },
  { portfolio_stage: 'completed', completed_date: '2026-06-01', cancelled_at: null, client: cliente('c-concluido', 'Concluído Recente') },
];

/** O `or` de `comProjetoRecente` como o PostgREST o aplicaria a `PROJETOS`. */
function aplicarOr(filtro: string): ProjetoFalso[] {
  const desde = /completed_date\.gte\.(\d{4}-\d{2}-\d{2})/.exec(filtro)?.[1] ?? '9999-12-31';
  const comAndamento = filtro.includes('and(portfolio_stage.neq.completed,cancelled_at.is.null)');
  const comCancelado = filtro.includes(`cancelled_at.gte.${desde}`);
  return PROJETOS.filter((p) =>
    (comAndamento && p.portfolio_stage !== 'completed' && !p.cancelled_at)
    || (p.portfolio_stage === 'completed' && !p.cancelled_at && (p.completed_date ?? '') >= desde)
    || (comCancelado && !!p.cancelled_at && p.cancelled_at.slice(0, 10) >= desde));
}

function filtroOr(consulta: Parameters<typeof chamadasDe>[0]): string {
  return String(chamadasDe(consulta, 'or')[0]?.[0] ?? '');
}

/** Só a consulta dos clientes é filtrada; gerentes e projetos das Análises voltam vazios. */
function projetosDaConsulta(consulta: Parameters<typeof chamadasDe>[0]) {
  const select = String(chamadasDe(consulta, 'select')[0]?.[0] ?? '');
  if (!select.startsWith('client:clients')) return { data: [] };
  return { data: aplicarOr(filtroOr(consulta)).map(({ client }) => ({ client })) };
}

function consultaDosClientes() {
  return supabaseFalso.daTabela('projects').find((c) => String(chamadasDe(c, 'select')[0]?.[0]).startsWith('client:clients'));
}

function envolver() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-03T12:00:00-03:00'));
  supabaseFalso.limpar();
  supabaseFalso.responder('projects', projetosDaConsulta);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('comProjetoRecente', () => {
  it('sem a opção, o cancelado fica de fora (como antes)', async () => {
    const clientes = await clientService.comProjetoRecente('conta-1');

    expect(clientes.map((c) => c.id)).toEqual(['c-concluido', 'c-ativo']);
    expect(filtroOr(consultaDosClientes())).not.toContain('cancelled_at.gte');
  });

  it('com a opção, entra o cliente do cancelado no período dos concluídos, e só ele', async () => {
    const clientes = await clientService.comProjetoRecente('conta-1', { incluirCanceladoRecente: true });

    expect(clientes.map((c) => c.id)).toEqual(['c-cancelado', 'c-concluido', 'c-ativo']);
    expect(filtroOr(consultaDosClientes())).toContain('and(portfolio_stage.eq.completed,cancelled_at.is.null,completed_date.gte.2025-12-03)');
    expect(filtroOr(consultaDosClientes())).toContain('cancelled_at.gte.2025-12-03');
  });
});

describe('cenário 3: o cliente do cancelado no filtro', () => {
  it('aparece no filtro de cliente das Análises', async () => {
    const { result } = renderHook(() => useAnalyticsFilterOptions(), { wrapper: envolver() });
    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(result.current.data?.clients.map((c) => c.id)).toContain('c-cancelado');
    expect(result.current.data?.clients.map((c) => c.id)).not.toContain('c-antigo');
  });

  it('não aparece no filtro de cliente do Portfólio', async () => {
    render(
      <PortfolioFilters
        clientId=""
        escolha={FILTRO_VAZIO}
        year="2026"
        scope="all"
        onClientChange={vi.fn()}
        onEscolhaChange={vi.fn()}
        onYearChange={vi.fn()}
        onScopeChange={vi.fn()}
      />,
    );

    expect(await screen.findByRole('option', { name: 'Em Andamento' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Cancelado Recente' })).toBeNull();
    expect(filtroOr(consultaDosClientes())).not.toContain('cancelled_at.gte');
  });
});
