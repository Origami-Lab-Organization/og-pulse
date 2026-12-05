import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProjectDetail from '@/pages/ProjectDetail';

const authState = vi.hoisted(() => ({
  employee: {
    id: 'manager-1',
    tenant_id: 'tenant-1',
    isAdmin: false,
    is_gerente: true,
  } as {
    id: string;
    tenant_id: string;
    isAdmin: boolean;
    is_gerente: boolean;
  },
  // A tela pergunta capacidade, não papel (ADR-0027). Gerente sem `projeto:gerir-qualquer`
  // vê o detalhe completo e só escreve no projeto que gerencia.
  capabilities: ['projeto:editar'] as string[],
}));

const projectState = vi.hoisted(() => ({
  project: undefined as (ReturnType<typeof makeProject> & { cancelled_at?: string; cancellation_reason?: string }) | undefined,
}));

const allocationState = vi.hoisted(() => ({
  allocations: [] as { employeeId: string }[],
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ id: 'project-1' }),
  useNavigate: () => vi.fn(),
  useSearchParams: () => [new URLSearchParams()],
}));

// A linha de base (US-0094) tem testes próprios; aqui o projeto aberto não a tem.
vi.mock('@/hooks/useLinhaDeBase', () => ({
  useSituacaoDaLinhaDeBase: () => ({ semOrcamento: false, linhaDeBase: null, pendente: false, carregando: false }),
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    employee: authState.employee,
    loading: false,
    can: (required: string | readonly string[]) => {
      const list = typeof required === 'string' ? [required] : required;
      return list.some((key) => authState.capabilities.includes(key));
    },
  }),
}));

vi.mock('@/contexts/HideValuesContext', () => ({
  HideValuesProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  useHideValuesPreference: () => [false, vi.fn()],
}));

vi.mock('@/components/layout/AppLayout', () => ({
  AppLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TooltipProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DropdownMenuContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => (
    <button onClick={onClick}>{children}</button>
  ),
  DropdownMenuSeparator: () => <hr />,
  DropdownMenuTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TabsContent: ({ children }: { children: ReactNode }) => <section>{children}</section>,
  TabsList: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TabsTrigger: ({ children }: { children: ReactNode }) => <button>{children}</button>,
}));

vi.mock('@/components/projects/detail/ProjectHeader', () => ({
  ProjectHeader: ({ actions }: { actions?: ReactNode }) => (
    <header>
      <span>Cabecalho do projeto</span>
      {actions}
    </header>
  ),
}));

vi.mock('@/components/projects/detail/ProjectOverviewTab', () => ({
  ProjectOverviewTab: () => <div>Overview</div>,
}));

vi.mock('@/components/projects/planning/ProjectPlanningView', () => ({
  ProjectPlanningView: () => <div>Planning view</div>,
}));

vi.mock('@/components/projects/detail/ProjectCostsTab', () => ({
  ProjectCostsTab: ({ isEditable, canEditActuals }: { isEditable: boolean; canEditActuals: boolean }) => (
    <div data-testid="costs-permission">{String(isEditable)}-{String(canEditActuals)}</div>
  ),
}));

vi.mock('@/components/projects/detail/ProjectFinancialTab', () => ({
  ProjectFinancialTab: ({ isReadOnly, canManageInstallments }: { isReadOnly: boolean; canManageInstallments: boolean }) => (
    <div data-testid="financial-permission">{String(isReadOnly)}-{String(canManageInstallments)}</div>
  ),
}));

vi.mock('@/components/projects/detail/ProjectOKRsTab', () => ({
  ProjectOKRsTab: ({ isReadOnly }: { isReadOnly: boolean }) => (
    <div data-testid="okrs-readonly">{String(isReadOnly)}</div>
  ),
}));

vi.mock('@/components/projects/detail/ProjectStakeholdersTab', () => ({
  ProjectStakeholdersTab: ({ isReadOnly }: { isReadOnly: boolean }) => (
    <div data-testid="stakeholders-readonly">{String(isReadOnly)}</div>
  ),
}));

vi.mock('@/components/projects/detail/ProjectActivitiesTab', () => ({
  ProjectActivitiesTab: ({ isReadOnly }: { isReadOnly: boolean }) => (
    <div data-testid="activities-readonly">{String(isReadOnly)}</div>
  ),
}));

vi.mock('@/components/projects/ProjectFormDialog', () => ({
  ProjectFormDialog: () => null,
}));

vi.mock('@/components/projects/ProjectRemoveDialog', () => ({
  ProjectRemoveDialog: () => null,
  MarcarComoCancelado: () => null,
}));

// Desfazer o cancelamento (US-0095) tem teste próprio (us-0095.cancelar-e-desfazer.tela.test.tsx).
vi.mock('@/components/projects/detail/cancelamento/DesfazerCancelamento', () => ({
  DesfazerCancelamento: () => <button>Desfazer cancelamento</button>,
}));

