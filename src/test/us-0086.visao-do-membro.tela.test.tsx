import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjetoVistoPeloMembro } from '@/components/projects/membro/ProjetoVistoPeloMembro';
import { MINHAS_HORAS_VAZIAS } from '@/lib/visaoDoMembro';
import { ProjecaoDoProjeto, type DadosDoMembro } from '@/types/visaoDoMembro';

/**
 * US-0086 — a tela do membro: as abas de leitura, a Visão Geral do protótipo, a trilha para Meus
 * Projetos, o aviso de planejamento e nenhum número de custo ou de hora de colega.
 */

const estado = vi.hoisted(() => ({
  capacidades: [] as string[],
  projeto: undefined as Record<string, unknown> | undefined,
  dados: undefined as DadosDoMembro | undefined,
  projecaoPedida: [] as unknown[],
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    employee: { id: 'e-ana', tenant_id: 't1', nome: 'Ana Souza' },
    loading: false,
    can: (chave: string) => estado.capacidades.includes(chave),
  }),
}));

vi.mock('@/hooks/useProjects', () => ({
  useProject: (_id: string, projecao: unknown) => {
    estado.projecaoPedida.push(projecao);
    return { data: estado.projeto, isLoading: false, error: null, refetch: vi.fn() };
  },
}));

vi.mock('@/hooks/useDadosDoMembro', () => ({
  useDadosDoMembro: () => ({ data: estado.dados, isLoading: false, error: null, refetch: vi.fn() }),
}));

