import { useState, type ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { AcoesDaPagina, ALVO_DAS_ACOES_ID, EncaixeDasAcoes, ProvedorDasAcoesDaPagina, ReservaDasAcoes } from '@/components/layout/AcoesDaPagina';
import { BarraDaLista } from '@/components/layout/BarraDaLista';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { BotaoNovo } from '@/components/configuracoes/BotaoNovo';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { LugarDasAcoes } from '@/types/layout';

/**
 * Victor, 02/12/2026: o topo das Configurações fica só com o título; as ações da página vão à
 * direita da primeira linha que a tela já tem (abas, barra da lista ou cabeçalho do primeiro
 * cartão), nunca numa linha só delas. Sem encaixe na tela, a reserva do `AppLayout`.
 */

vi.mock('@/components/layout/AppSidebar', () => ({ AppSidebar: () => <nav /> }));
vi.mock('@/components/layout/ConfiguracoesSidebar', () => ({ ConfiguracoesSidebar: () => <nav /> }));
vi.mock('@/components/notifications/NotificationBell', () => ({ NotificationBell: () => <button type="button">Notificações</button> }));
vi.mock('@/components/notes/NotesButton', () => ({ NotesButton: () => <button type="button">Notas</button> }));
vi.mock('@/components/layout/UserMenu', () => ({ UserMenu: () => <button type="button">Conta</button> }));
vi.mock('@/components/layout/AppFooter', () => ({ AppFooter: () => null }));
vi.mock('@/components/onboarding/GuidedTour', () => ({ GuidedTour: () => null }));
vi.mock('@/components/onboarding/OwnerGuide', () => ({ OwnerGuide: () => null }));
vi.mock('@/components/onboarding/OnboardingBanner', () => ({ OnboardingBanner: () => null }));
vi.mock('@/components/product-news/ProductNews', () => ({ ProductNews: () => null }));
vi.mock('@/components/pwa/OfflineBanner', () => ({ OfflineBanner: () => null }));
vi.mock('@/components/access/CapabilitiesUnavailableBanner', () => ({ CapabilitiesUnavailableBanner: () => null }));
vi.mock('@/components/configuracoes/inicial/ConfiguracaoInicialDialog', () => ({ ConfiguracaoInicial: () => null }));

import { AppLayout } from '@/components/layout/AppLayout';

const comId = () => document.querySelectorAll(`#${ALVO_DAS_ACOES_ID}`);
const lugar = (l: LugarDasAcoes) => document.querySelector<HTMLElement>(`[data-acoes-da-pagina="${l}"]`)!;

function comProvedor(ui: ReactNode) {
  return render(
    <ProvedorDasAcoesDaPagina>
      <ReservaDasAcoes />
      {ui}
    </ProvedorDasAcoesDaPagina>,
  );
}

function emRota(path: string, ui: ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('lugar das ações da página', () => {
  it('sem encaixe na tela, as ações caem na reserva, que leva o id', () => {
    comProvedor(<BotaoNovo rotulo="Nova atividade" onClick={vi.fn()} />);
    expect(lugar(LugarDasAcoes.RESERVA)).toContainElement(screen.getByRole('button', { name: 'Nova atividade' }));
    expect(comId()).toHaveLength(1);
    expect(comId()[0]).toBe(lugar(LugarDasAcoes.RESERVA));
  });

  it('com o primeiro cartão marcado, as ações vão para o cabeçalho dele, depois do extra', () => {
    comProvedor(
      <>
        <BarraDeSalvar sujo onSalvar={vi.fn()} onDescartar={vi.fn()} />
        <CartaoDeConfiguracao titulo="Encargos sobre a folha" extra={<span>Simples</span>} comAcoesDaPagina>
          corpo
        </CartaoDeConfiguracao>
      </>,
    );
    const cabecalho = screen.getByRole('heading', { name: 'Encargos sobre a folha' }).parentElement!;
    const salvar = screen.getByRole('button', { name: 'Salvar' });
    expect(cabecalho).toContainElement(salvar);
    expect(cabecalho).toContainElement(screen.getByRole('button', { name: 'Descartar' }));
    // Ordem do Tab: o conteúdo da linha vem antes das ações.
    expect(within(cabecalho).getByText('Simples').compareDocumentPosition(salvar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(lugar(LugarDasAcoes.RESERVA)).toBeEmptyDOMElement();
    expect(comId()).toHaveLength(1);
  });

  it('na barra da lista, as ações vêm à direita, depois do total', () => {
    comProvedor(
      <>
        <BotaoNovo rotulo="Novo papel" onClick={vi.fn()} />
        <BarraDaLista rotuloAcessivel="Barra" total="3 papéis" comAcoesDaPagina>
          <span>filtro</span>
        </BarraDaLista>
      </>,
    );
    const barra = screen.getByRole('group', { name: 'Barra' });
    const novo = screen.getByRole('button', { name: 'Novo papel' });
    expect(barra).toContainElement(novo);
    expect(screen.getByText('3 papéis').compareDocumentPosition(novo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('o encaixe que monta depois (cartão que espera os dados) puxa as ações da reserva', () => {
    function Tela() {
      const [carregou, setCarregou] = useState(false);
      return (
        <>
          <BotaoNovo rotulo="Novo serviço" onClick={vi.fn()} />
          <button type="button" onClick={() => setCarregou(true)}>
            carregar
          </button>
          {carregou && <EncaixeDasAcoes />}
        </>
      );
    }
    comProvedor(<Tela />);
    expect(lugar(LugarDasAcoes.RESERVA)).toContainElement(screen.getByRole('button', { name: 'Novo serviço' }));
    act(() => fireEvent.click(screen.getByRole('button', { name: 'carregar' })));
    expect(lugar(LugarDasAcoes.ENCAIXE)).toContainElement(screen.getByRole('button', { name: 'Novo serviço' }));
    expect(lugar(LugarDasAcoes.RESERVA)).toBeEmptyDOMElement();
    expect(comId()).toHaveLength(1);
    expect(comId()[0]).toBe(lugar(LugarDasAcoes.ENCAIXE));
  });

  it('com dois encaixes, vale o primeiro da tela, e só ele leva o id', () => {
    comProvedor(
      <>
        <BotaoNovo rotulo="Novo centro de custo" onClick={vi.fn()} />
        <div data-testid="primeira">
          <EncaixeDasAcoes />
        </div>
        <div data-testid="segunda">
          <EncaixeDasAcoes />
        </div>
      </>,
    );
    expect(screen.getByTestId('primeira')).toContainElement(screen.getByRole('button', { name: 'Novo centro de custo' }));
    expect(comId()).toHaveLength(1);
    expect(screen.getByTestId('primeira')).toContainElement(comId()[0] as HTMLElement);
  });

  it('o encaixe que sai devolve as ações à reserva', () => {
    const { rerender } = comProvedor(
      <>
        <BotaoNovo rotulo="Nova exceção" onClick={vi.fn()} />
        <EncaixeDasAcoes />
      </>,
    );
    expect(lugar(LugarDasAcoes.ENCAIXE)).toContainElement(screen.getByRole('button', { name: 'Nova exceção' }));
    rerender(
      <ProvedorDasAcoesDaPagina>
        <ReservaDasAcoes />
        <BotaoNovo rotulo="Nova exceção" onClick={vi.fn()} />
      </ProvedorDasAcoesDaPagina>,
    );
    expect(lugar(LugarDasAcoes.RESERVA)).toContainElement(screen.getByRole('button', { name: 'Nova exceção' }));
  });

  it('fora do provedor, cai no elemento com o id do alvo', () => {
    render(
      <>
        <div id={ALVO_DAS_ACOES_ID} data-testid="alvo" />
        <AcoesDaPagina>
          <button type="button">Lançar DAS</button>
        </AcoesDaPagina>
      </>,
    );
    expect(screen.getByTestId('alvo')).toContainElement(screen.getByRole('button', { name: 'Lançar DAS' }));
  });
});

describe('topo das Configurações', () => {
  it('o topo leva só o título: as ações da página e as do AppLayout vão para o encaixe da tela', () => {
    emRota(
      '/configuracoes',
      <AppLayout title="Visão geral" actions={<button type="button">Ver painel</button>}>
        <BotaoNovo rotulo="Novo perfil" onClick={vi.fn()} />
        <CartaoDeConfiguracao titulo="Pendências do mês" comAcoesDaPagina>
          corpo
        </CartaoDeConfiguracao>
      </AppLayout>,
    );
    const topo = screen.getByRole('banner');
    expect(within(topo).getByRole('heading', { name: 'Visão geral' })).toBeInTheDocument();
    expect(within(topo).queryByRole('button', { name: 'Ver painel' })).toBeNull();
    expect(within(topo).queryByRole('button', { name: 'Novo perfil' })).toBeNull();
    expect(topo.querySelector(`#${ALVO_DAS_ACOES_ID}`)).toBeNull();
    const cabecalho = screen.getByRole('heading', { name: 'Pendências do mês' }).parentElement!;
    expect(cabecalho).toContainElement(screen.getByRole('button', { name: 'Ver painel' }));
    expect(cabecalho).toContainElement(screen.getByRole('button', { name: 'Novo perfil' }));
    expect(comId()).toHaveLength(1);
  });

  it('fora das Configurações, as ações do AppLayout continuam no topo', () => {
    emRota(
      '/financeiro/conciliacao',
      <AppLayout title="Conciliação" actions={<button type="button">Importar</button>}>
        conteúdo
      </AppLayout>,
    );
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Importar' })).toBeInTheDocument();
  });
});