// A tela lê a equipe alocada para saber se quem abriu é membro (ADR-0006): o detalhe
// completo é de admin/gerente, mas Atividades e Arquivos também são de quem está no time.
vi.mock('@/components/projects/detail/ProjectRoadmapTab', () => ({
  ProjectRoadmapTab: ({ isReadOnly }: { isReadOnly: boolean }) => (
    <div data-testid="roadmap-readonly">{String(isReadOnly)}</div>
  ),
}));

vi.mock('@/components/projects/detail/EquipeTab', () => ({
  EquipeTab: ({ isReadOnly }: { isReadOnly: boolean }) => (
    <div data-testid="equipe-readonly">{String(isReadOnly)}</div>
  ),
}));

vi.mock('@/components/projects/detail/ProjectFilesTab', () => ({
  ProjectFilesTab: ({ isReadOnly }: { isReadOnly: boolean }) => (
    <div data-testid="files-readonly">{String(isReadOnly)}</div>
  ),
}));

// Sem capacidade de projeto, `/projects/:id` abre a tela do membro (US-0086): testada à parte.
vi.mock('@/components/projects/membro/ProjetoVistoPeloMembro', () => ({
  ProjetoVistoPeloMembro: ({ projectId }: { projectId: string }) => <div>Tela do membro {projectId}</div>,
}));

// Concluir e reabrir no projeto (US-0043) têm teste próprio (encerramento.acoes.test.tsx).
// US-0101: a extensão no projeto (ação e lista) tem teste próprio.
vi.mock('@/components/projects/detail/extensao/NovaOportunidadeDoProjeto', () => ({ NovaOportunidadeDoProjeto: () => null }));
vi.mock('@/components/projects/detail/extensao/ExtensoesDoProjeto', () => ({ ExtensoesDoProjeto: () => null }));
vi.mock('@/components/projects/detail/encerramento/AcoesDeEncerramento', () => ({
  AcoesDeEncerramentoDoProjeto: () => null,
}));

vi.mock('@/hooks/useProjectRoles', () => ({
  useProjectAllocations: () => ({ data: allocationState.allocations, isLoading: false }),
}));

