import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

/**
 * US-0065: a moldura troca o menu em /configuracoes (as telas de parâmetro não mudam), e toda
 * gravação bem-sucedida dentro da página reconta o mínimo para funcionar (cenário 4).
 */

vi.mock('@/components/layout/AppSidebar', () => ({
  AppSidebar: (props: { titulo?: string; pendentes?: Set<string> }) => (
    <nav data-testid="menu">{props.titulo ?? 'Pulse'}|{[...(props.pendentes ?? [])].join(',')}</nav>
  ),
}));
const hook = { estado: undefined as unknown };
vi.mock('@/hooks/useConfiguracaoMinima', () => ({
  CONFIGURACAO_MINIMA_KEY: 'configuracao-minima',
  useConfiguracaoMinima: () => ({ estado: hook.estado }),
}));
vi.mock('@/components/layout/AppHeader', () => ({ AppHeader: () => null }));
vi.mock('@/components/layout/AppFooter', () => ({ AppFooter: () => null }));
vi.mock('@/components/onboarding/GuidedTour', () => ({ GuidedTour: () => null }));
vi.mock('@/components/onboarding/OwnerGuide', () => ({ OwnerGuide: () => null }));
vi.mock('@/components/onboarding/OnboardingBanner', () => ({ OnboardingBanner: () => null }));
vi.mock('@/components/product-news/ProductNews', () => ({ ProductNews: () => null }));
vi.mock('@/components/pwa/OfflineBanner', () => ({ OfflineBanner: () => null }));
vi.mock('@/components/access/CapabilitiesUnavailableBanner', () => ({ CapabilitiesUnavailableBanner: () => null }));
vi.mock('@/components/configuracoes/inicial/ConfiguracaoInicialDialog', () => ({
  ConfiguracaoInicial: () => <div data-testid="configuracao-inicial" />,
}));

import { AppLayout } from '@/components/layout/AppLayout';
import { ConfiguracoesSidebar } from '@/components/layout/ConfiguracoesSidebar';
import { avaliarConfiguracao } from '@/lib/configuracoes/minimoParaFuncionar';
import { RegimeTributario } from '@/types/regimeTributario';

function emRota(path: string, ui: React.ReactNode, client = new QueryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('moldura das Configurações', () => {
  it('em /configuracoes/... o menu é o de Configurações', () => {
    emRota('/configuracoes/feriados', <AppLayout title="Feriados e folgas">conteúdo</AppLayout>);
    expect(screen.getByTestId('menu')).toHaveTextContent('Configurações');
    expect(screen.getByText('conteúdo')).toBeInTheDocument();
  });

  it('fora de /configuracoes o menu é o do Pulse', () => {
    emRota('/dashboard', <AppLayout title="Dashboard">conteúdo</AppLayout>);
    expect(screen.getByTestId('menu').textContent?.startsWith('Pulse')).toBe(true);
  });

  it('toda página monta a configuração inicial da conta nova (US-0067)', () => {
    emRota('/dashboard', <AppLayout title="Dashboard">conteúdo</AppLayout>);
    expect(screen.getByTestId('configuracao-inicial')).toBeInTheDocument();
  });

  it('passa ao menu as urls pendentes', () => {
    hook.estado = avaliarConfiguracao(
      {
        perfis: 1, excecoes: 0, servicosCompletos: 1, servicosCadastrados: 1, precosComValor: 0, precosCadastrados: 0, financeiroVigente: 1,
        regimeTributario: RegimeTributario.SIMPLES, impostosInformados: true, centrosAtivos: 1, feriadosDoAno: 1, atividadesAtivas: 1,
        contaAzulConectada: false, empresaFaltando: 0, empresaObrigatorios: 9, cadastroCompleto: true, cadastroComecado: true,
      },
      () => true,
      2026,
    );
    emRota('/configuracoes', <ConfiguracoesSidebar />);
    expect(screen.getByTestId('menu')).toHaveTextContent(/\|\/configuracoes\/precos$/);
  });

  it('gravação bem-sucedida reconta; gravação que falha não', async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const invalidar = vi.spyOn(client, 'invalidateQueries');
    emRota('/configuracoes/precos', <ConfiguracoesSidebar />, client);

    await act(async () => {
      await client.getMutationCache().build(client, { mutationFn: async () => 'ok' }).execute(undefined);
    });
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ['configuracao-minima'] });

    invalidar.mockClear();
    await act(async () => {
      await client
        .getMutationCache()
        .build(client, { mutationFn: async () => { throw new Error('falhou'); } })
        .execute(undefined)
        .catch(() => undefined);
    });
    expect(invalidar).not.toHaveBeenCalled();
  });
});
