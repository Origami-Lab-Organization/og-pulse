import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hasAnyCapability, type CapabilityRequirement } from '@/lib/access/capabilities';

/** US-0065, cenário 6: o menu de Configurações é o do Pulse, com "Voltar" e as pendências. */

const auth = { capabilities: ['configuracao:editar', 'catalogo:editar', 'integracoes:gerir'] };
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ can: (r: CapabilityRequirement) => hasAnyCapability(auth.capabilities, r) }),
}));

import { SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { CONFIG_NAV_ITEMS } from '@/components/layout/sidebar-nav';

function renderMenu(path: string, pendentes: string[] = [], aberto = true) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SidebarProvider defaultOpen={aberto}>
        <AppSidebar
          items={CONFIG_NAV_ITEMS}
          titulo="Configurações"
          voltar={{ titulo: 'Voltar ao Pulse', url: '/dashboard' }}
          pendentes={new Set(pendentes)}
        />
      </SidebarProvider>
    </MemoryRouter>,
  );
}

describe('menu de Configurações', () => {
  beforeEach(() => {
    auth.capabilities = ['configuracao:editar', 'catalogo:editar', 'integracoes:gerir'];
  });

  it('mostra o título e "Voltar ao Pulse" levando ao dashboard', () => {
    renderMenu('/configuracoes');
    expect(screen.getByText('Configurações')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Voltar ao Pulse/ })).toHaveAttribute('href', '/dashboard');
  });

  it('Visão geral só acende na própria rota, não nas filhas', () => {
    const { unmount } = renderMenu('/configuracoes');
    expect(screen.getByRole('link', { name: /Visão geral/ })).toHaveAttribute('data-active', 'true');
    unmount();
    renderMenu('/configuracoes/minha-conta');
    expect(screen.getByRole('link', { name: /Visão geral/ })).toHaveAttribute('data-active', 'false');
    expect(screen.getByRole('link', { name: /Minha conta/ })).toHaveAttribute('data-active', 'true');
  });

  it('abre o grupo da rota atual e marca a pendência no item', () => {
    renderMenu('/configuracoes/precos', ['/configuracoes/precos']);
    const item = screen.getByRole('link', { name: /Tabela de preços/ });
    expect(within(item).getByLabelText('Pendente')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Financeiro/ })).not.toBeInTheDocument();
  });

  it('grupo fechado com pendência mostra a bolinha; aberto, a bolinha vai para o item', () => {
    renderMenu('/configuracoes', ['/configuracoes/feriados']);
    const grupo = screen.getByRole('button', { name: /Rotina do time/ });
    expect(within(grupo).getByLabelText('Pendente')).toBeInTheDocument();
    fireEvent.click(grupo);
    expect(within(screen.getByRole('button', { name: /Rotina do time/ })).queryByLabelText('Pendente')).not.toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Feriados e folgas/ })).getByLabelText('Pendente')).toBeInTheDocument();
  });

  it('um grupo aberto por vez', () => {
    renderMenu('/configuracoes');
    fireEvent.click(screen.getByRole('button', { name: /Tributação/ }));
    expect(screen.getByRole('link', { name: /Encargos da folha/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Vendas/ }));
    expect(screen.getByRole('link', { name: /Serviços/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Encargos da folha/ })).not.toBeInTheDocument();
  });

  it('recolhido, a pendência aparece no ícone do grupo', () => {
    renderMenu('/configuracoes', ['/configuracoes/precos'], false);
    expect(within(screen.getByRole('button', { name: /Vendas/ })).getByLabelText('Pendente')).toBeInTheDocument();
  });

  it('sem pendências, nenhuma bolinha', () => {
    renderMenu('/configuracoes');
    expect(screen.queryAllByLabelText('Pendente')).toHaveLength(0);
  });

  it('colaborador vê só Voltar e Minha conta', () => {
    auth.capabilities = ['timesheet-proprio:apontar'];
    renderMenu('/configuracoes/minha-conta');
    const links = screen.getAllByRole('link').map((l) => l.textContent?.trim());
    expect(links).toEqual(['Voltar ao Pulse', 'Minha conta']);
    expect(screen.queryByRole('link', { name: /Visão geral/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Finanças/ })).not.toBeInTheDocument();
  });
});

describe('o menu do Pulse continua igual', () => {
  it('sem props, mostra Pulse e não mostra Voltar', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <SidebarProvider>
          <AppSidebar />
        </SidebarProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText('Pulse')).toBeInTheDocument();
    expect(screen.queryByText('Voltar ao Pulse')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Configurações$/ })).not.toBeInTheDocument();
  });
});
