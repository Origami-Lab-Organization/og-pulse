import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProjectDetail from '@/pages/ProjectDetail';

const searchState = vi.hoisted(() => ({ tab: null as string | null }));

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
  capabilities: ['projeto:editar'] as string[],
}));

const projectState = vi.hoisted(() => ({
  project: undefined as ReturnType<typeof makeProject> | undefined,
}));

const allocationState = vi.hoisted(() => ({
  allocations: [] as { employeeId: string }[],
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ id: 'project-1' }),
  useNavigate: () => vi.fn(),
  useSearchParams: () => [new URLSearchParams(searchState.tab ? { tab: searchState.tab } : {})],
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
  ProjectHeader: ({ actions, extraMeta }: { actions?: ReactNode; extraMeta?: ReactNode }) => (
    <header>
      <span>Cabecalho do projeto</span>
      {extraMeta}
      {actions}
    </header>
  ),
}));

vi.mock('@/components/layout/HideValuesToggle', () => ({
  HideValuesToggle: () => <button>Ocultar valores</button>,
}));

vi.mock('@/components/projects/planning/PlanningHeaderMeta', () => ({
  PlanningHeaderMeta: ({ mostrarValores }: { mostrarValores?: boolean }) => (
    <span data-testid="planning-meta-valores">{String(mostrarValores)}</span>
  ),
}));

vi.mock('@/components/projects/detail/ProjectOverviewTab', () => ({
  ProjectOverviewTab: ({ mostrarValores }: { mostrarValores?: boolean }) => (
    <div data-testid="overview-valores">{String(mostrarValores)}</div>
  ),
}));

vi.mock('@/components/projects/planning/ProjectPlanningView', () => ({
  ProjectPlanningView: ({ podeVerValores }: { podeVerValores?: boolean }) => (
    <div data-testid="planning-valores">{String(podeVerValores)}</div>
  ),
}));

vi.mock('@/components/projects/detail/ProjectCostsTab', () => ({
  ProjectCostsTab: ({ isEditable, canEditActuals }: { isEditable: boolean; canEditActuals: boolean }) => (
    <div data-testid="costs-permission">{String(isEditable)}-{String(canEditActuals)}</div>
  ),
}));