vi.mock('@/hooks/useProjects', () => ({
  useProject: () => ({ data: projectState.project, isLoading: false }),
  useUpdateProject: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteProject: () => ({ mutate: vi.fn(), isPending: false }),
  useCancelarProjeto: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

function makeProject(managerId: string) {
  return {
    id: 'project-1',
    name: 'Projeto Alpha',
    tenant_id: 'tenant-1',
    manager_id: managerId,
    portfolio_stage: 'value_delivery',
    status: 'active',
    members: [],
    client_id: 'client-1',
    start_date: '2026-01-01',
    end_date: '2026-06-30',
    is_continuous: false,
    value_book_url: null,
  };
}

describe('ProjectDetail PM permissions', () => {
  beforeEach(() => {
    authState.employee = {
      id: 'manager-1',
      tenant_id: 'tenant-1',
      isAdmin: false,
      is_gerente: true,
    };
    authState.capabilities = ['projeto:editar'];
    allocationState.allocations = [];
    projectState.project = makeProject('manager-2');
  });

  it('deixa gerente nao-PM em modo leitura no detalhe completo', () => {
    render(<ProjectDetail />);

    expect(screen.queryByText('Editar')).not.toBeInTheDocument();
    expect(screen.getByTestId('okrs-readonly')).toHaveTextContent('true');
    expect(screen.getByTestId('activities-readonly')).toHaveTextContent('true');
  });

  // Regressão do incidente do deploy de PUL-206: sem capacidade confirmada, a tela
  // mostrava só Atividades e Arquivos para quem era admin. O conjunto de abas é
  // consequência da capacidade, então o teste fixa as duas pontas.
  it('quem tem capacidade de projeto ve o detalhe completo', () => {
    // Custos e Financeiro seguem `financeiro:ler` desde a US-0087 (as duas, como o Gerente do seed).
    authState.capabilities = ['projeto:editar', 'financeiro:ler'];
    render(<ProjectDetail />);

    expect(screen.getByText('Visão Geral')).toBeInTheDocument();
    expect(screen.getByText('Financeiro')).toBeInTheDocument();
    expect(screen.getByText('Atividades')).toBeInTheDocument();
  });

  it('sem capacidade de projeto, quem esta alocado ve a tela do membro, sem Custos nem Financeiro (US-0086)', () => {
    authState.capabilities = [];
    allocationState.allocations = [{ employeeId: 'manager-1' }];

    render(<ProjectDetail />);

    expect(screen.getByText('Tela do membro project-1')).toBeInTheDocument();
    expect(screen.queryByText('Financeiro')).not.toBeInTheDocument();
    expect(screen.queryByText('Custos')).not.toBeInTheDocument();
  });

  // US-0085, cenário 3: excluir projeto é do admin de projetos — a mesma pergunta da policy de
  // `projects` DELETE (projeto:editar E projeto:gerir-qualquer). O GP edita, mas não exclui.
  it('o GP do projeto edita, mas nao ve Excluir', () => {
    projectState.project = makeProject('manager-1');

    render(<ProjectDetail />);

    expect(screen.getByText('Editar')).toBeInTheDocument();
    expect(screen.queryByText('Excluir')).not.toBeInTheDocument();
  });

  it('o admin de projetos ve Excluir, mesmo em projeto que nao gere', () => {
    authState.capabilities = ['projeto:editar', 'projeto:gerir-qualquer'];

    render(<ProjectDetail />);

    expect(screen.getByText('Excluir')).toBeInTheDocument();
    // US-0095: o admin também cancela direto, sem passar pela exclusão.
    expect(screen.getByText('Marcar como cancelado')).toBeInTheDocument();
  });

  it('quem so tem pessoa:editar-papel nao ve Excluir: a capacidade e a do banco', () => {
    authState.capabilities = ['projeto:editar', 'pessoa:editar-papel'];
    projectState.project = makeProject('manager-1');

    render(<ProjectDetail />);

    expect(screen.getByText('Editar')).toBeInTheDocument();
    expect(screen.queryByText('Excluir')).not.toBeInTheDocument();
  });

  // US-0095, cenário 3: o GP do projeto ou o admin cancela o projeto em andamento.
  it('o GP do projeto ve Marcar como cancelado; o gerente que nao gere o projeto, nao', () => {
    projectState.project = makeProject('manager-1');
    const { unmount } = render(<ProjectDetail />);
    expect(screen.getByText('Marcar como cancelado')).toBeInTheDocument();
    unmount();

    projectState.project = makeProject('manager-2');
    render(<ProjectDetail />);
    expect(screen.queryByText('Marcar como cancelado')).not.toBeInTheDocument();
  });

  it('projeto concluido ou ja cancelado nao oferece Marcar como cancelado', () => {
    projectState.project = { ...makeProject('manager-1'), portfolio_stage: 'completed' };
    const { unmount } = render(<ProjectDetail />);
    expect(screen.queryByText('Marcar como cancelado')).not.toBeInTheDocument();
    unmount();

    projectState.project = { ...makeProject('manager-1'), cancelled_at: '2026-03-10T12:00:00Z' };
    render(<ProjectDetail />);
    expect(screen.queryByText('Marcar como cancelado')).not.toBeInTheDocument();
  });

  // US-0095, cenário 3: cancelado é marca, mas trava a edição como o concluído (só o admin edita).
  it('o cancelado fica em leitura para o GP, com a faixa Cancelado e o motivo', () => {
    projectState.project = {
      ...makeProject('manager-1'),
      cancelled_at: '2026-03-10T12:00:00Z',
      cancellation_reason: 'client_cancellation',
    };
    render(<ProjectDetail />);

    expect(screen.queryByText('Editar')).not.toBeInTheDocument();
    expect(screen.getByTestId('okrs-readonly')).toHaveTextContent('true');
    expect(screen.getByText('Cancelado')).toBeInTheDocument();
    expect(screen.getByText(/Cancelamento pelo cliente/)).toBeInTheDocument();
  });

  // US-0095, cenário 6: só o admin (projeto:reabrir) desfaz; o GP não vê a ação.
  it('Desfazer cancelamento so para quem tem projeto:reabrir', () => {
    projectState.project = { ...makeProject('manager-1'), cancelled_at: '2026-03-10T12:00:00Z' };
    const { unmount } = render(<ProjectDetail />);
    expect(screen.queryByText('Desfazer cancelamento')).not.toBeInTheDocument();
    unmount();

    authState.capabilities = ['projeto:editar', 'projeto:gerir-qualquer', 'projeto:reabrir'];
    render(<ProjectDetail />);
    expect(screen.getByText('Desfazer cancelamento')).toBeInTheDocument();
  });

  it('projeto sem a marca nao oferece Desfazer cancelamento, nem ao admin', () => {
    authState.capabilities = ['projeto:editar', 'projeto:gerir-qualquer', 'projeto:reabrir'];
    render(<ProjectDetail />);
    expect(screen.queryByText('Desfazer cancelamento')).not.toBeInTheDocument();
  });

  it('permite edicao para o PM do projeto ainda nao concluido', () => {
    projectState.project = makeProject('manager-1');

    render(<ProjectDetail />);

    expect(screen.getByText('Editar')).toBeInTheDocument();
    expect(screen.getByTestId('okrs-readonly')).toHaveTextContent('false');
    expect(screen.getByTestId('activities-readonly')).toHaveTextContent('false');
  });
});
