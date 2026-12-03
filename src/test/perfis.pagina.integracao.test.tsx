import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALVO_DAS_ACOES_ID } from '@/components/layout/AcoesDaPagina';
import { Toaster } from '@/components/ui/toaster';
import { banco, EU, MENSAGEM_RLS, reiniciarBanco, SUPER_ADMIN, TENANT } from './fakes/bancoDosPerfis';

/**
 * US-0075 — integração da página /configuracoes/perfis.
 *
 * Tudo de verdade (página, abas, hooks, React Query, serviços), menos duas fronteiras: o cliente do
 * Supabase, trocado por um PostgREST falso, e a sessão (`useAuth`), que diz quem está logado. A
 * moldura do `AppLayout` vira só o título e a barra de ações; ela tem teste próprio.
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./fakes/bancoDosPerfis')).supabaseFalso }));
const sessao = vi.hoisted(() => ({ podeTrocarPerfil: true }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'auth-rafael' },
    employee: { tenant_id: 'tenant-origami' },
    can: (c: string) => c !== 'pessoa:editar-papel' || sessao.podeTrocarPerfil,
  }),
}));
vi.mock('@/components/layout/AppLayout', () => ({
  AppLayout: ({ title, children }: { title: string; children: ReactNode }) => (
    <div>
      <header>
        <h1>{title}</h1>
        <div id="pulse-acoes-da-pagina" data-testid="barra" />
      </header>
      <main>{children}</main>
    </div>
  ),
}));

import AdminPerfis from '@/pages/AdminPerfis';

// Radix (Select, Checkbox) mede e rola; o jsdom não tem essas APIs.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => {};

function OndeEstou() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="endereco">{location.search}</output>
      <button type="button" onClick={() => navigate(-1)}>
        Voltar do navegador
      </button>
    </>
  );
}

function abrir(endereco = '/configuracoes/perfis') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[endereco]}>
        <Routes>
          <Route path="/configuracoes/perfis" element={<AdminPerfis />} />
        </Routes>
        <OndeEstou />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const barra = () => within(screen.getByTestId('barra'));
const aba = (nome: string) => screen.getByRole('tab', { name: nome });
// O Radix ativa a aba no mousedown (o clique do navegador começa por ele).
const abrirAba = (nome: string) => fireEvent.mouseDown(aba(nome), { button: 0 });
const endereco = () => screen.getByTestId('endereco').textContent;
const linhaDe = (nome: string) => screen.getByRole('cell', { name: new RegExp(`^${nome}`) }).closest('tr') as HTMLElement;
const nomesNaTabela = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((tr) => within(tr).getAllByRole('cell')[0].textContent);

function escolher(rotulo: string, opcao: string) {
  // O jsdom não tem PointerEvent; o Select do Radix também abre pelo teclado.
  fireEvent.keyDown(screen.getByRole('combobox', { name: rotulo }), { key: 'Enter' });
  fireEvent.click(screen.getByRole('option', { name: opcao }));
}

async function carregado() {
  await screen.findByRole('combobox', { name: 'Perfil de Carla Souza' });
}

beforeEach(() => {
  reiniciarBanco();
  sessao.podeTrocarPerfil = true;
});

describe('/configuracoes/perfis — aba Pessoas', () => {
  it('abre em Pessoas, com quem tem conta, o perfil de cada um, travas e selos', async () => {
    abrir();
    await carregado();
    expect(aba('Pessoas')).toHaveAttribute('aria-selected', 'true');
    expect(aba('Capacidades')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('heading', { name: 'Pessoas' })).toBeInTheDocument();
    // Padrão de 02/12/2026: abas em linha própria; busca e filtros fora do topo e do cartão.
    expect(barra().queryByRole('tab')).toBeNull();
    expect(barra().queryByRole('searchbox')).toBeNull();
    expect(barra().queryByRole('combobox')).toBeNull();
    const cartao = screen.getByRole('heading', { name: 'Pessoas' }).closest('.rounded-lg') as HTMLElement;
    expect(within(cartao).queryByRole('searchbox', { name: 'Buscar pessoa' })).toBeNull();
    expect(within(cartao).queryByRole('combobox', { name: 'Filtrar por perfil' })).toBeNull();
    expect(nomesNaTabela()).toHaveLength(7);
    expect(screen.queryByText('Sem Conta')).toBeNull();

    expect(screen.getByRole('combobox', { name: 'Perfil de Carla Souza' })).toHaveTextContent('Admin');
    expect(screen.getByRole('combobox', { name: 'Perfil de Lucas Martins' })).toHaveTextContent('Gerente');

    const marina = screen.getByRole('combobox', { name: 'Perfil de Marina Alves' });
    expect(marina).toBeDisabled();
    expect(within(linhaDe('Marina Alves')).getByText('Super-admin')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Seu perfil' })).toBeDisabled();
    expect(within(linhaDe('Rafael Costa')).getByText('Você')).toBeInTheDocument();

    expect(within(linhaDe('Elisa Prado')).getByText('Convite pendente')).toBeInTheDocument();
    expect(within(linhaDe('Bruno Lima')).getByRole('link', { name: 'Ver margem · até 06/12' })).toHaveAttribute('href', '/configuracoes/excecoes');
    // A exceção vencida da Paula não aparece: o banco já não a aplica.
    expect(within(linhaDe('Paula Ribeiro')).queryByText(/Ver margem/)).toBeNull();

    expect(barra().getByRole('button', { name: 'Salvar' })).toBeDisabled();
    expect(barra().queryByRole('button', { name: 'Descartar' })).toBeNull();
  });

  it('filtra por perfil (na URL, sem empilhar histórico) e busca por nome', async () => {
    abrir();
    await carregado();
    escolher('Filtrar por perfil', 'Gerente');
    expect(nomesNaTabela()).toEqual(['Lucas Martins']);
    expect(endereco()).toBe('?perfil=gp');

    escolher('Filtrar por perfil', 'Todos os perfis');
    expect(endereco()).toBe('');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar pessoa' }), { target: { value: 'ribeiro' } });
    expect(nomesNaTabela()).toEqual(['Paula Ribeiro']);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar pessoa' }), { target: { value: 'ninguem' } });
    expect(screen.getByText('Nenhuma pessoa')).toBeInTheDocument();
  });

  it('abre só com os ativos; em desligamento e desligados aparecem quando pedidos, com o selo', async () => {
    abrir();
    await carregado();
    expect(nomesNaTabela()).not.toContain('Tiago Moreira');
    expect(nomesNaTabela()).not.toContain('Sofia Mendes');
    expect(nomesNaTabela()).toContain('Elisa Prado');

    escolher('Filtrar por situação', 'Em desligamento');
    expect(nomesNaTabela()).toHaveLength(1);
    expect(within(linhaDe('Tiago Moreira')).getByText('Em Desligamento')).toBeInTheDocument();

    escolher('Filtrar por situação', 'Desligados');
    expect(nomesNaTabela()).toHaveLength(1);
    expect(within(linhaDe('Sofia Mendes')).getByText('Desligado')).toBeInTheDocument();

    escolher('Filtrar por situação', 'Todos');
    expect(nomesNaTabela()).toHaveLength(9);
  });

  it('já busca os dados da matriz em Pessoas, para a troca de aba não esperar a rede', async () => {
    abrir();
    await carregado();
    // Uma leitura é das exceções (selos); a outra é a da própria matriz, que antes só vinha no clique.
    await waitFor(() => expect(banco.consultadas.filter((t) => t === 'role_capabilities')).toHaveLength(2));
  });

  it('troca dois perfis, marca as linhas e salva as duas', async () => {
    abrir();
    await carregado();
    escolher('Perfil de Carla Souza', 'Gerente');
    escolher('Perfil de Lucas Martins', 'Admin');
    expect(linhaDe('Carla Souza')).toHaveAttribute('data-alterada', 'true');
    expect(linhaDe('Lucas Martins')).toHaveAttribute('data-alterada', 'true');
    expect(linhaDe('Bruno Lima')).not.toHaveAttribute('data-alterada');
    // Com troca pendente, não se troca de aba.
    expect(aba('Capacidades')).toBeDisabled();

    await act(async () => fireEvent.click(barra().getByRole('button', { name: 'Salvar' })));

    expect(banco.upserts.map((u) => [u.linha.user_id, u.linha.role_id, u.linha.updated_by])).toEqual([
      ['auth-carla', 'gp', EU],
      ['auth-lucas', 'admin', EU],
    ]);
    await waitFor(() => expect(linhaDe('Carla Souza')).not.toHaveAttribute('data-alterada'));
    expect(screen.getByRole('combobox', { name: 'Perfil de Carla Souza' })).toHaveTextContent('Gerente');
    expect(screen.getByRole('combobox', { name: 'Perfil de Lucas Martins' })).toHaveTextContent('Admin');
    expect(barra().getByRole('button', { name: 'Salvar' })).toBeDisabled();
    expect(await screen.findByText('2 perfis atualizados')).toBeInTheDocument();
  });

  it('falha parcial: a recusada continua marcada, com o motivo; a outra grava', async () => {
    banco.recusar.set('auth-lucas', MENSAGEM_RLS);
    abrir();
    await carregado();
    escolher('Perfil de Carla Souza', 'Colaborador');
    escolher('Perfil de Lucas Martins', 'DP');
    await act(async () => fireEvent.click(barra().getByRole('button', { name: 'Salvar' })));

    await waitFor(() => expect(linhaDe('Carla Souza')).not.toHaveAttribute('data-alterada'));
    expect(screen.getByRole('combobox', { name: 'Perfil de Carla Souza' })).toHaveTextContent('Colaborador');
    const lucas = screen.getByRole('combobox', { name: 'Perfil de Lucas Martins' });
    expect(linhaDe('Lucas Martins')).toHaveAttribute('data-alterada', 'true');
    expect(lucas).toHaveTextContent('DP');
    expect(lucas).toHaveAttribute('aria-invalid', 'true');
    expect(lucas).toHaveAccessibleDescription(/Você não tem permissão para esta alteração/);
    expect(await screen.findByText('O perfil de Lucas Martins não mudou')).toBeInTheDocument();
    expect(barra().getByRole('button', { name: 'Salvar' })).toBeEnabled();

    // Escolher de novo na linha recusada limpa o motivo.
    escolher('Perfil de Lucas Martins', 'Admin');
    expect(screen.getByRole('combobox', { name: 'Perfil de Lucas Martins' })).not.toHaveAttribute('aria-invalid');
  });

  it('quem vê Configurações sem pessoa:editar-papel só lê: nenhum seletor de perfil ativo', async () => {
    sessao.podeTrocarPerfil = false;
    abrir();
    await carregado();
    for (const seletor of screen.getAllByRole('combobox', { name: /^Perfil de |^Seu perfil$/ })) expect(seletor).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Filtrar por perfil' })).toBeEnabled();
  });

  it('Descartar volta tudo ao gravado, sem gravar nada', async () => {
    abrir();
    await carregado();
    escolher('Perfil de Carla Souza', 'Gerente');
    fireEvent.click(barra().getByRole('button', { name: 'Descartar' }));
    expect(screen.getByRole('combobox', { name: 'Perfil de Carla Souza' })).toHaveTextContent('Admin');
    expect(linhaDe('Carla Souza')).not.toHaveAttribute('data-alterada');
    expect(barra().getByRole('button', { name: 'Salvar' })).toBeDisabled();
    expect(banco.upserts).toEqual([]);
  });
});

describe('/configuracoes/perfis — Capacidades e a aba na URL', () => {
  it('coluna do super-admin: capacidade da plataforma pelo perfil dele marca; exceção de outra pessoa não', async () => {
    banco.estado.capabilities.push(
      { key: 'plataforma:ler-uso', domain: 'plataforma', label: 'Ler uso da plataforma', description: null, is_sensitive: false },
      { key: 'prospeccao:gerar-insights', domain: 'prospeccao', label: 'Gerar insights de IA', description: null, is_sensitive: false },
    );
    banco.estado.role_capabilities.push({ role_id: 'admin', capability: 'plataforma:ler-uso', enabled: true, tenant_roles: { tenant_id: TENANT } });
    banco.estado.user_capability_overrides.push({
      user_id: 'auth-bruno', tenant_id: TENANT, capability: 'prospeccao:gerar-insights', enabled: true, reason: 'IA', valid_until: null, updated_at: '', updated_by: EU,
    });
    abrir();
    await carregado();
    abrirAba('Capacidades');
    const coluna = (rotulo: string) => screen.findByRole('checkbox', { name: `${rotulo} · Super-admin` });
    expect(await coluna('Ler uso da plataforma')).toBeChecked();
    expect(await coluna('Gerar insights de IA')).not.toBeChecked();
    expect(await coluna('Gerir perfis')).toBeChecked();
  });

  it('coluna do super-admin: a exceção vigente dele marca a capacidade da plataforma', async () => {
    banco.estado.capabilities.push(
      { key: 'prospeccao:gerar-insights', domain: 'prospeccao', label: 'Gerar insights de IA', description: null, is_sensitive: false },
    );
    banco.estado.user_capability_overrides.push({
      user_id: SUPER_ADMIN, tenant_id: TENANT, capability: 'prospeccao:gerar-insights', enabled: true, reason: 'Roda o runner', valid_until: null, updated_at: '', updated_by: EU,
    });
    abrir();
    await carregado();
    abrirAba('Capacidades');
    expect(await screen.findByRole('checkbox', { name: 'Gerar insights de IA · Super-admin' })).toBeChecked();
  });

  it('coluna do super-admin acompanha a alteração ainda não salva do perfil dele', async () => {
    banco.estado.capabilities.push(
      { key: 'plataforma:ler-uso', domain: 'plataforma', label: 'Ler uso da plataforma', description: null, is_sensitive: false },
    );
    abrir();
    await carregado();
    abrirAba('Capacidades');
    const superAdmin = await screen.findByRole('checkbox', { name: 'Ler uso da plataforma · Super-admin' });
    expect(superAdmin).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ler uso da plataforma · Admin' }));
    expect(screen.getByRole('checkbox', { name: 'Ler uso da plataforma · Super-admin' })).toBeChecked();
  });

  it('sem gerir perfis, a coluna do super-admin não aparece (a RLS não deixa ler perfil e exceções)', async () => {
    sessao.podeTrocarPerfil = false;
    abrir();
    await carregado();
    abrirAba('Capacidades');
    expect(await screen.findByRole('checkbox', { name: 'Gerir perfis · Admin' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Gerir perfis · Super-admin' })).not.toBeInTheDocument();
  });

  it('sem gerir perfis, a falha ao ler as exceções não derruba a matriz (a coluna que as usa nem aparece)', async () => {
    sessao.podeTrocarPerfil = false;
    banco.falharLeitura.add('user_capability_overrides');
    abrir();
    await carregado();
    abrirAba('Capacidades');
    expect(await screen.findByRole('checkbox', { name: 'Gerir perfis · Admin' })).toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar os perfis.')).not.toBeInTheDocument();
  });

  it('quem gere perfis vê o erro quando as exceções não carregam (a coluna do super-admin mentiria)', async () => {
    banco.falharLeitura.add('user_capability_overrides');
    abrir();
    await carregado();
    abrirAba('Capacidades');
    expect(await screen.findByText('Não foi possível carregar os perfis.')).toBeInTheDocument();
  });

  it('"N pessoas" de um perfil abre Pessoas já filtrada; o voltar volta a Capacidades', async () => {
    abrir();
    await carregado();
    abrirAba('Capacidades');
    expect(endereco()).toBe('?aba=capacidades');
    expect(await screen.findByRole('heading', { name: 'Capacidades por perfil' })).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('link', { name: '1 pessoa com o perfil Gerente' }));
    expect(endereco()).toBe('?perfil=gp');
    await screen.findByRole('combobox', { name: 'Perfil de Lucas Martins' });
    expect(aba('Pessoas')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('combobox', { name: 'Filtrar por perfil' })).toHaveTextContent('Gerente');
    expect(nomesNaTabela()).toEqual(['Lucas Martins']);

    fireEvent.click(screen.getByRole('button', { name: 'Voltar do navegador' }));
    expect(endereco()).toBe('?aba=capacidades');
    expect(await screen.findByRole('heading', { name: 'Capacidades por perfil' })).toBeInTheDocument();
  });

  it('o link direto abre a aba e o filtro pedidos; perfil que não existe vale "todos"', async () => {
    abrir('/configuracoes/perfis?perfil=dp');
    await screen.findByRole('combobox', { name: 'Perfil de Paula Ribeiro' });
    expect(nomesNaTabela()).toEqual(['Paula Ribeiro']);
  });

  it('perfil apagado na URL não esvazia a lista', async () => {
    abrir('/configuracoes/perfis?perfil=nao-existe');
    await carregado();
    expect(nomesNaTabela()).toHaveLength(7);
    expect(screen.getByRole('combobox', { name: 'Filtrar por perfil' })).toHaveTextContent('Todos os perfis');
  });

  it('a gaveta do perfil não lista mais pessoas: só nome e capacidades', async () => {
    abrir('/configuracoes/perfis?aba=capacidades');
    fireEvent.click(await screen.findByRole('button', { name: 'Gerente' }));
    const gaveta = await screen.findByRole('dialog');
    expect(within(gaveta).getByLabelText('Nome do perfil')).toHaveValue('Gerente');
    expect(within(gaveta).queryByText(/Mover alguém/)).toBeNull();
    expect(within(gaveta).queryByRole('tab')).toBeNull();
  });

  it('com a matriz alterada, o "N pessoas" vira texto e as abas travam', async () => {
    abrir('/configuracoes/perfis?aba=capacidades');
    fireEvent.click(await screen.findByLabelText('Ver margem · Gerente'));
    expect(screen.queryByRole('link', { name: /com o perfil Gerente/ })).toBeNull();
    expect(aba('Pessoas')).toBeDisabled();
    fireEvent.click(barra().getByRole('button', { name: 'Descartar' }));
    expect(screen.getByRole('link', { name: '1 pessoa com o perfil Gerente' })).toBeInTheDocument();
  });
});