vi.mock('@/components/projects/detail/ProjectFinancialTab', () => ({
  ProjectFinancialTab: ({ isReadOnly, canManageInstallments, canRegisterInstallments }: { isReadOnly: boolean; canManageInstallments: boolean; canRegisterInstallments?: boolean }) => (
    <div data-testid="financial-permission">{String(isReadOnly)}-{String(canManageInstallments)}-{String(canRegisterInstallments)}</div>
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

const formState = vi.hoisted(() => ({
  props: undefined as undefined | { podeVerFinanceiro?: boolean; onSubmit: (data: unknown) => void },
}));

vi.mock('@/components/projects/ProjectFormDialog', () => ({
  ProjectFormDialog: (props: { podeVerFinanceiro?: boolean; onSubmit: (data: unknown) => void }) => {
    formState.props = props;
    return null;
  },
}));

vi.mock('@/components/projects/ProjectRemoveDialog', () => ({
  ProjectRemoveDialog: () => null,
  MarcarComoCancelado: () => null,
}));

// Desfazer o cancelamento (US-0095) tem teste próprio (us-0095.cancelar-e-desfazer.tela.test.tsx).
vi.mock('@/components/projects/detail/cancelamento/DesfazerCancelamento', () => ({
  DesfazerCancelamento: () => <button>Desfazer cancelamento</button>,
}));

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

const mutate = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useProjects', () => ({
  useProject: () => ({ data: projectState.project, isLoading: false }),
  useUpdateProject: () => ({ mutate, isPending: false }),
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


/**
 * US-0087, cenário 1 — Custos, Financeiro, o olho de ocultar valores e os cartões de valor aparecem
 * se, e só se, a pessoa tem `financeiro:ler` (a capacidade da RLS do financeiro). Antes a tela
 * decidia por `pessoa:editar-papel` ou `projeto:editar`.
 */
describe('US-0087 — a tela do projeto segue financeiro:ler', () => {
  beforeEach(() => {
    authState.employee = { id: 'manager-1', tenant_id: 'tenant-1', isAdmin: false, is_gerente: true };
    allocationState.allocations = [];
    projectState.project = makeProject('manager-1');
    searchState.tab = null;
    formState.props = undefined;
    mutate.mockClear();
  });

  it('GP com financeiro:ler vê Custos, Financeiro, o olho e os cartões de valor', () => {
    authState.capabilities = ['projeto:editar', 'financeiro:ler'];
    render(<ProjectDetail />);

    expect(screen.getByText('Custos')).toBeInTheDocument();
    expect(screen.getByText('Financeiro')).toBeInTheDocument();
    expect(screen.getByText('Ocultar valores')).toBeInTheDocument();
    expect(screen.getByTestId('overview-valores')).toHaveTextContent('true');
    expect(screen.getByTestId('costs-permission')).toBeInTheDocument();
    expect(screen.getByTestId('financial-permission')).toBeInTheDocument();
    expect(formState.props?.podeVerFinanceiro).toBe(true);
  });

  it('GP sem financeiro:ler: sem Custos, sem Financeiro, sem o olho e sem cartões de valor', () => {
    authState.capabilities = ['projeto:editar'];
    render(<ProjectDetail />);

    expect(screen.getByText('Visão Geral')).toBeInTheDocument();
    expect(screen.getByText('Equipe')).toBeInTheDocument();
    expect(screen.queryByText('Custos')).not.toBeInTheDocument();
    expect(screen.queryByText('Financeiro')).not.toBeInTheDocument();
    expect(screen.queryByText('Ocultar valores')).not.toBeInTheDocument();
    expect(screen.getByTestId('overview-valores')).toHaveTextContent('false');
    expect(screen.queryByTestId('costs-permission')).not.toBeInTheDocument();
    expect(screen.queryByTestId('financial-permission')).not.toBeInTheDocument();
    // Continua editando os dados do projeto: é `projeto:editar` + GP, a pergunta do UPDATE de projects.
    expect(screen.getByText('Editar')).toBeInTheDocument();
  });

  it('admin de perfis sem financeiro:ler também não vê valor', () => {
    authState.capabilities = ['pessoa:editar-papel', 'projeto:editar', 'projeto:gerir-qualquer'];
    render(<ProjectDetail />);

    expect(screen.queryByText('Custos')).not.toBeInTheDocument();
    expect(screen.queryByText('Financeiro')).not.toBeInTheDocument();
    expect(screen.queryByText('Ocultar valores')).not.toBeInTheDocument();
  });

  it('quem só lê o financeiro abre a tela completa, só leitura, com Custos e Financeiro', () => {
    authState.capabilities = ['financeiro:ler'];
    render(<ProjectDetail />);

    expect(screen.queryByText(/Tela do membro/)).not.toBeInTheDocument();
    expect(screen.getByText('Custos')).toBeInTheDocument();
    expect(screen.getByText('Financeiro')).toBeInTheDocument();
    expect(screen.getByTestId('okrs-readonly')).toHaveTextContent('true');
    expect(screen.queryByText('Editar')).not.toBeInTheDocument();
  });

  it('o financeiro (financeiro:editar + conciliacao:receber), sem gerir o projeto: só leitura, mas registra a parcela', () => {
    authState.capabilities = ['financeiro:ler', 'financeiro:editar', 'conciliacao:receber'];
    projectState.project = makeProject('manager-2');
    render(<ProjectDetail />);

    // só leitura no projeto; nas parcelas, não gere (cria/apaga) mas registra NF e recebimento
    expect(screen.getByTestId('financial-permission')).toHaveTextContent('true-false-true');
    expect(screen.queryByText('Editar')).not.toBeInTheDocument();
  });

  it('o GP com financeiro:editar gere e registra as parcelas; sem financeiro:editar, nenhum dos dois', () => {
    authState.capabilities = ['projeto:editar', 'financeiro:ler', 'financeiro:editar'];
    const { unmount } = render(<ProjectDetail />);
    expect(screen.getByTestId('financial-permission')).toHaveTextContent('false-true-true');
    unmount();

    authState.capabilities = ['projeto:editar', 'financeiro:ler'];
    render(<ProjectDetail />);
    expect(screen.getByTestId('financial-permission')).toHaveTextContent('false-false-false');
  });

  it('o link ?tab=financial de quem não lê o financeiro abre a Visão Geral', () => {
    authState.capabilities = ['projeto:editar'];
    searchState.tab = 'financial';
    render(<ProjectDetail />);

    expect(screen.queryByTestId('financial-permission')).not.toBeInTheDocument();
    expect(screen.getByTestId('overview-valores')).toBeInTheDocument();
  });

  it('salvar a edição sem financeiro:ler não manda valor, condições nem parcelas', () => {
    authState.capabilities = ['projeto:editar'];
    render(<ProjectDetail />);

    expect(formState.props?.podeVerFinanceiro).toBe(false);
    formState.props?.onSubmit({ name: 'Novo nome', managerId: 'manager-1', totalValue: 0, paymentMethod: 'mensal', installmentsCount: 1, dueDay: 10 });
    const enviado = mutate.mock.calls[0][0].updates;
    expect(enviado).toEqual({ name: 'Novo nome', managerId: 'manager-1' });
  });

  it('com financeiro:ler, a edição manda as condições como antes', () => {
    authState.capabilities = ['projeto:editar', 'financeiro:ler'];
    render(<ProjectDetail />);

    formState.props?.onSubmit({ name: 'Novo nome', paymentMethod: 'por_entrega', installmentsCount: 3 });
    expect(mutate.mock.calls[0][0].updates).toEqual({ name: 'Novo nome', paymentMethod: 'por_entrega', installmentsCount: 3 });
  });

  it('no planejamento, o contrato e as parcelas do cabeçalho e a aba Custos seguem financeiro:ler', () => {
    projectState.project = { ...makeProject('manager-1'), portfolio_stage: 'planning', created_at: '2026-01-01' } as ReturnType<typeof makeProject>;

    authState.capabilities = ['projeto:editar'];
    const { unmount } = render(<ProjectDetail />);
    expect(screen.getByTestId('planning-meta-valores')).toHaveTextContent('false');
    expect(screen.getByTestId('planning-valores')).toHaveTextContent('false');
    expect(screen.queryByText('Ocultar valores')).not.toBeInTheDocument();
    unmount();

    authState.capabilities = ['projeto:editar', 'financeiro:ler'];
    render(<ProjectDetail />);
    expect(screen.getByTestId('planning-meta-valores')).toHaveTextContent('true');
    expect(screen.getByTestId('planning-valores')).toHaveTextContent('true');
    expect(screen.getByText('Ocultar valores')).toBeInTheDocument();
  });

  it('sem nenhuma das três capacidades, a tela do membro (US-0086)', () => {
    authState.capabilities = ['timesheet-proprio:apontar'];
    render(<ProjectDetail />);

    expect(screen.getByText('Tela do membro project-1')).toBeInTheDocument();
  });
});