vi.mock('@/components/layout/AppLayout', () => ({
  AppLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('@/components/catalogo/ServicoDoProjeto', () => ({ ServicoDoProjeto: () => null }));
vi.mock('@/components/projects/detail/ProjectActivitiesTab', () => ({
  ProjectActivitiesTab: (p: { isReadOnly: boolean }) => <div>Quadro de atividades {String(p.isReadOnly)}</div>,
}));
vi.mock('@/components/projects/detail/ProjectFilesTab', () => ({ ProjectFilesTab: () => <div>Arquivos do projeto</div> }));
vi.mock('@/components/projects/detail/ProjectEmailsTab', () => ({ ProjectEmailsTab: () => <div>E-mails do projeto</div> }));
vi.mock('@/components/projects/detail/meetings/ProjectMeetingsTab', () => ({ ProjectMeetingsTab: () => <div>Reuniões do projeto</div> }));

function projeto(extra: Record<string, unknown> = {}) {
  return {
    id: 'p1', name: 'Compete Minas', tenant_id: 't1', manager_id: 'e-victor',
    description: 'Aumentar a competitividade de 40 empresas mineiras.',
    portfolio_stage: 'value_delivery', status: 'active', is_internal_product: false,
    start_date: '2026-06-01', end_date: '2027-03-31', is_continuous: false,
    client: { id: 'c1', company_name: 'Sebrae', trading_name: null },
    manager: { id: 'e-victor', nome: 'Victor Couto', cargo: 'Diretor' },
    service_line: null, members: [], installments: [], suppliers: [], materials: [],
    ...extra,
  };
}

function dados(): DadosDoMembro {
  return {
    equipe: [
      { employeeId: 'e-victor', nome: 'Victor Couto', cargo: 'Diretor', fotoUrl: null, papel: null, gerente: true },
      { employeeId: 'e-ana', nome: 'Ana Souza', cargo: 'Consultora', fotoUrl: null, papel: 'Consultora', gerente: false },
      { employeeId: 'e-bruno', nome: 'Bruno Lima', cargo: 'Analista', fotoUrl: null, papel: 'Analista', gerente: false },
    ],
    marcos: [
      { titulo: 'Diagnóstico das 10 primeiras empresas', data: '2099-12-12', status: 'pending', concluidoEm: null },
      { titulo: 'Relatório do 1º ciclo', data: '2100-02-20', status: 'pending', concluidoEm: null },
    ],
    objetivos: [],
    stakeholders: [],
    roadmap: [],
    minhasHoras: { ...MINHAS_HORAS_VAZIAS, planejadoNoMes: 40, lancadoNoMes: 26, planejadoTotal: 300, lancadoTotal: 210 },
  };
}

function abrir(entrada = '/projects/p1') {
  return render(
    <MemoryRouter initialEntries={[entrada]}>
      <ProjetoVistoPeloMembro projectId="p1" />
    </MemoryRouter>,
  );
}

describe('US-0086 — tela do membro', () => {
  beforeEach(() => {
    estado.capacidades = ['email-projeto:ler', 'transcricao:ler'];
    estado.projeto = projeto();
    estado.dados = dados();
    estado.projecaoPedida = [];
  });

  it('cenário 1: as abas de leitura, sem Custos nem Financeiro, e o caminho para o Portfólio (US-0089)', () => {
    abrir();

    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Visão Geral', 'Objetivos', 'Roadmap', 'Equipe', 'Stakeholders', 'Atividades', 'Arquivos', 'E-mails', 'Reuniões',
    ]);
    const trilha = screen.getByRole('navigation', { name: 'Trilha de navegação' });
    expect(within(trilha).getByRole('link', { name: 'Portfólio' })).toHaveAttribute('href', '/projetos/portfolio');
    expect(estado.projecaoPedida).toEqual([ProjecaoDoProjeto.DO_MEMBRO]);
  });

  it('cenário 1: quem lê o portfólio tem o caminho para o Portfólio; sem a capacidade de e-mail, sem a aba', () => {
    estado.capacidades = ['portfolio:ler'];
    abrir();

    const trilha = screen.getByRole('navigation', { name: 'Trilha de navegação' });
    expect(within(trilha).getByRole('link', { name: 'Portfólio' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'E-mails' })).not.toBeInTheDocument();
  });

  it('cenário 2: O projeto, Próximos marcos, Minhas horas no projeto e a equipe com o papel', () => {
    abrir();

    expect(screen.getByText('O projeto')).toBeInTheDocument();
    expect(screen.getByText('Aumentar a competitividade de 40 empresas mineiras.')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Situação: Entrega de Valor · termina em 31/03/2027'))
      .toBeInTheDocument();
    const marcos = screen.getByRole('list', { name: 'Próximos marcos' });
    expect(within(marcos).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '12/12Diagnóstico das 10 primeiras empresas', '20/02Relatório do 1º ciclo',
    ]);
    expect(screen.getByText('Minhas horas no projeto')).toBeInTheDocument();
    expect(screen.getByText('40 h')).toBeInTheDocument();
    expect(screen.getByText('26 h')).toBeInTheDocument();
    const equipe = screen.getByRole('list', { name: 'Equipe do projeto' });
    expect(within(equipe).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Victor Couto · GP', 'Ana Souza · Consultora (você)', 'Bruno Lima · Analista',
    ]);
  });

  it('cenários 3 e 4: nenhuma hora de colega e nenhum valor em reais na tela', () => {
    const { container } = abrir();

    expect(container.textContent).not.toMatch(/R\$/);
    // As únicas horas da tela são as da própria pessoa no mês.
    expect(screen.queryAllByText(/^\d+(,\d+)?\s?h(\/mês)?$/).map((el) => el.textContent)).toEqual(['40 h', '26 h']);
  });

  it('cenário 3: a aba Equipe mostra quem está e o papel, sem horas', () => {
    abrir();
    // Radix ativa a aba no mousedown do botão principal.
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Equipe' }), { button: 0 });

    const painel = screen.getByRole('tabpanel');
    expect(within(painel).getByText('Bruno Lima')).toBeInTheDocument();
    expect(within(painel).getByText('Analista')).toBeInTheDocument();
    expect(painel.textContent).not.toMatch(/\d+\s?h/);
  });

  it('as próprias atividades seguem editáveis; o resto é leitura', async () => {
    abrir('/projects/p1?tab=activities');
    expect(await screen.findByText('Quadro de atividades false')).toBeInTheDocument();
  });

  it('cenário 5: projeto em Planejamento abre a mesma tela, com o aviso', () => {
    estado.projeto = projeto({ portfolio_stage: 'planning' });
    abrir();

    expect(screen.getByRole('status')).toHaveTextContent('Este projeto está sendo planejado.');
    expect(screen.getByRole('tab', { name: 'Visão Geral' })).toBeInTheDocument();
  });

  it('quem não está na equipe não vê o projeto', () => {
    estado.dados = { ...dados(), equipe: dados().equipe.filter((p) => p.employeeId !== 'e-ana') };
    abrir();

    expect(screen.getByText('Você não tem acesso a este projeto')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });
});
