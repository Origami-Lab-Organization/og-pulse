import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Portfolio from '@/pages/Portfolio';
import type { PortfolioProject } from '@/hooks/usePortfolioProjects';
import type { CapabilityKey } from '@/lib/access/capabilities';

/**
 * US-0089 — o Portfólio por capacidade, com o quadro, os cards, os indicadores e os filtros de
 * verdade. O banco fica de fora: a lista vem de um `usePortfolioProjects` falso que responde como a
 * consulta (recorte da equipe e, sem `financeiro:ler`, sem valor nem parcelas).
 */

const estado = vi.hoisted(() => ({
  capacidades: [] as string[],
  employee: { id: 'emp-bruno', tenant_id: 't1', isAdmin: false },
  filtros: undefined as undefined | { managerId?: string; comValores?: boolean; equipeDe?: string },
  metasAtivas: undefined as undefined | boolean,
  forecastsAtivos: undefined as undefined | boolean,
}));

// Quem cancelou, na aba Cancelados (US-0095), vem do diretório.
vi.mock('@/hooks/useEmployeeDirectory', () => ({ useEmployeeDirectoryMap: () => ({ byId: new Map(), isLoading: false }) }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ employee: estado.employee, can: (c: string) => estado.capacidades.includes(c) }),
}));
vi.mock('@/contexts/HideValuesContext', () => ({ useHideValuesPreference: () => [false, vi.fn()] }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TooltipProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@dnd-kit/core', () => ({
  DndContext: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DragOverlay: () => null,
  PointerSensor: function PointerSensor() {},
  pointerWithin: vi.fn(),
  useDroppable: () => ({ setNodeRef: vi.fn(), isOver: false }),
  useSensor: vi.fn(() => ({})),
  useSensors: vi.fn(() => []),
}));
vi.mock('@dnd-kit/sortable', () => ({
  SortableContext: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: null, isDragging: false }),
  verticalListSortingStrategy: {},
}));
vi.mock('@dnd-kit/utilities', () => ({ CSS: { Transform: { toString: () => undefined } } }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/hooks/useProjectPlanningReadiness', () => ({ useProjectPlanningReadiness: () => ({ checkCompletionReadiness: vi.fn() }) }));
vi.mock('@/hooks/useProjectPlanning', () => ({ usePlanningReadiness: () => ({ data: undefined }) }));
// A linha de base (US-0094) tem testes próprios; aqui nenhum projeto a tem.
vi.mock('@/hooks/useLinhaDeBase', () => ({ useProjetosComLinhaDeBase: () => ({ data: new Set<string>() }) }));

vi.mock('@/hooks/useRegrasDeRenovacao', () => ({ usePrazoDaRenovacao: () => ({ prazoDe: () => 45, carregando: false }) }));
vi.mock('@/hooks/useCatalogoDosProjetos', () => ({
  useCatalogoDosProjetos: () => ({ services: [], lines: [], linhaEServico: () => undefined, carregando: false }),
}));
// Pendências de encerramento (US-0043) no sino: sem decisão nem entregáveis aqui.
vi.mock('@/hooks/useEncerramento', () => ({ useEncerramentosDoPortfolio: () => ({ data: new Map() }) }));
vi.mock('@/components/catalogo/ServicoDoProjeto', () => ({ ServicoDoProjeto: () => null }));
vi.mock('@/components/catalogo/FiltroDeLinhaEServico', () => ({ FiltroDeLinhaEServico: () => null }));
vi.mock('@/components/layout/SeletorDeAno', () => ({ SeletorDeAno: () => null }));
vi.mock('@/hooks/useAnosComDado', () => ({ useAnosDosProjetos: () => ({ data: undefined }) }));
vi.mock('@/services/clientService', () => ({ clientService: { comProjetoRecente: () => Promise.resolve([]) } }));

vi.mock('@/hooks/usePortfolioGoals', () => ({
  usePortfolioGoals: (_ano: number, opcoes: { ativo?: boolean } = {}) => {
    estado.metasAtivas = opcoes.ativo;
    return { data: opcoes.ativo ? { year: 2026, revenueTarget: 500000, grossMarginTargetPercent: 30 } : undefined };
  },
}));
vi.mock('@/hooks/usePortfolioForecasts', () => ({
  usePortfolioForecasts: (_p: unknown, opcoes: { ativo?: boolean } = {}) => {
    estado.forecastsAtivos = opcoes.ativo;
    return { byProject: new Map(), isLoading: false };
  },
}));

const HOJE = new Date().toISOString().slice(0, 10);
const ANO = HOJE.slice(0, 4);

function projeto(id: string, name: string, managerId: string, extra: Partial<PortfolioProject> = {}): PortfolioProject {
  return {
    id, name, manager_id: managerId, total_value: 120000, start_date: `${ANO}-01-01`, end_date: '2099-12-31',
    is_continuous: false, portfolio_stage: 'value_delivery', prospect_id: null,
    client: { id: `c-${id}`, company_name: `Cliente ${name}`, trading_name: null },
    manager: { id: managerId, nome: `GP de ${name}`, cargo: 'GP' },
    installments: [{ value: 40000, status: 'received', due_date: `${ANO}-02-10` }, { value: 40000, status: 'pending', due_date: '2000-01-10' }],
    ...extra,
  };
}

// O Bruno está na equipe do Compete Minas e é o GP do Plano 2027; a Rota Sul não é dele. A Pedra
// Azul foi cancelada neste ano (US-0095): sai do quadro e aparece na aba Cancelados.
const TODOS = [
  projeto('p-compete', 'Compete Minas', 'emp-lucas'),
  projeto('p-plano', 'Plano 2027', 'emp-bruno'),
  projeto('p-rota', 'Rota Sul', 'emp-lucas'),
  projeto('p-pedra', 'Pedra Azul', 'emp-lucas', {
    cancelled_at: `${ANO}-03-15T12:00:00Z`,
    cancellation_reason: 'budget_constraint',
    installments: [{ value: 30000, status: 'pending', due_date: '2099-01-10' }],
  }),
];
const DA_EQUIPE_DO_BRUNO = new Set(['p-compete']);

/** Como a consulta: recorte da equipe (ou do GP) e, sem `financeiro:ler`, sem valor nem parcelas. */
function responder(filtros: NonNullable<typeof estado.filtros>): PortfolioProject[] {
  const { equipeDe, managerId, comValores = true } = filtros;
  return TODOS
    .filter((p) => !equipeDe || p.manager_id === equipeDe || DA_EQUIPE_DO_BRUNO.has(p.id))
    .filter((p) => !managerId || p.manager_id === managerId)
    .map((p) => (comValores ? p : { ...p, total_value: undefined, installments: undefined }));
}

vi.mock('@/hooks/usePortfolioProjects', () => ({
  usePortfolioProjects: (_busca: string, filtros: NonNullable<typeof estado.filtros>) => {
    estado.filtros = filtros;
    return { isLoading: false, data: responder(filtros) };
  },
  useUpdatePortfolioStage: () => ({ mutate: vi.fn(), isPending: false }),
}));

const COLABORADOR: CapabilityKey[] = ['projeto:ler', 'timesheet-proprio:apontar'];
const GERENTE: CapabilityKey[] = ['projeto:ler', 'projeto:editar', 'portfolio:ler', 'financeiro:ler'];
const PORTFOLIO_SEM_FINANCEIRO: CapabilityKey[] = ['projeto:ler', 'portfolio:ler'];
const FINANCEIRO_SEM_PORTFOLIO: CapabilityKey[] = ['projeto:ler', 'financeiro:ler'];

const tela = () => screen.getByRole('main');

/** Abre a tela e deixa assentar a lista de clientes do filtro (assíncrona). */
async function abrir() {
  render(<Portfolio />);
  await act(async () => {});
}
const nomesDosCards = () => screen.queryAllByRole('heading', { level: 4 }).map((h) => h.textContent);

describe('US-0089 — o Portfólio por capacidade', () => {
  beforeEach(() => {
    estado.employee = { id: 'emp-bruno', tenant_id: 't1', isAdmin: false };
    estado.filtros = undefined;
    estado.metasAtivas = undefined;
    estado.forecastsAtivos = undefined;
  });

  it('cenários 1 e 2 — Colaborador: só os projetos dele, sem indicadores, olho, valor, sino nem alcance', async () => {
    estado.capacidades = COLABORADOR;
    await abrir();

    expect(nomesDosCards().sort()).toEqual(['Compete Minas', 'Plano 2027']);
    expect(estado.filtros).toMatchObject({ equipeDe: 'emp-bruno', managerId: '', comValores: false });

    expect(screen.queryByRole('region', { name: 'Indicadores do portfólio' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ocultar valores/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Alcance' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/pendência/)).not.toBeInTheDocument();
    expect(screen.queryByText('Recebimento')).not.toBeInTheDocument();
    expect(tela()).not.toHaveTextContent('R$');
    expect(estado.metasAtivas).toBe(false);
    expect(estado.forecastsAtivos).toBe(false);

    // O card mostra nome, cliente, GP e datas.
    const card = screen.getByRole('heading', { name: 'Compete Minas' }).closest('div.p-4') as HTMLElement;
    expect(within(card).getByText('Cliente Compete Minas')).toBeInTheDocument();
    expect(within(card).getByText('GP de Compete Minas')).toBeInTheDocument();
    expect(within(card).getByText(/→ 31\/12\/99/)).toBeInTheDocument();
  });

  it('cenário 3 — Gerente: todos os projetos, indicadores, metas, olho, valores e sino, como hoje', async () => {
    estado.capacidades = GERENTE;
    estado.employee = { id: 'emp-lucas', tenant_id: 't1', isAdmin: false };
    await abrir();

    expect(estado.filtros).toMatchObject({ managerId: 'emp-lucas', comValores: true });
    expect(estado.filtros?.equipeDe).toBeUndefined();
    expect(screen.getByRole('region', { name: 'Indicadores do portfólio' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ocultar valores/i })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Alcance' })).toBeInTheDocument();
    expect(screen.getAllByLabelText(/pendência/).length).toBeGreaterThan(0);
    expect(tela()).toHaveTextContent('R$');
    expect(tela()).toHaveTextContent(/da meta/);
    expect(estado.metasAtivas).toBe(true);
    expect(estado.forecastsAtivos).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    expect(nomesDosCards().sort()).toEqual(['Compete Minas', 'Plano 2027', 'Rota Sul']);
  });

  it('portfolio:ler sem financeiro:ler — todos os projetos e o alcance, sem nenhum valor nem metas', async () => {
    estado.capacidades = PORTFOLIO_SEM_FINANCEIRO;
    estado.employee = { id: 'emp-lucas', tenant_id: 't1', isAdmin: false };
    await abrir();

    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    expect(nomesDosCards().sort()).toEqual(['Compete Minas', 'Plano 2027', 'Rota Sul']);
    expect(estado.filtros).toMatchObject({ managerId: '', comValores: false });
    expect(estado.filtros?.equipeDe).toBeUndefined();
    expect(screen.queryByRole('region', { name: 'Indicadores do portfólio' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ocultar valores/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/pendência/)).not.toBeInTheDocument();
    expect(tela()).not.toHaveTextContent('R$');
    expect(estado.metasAtivas).toBe(false);
    expect(estado.forecastsAtivos).toBe(false);
  });

  it('cenário 5 — financeiro:ler sem portfolio:ler: só os projetos dele, com valores e as metas da empresa', async () => {
    estado.capacidades = FINANCEIRO_SEM_PORTFOLIO;
    await abrir();

    expect(nomesDosCards().sort()).toEqual(['Compete Minas', 'Plano 2027']);
    expect(estado.filtros).toMatchObject({ equipeDe: 'emp-bruno', managerId: '', comValores: true });
    expect(screen.queryByRole('group', { name: 'Alcance' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Indicadores do portfólio' })).toBeInTheDocument();
    expect(tela()).toHaveTextContent('R$');
    expect(tela()).toHaveTextContent(/da meta/);
    expect(estado.metasAtivas).toBe(true);
  });

  it('US-0095 — o cancelado sai do quadro e aparece na aba Cancelados, com o valor só para o financeiro', async () => {
    estado.capacidades = GERENTE;
    estado.employee = { id: 'emp-lucas', tenant_id: 't1', isAdmin: false };
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    expect(nomesDosCards()).not.toContain('Pedra Azul');

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Cancelados' }));
    const tabela = await screen.findByRole('table', { name: 'Projetos cancelados' });
    expect(within(tabela).getByText('Pedra Azul')).toBeInTheDocument();
    expect(within(tabela).getByText('Restrição orçamentária')).toBeInTheDocument();
    expect(within(tabela).getByText('Deixou de ser recebido')).toBeInTheDocument();
    expect(within(tabela).getAllByText(/30\.000,00/).length).toBe(2);
  });

  it('US-0095 — sem financeiro:ler, a aba Cancelados mostra tudo menos os valores', async () => {
    estado.capacidades = PORTFOLIO_SEM_FINANCEIRO;
    estado.employee = { id: 'emp-lucas', tenant_id: 't1', isAdmin: false };
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Cancelados' }));
    const tabela = await screen.findByRole('table', { name: 'Projetos cancelados' });
    expect(within(tabela).getByText('Pedra Azul')).toBeInTheDocument();
    expect(within(tabela).queryByText('Deixou de ser recebido')).not.toBeInTheDocument();
    expect(tabela).not.toHaveTextContent('R$');
  });
});
