import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PortfolioKanbanBoard } from '@/components/portfolio/PortfolioKanbanBoard';
import { PortfolioProject } from '@/hooks/usePortfolioProjects';

const dnd = vi.hoisted(() => ({
  dragEnd: undefined as undefined | ((event: unknown) => unknown),
}));

const updateStageMutate = vi.hoisted(() => vi.fn());
const checkCompletionReadiness = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());

vi.mock('@dnd-kit/core', () => ({
  DndContext: ({
    children,
    onDragEnd,
  }: {
    children: ReactNode;
    onDragEnd: (event: unknown) => unknown;
  }) => {
    dnd.dragEnd = onDragEnd;
    return <div>{children}</div>;
  },
  DragOverlay: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  PointerSensor: function PointerSensor() {},
  pointerWithin: vi.fn(),
  useDroppable: () => ({ setNodeRef: vi.fn(), isOver: false }),
  useSensor: vi.fn(() => ({})),
  useSensors: vi.fn((...sensors: unknown[]) => sensors),
}));

vi.mock('@dnd-kit/sortable', () => ({
  SortableContext: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: vi.fn(),
    transform: null,
    transition: null,
    isDragging: false,
  }),
  verticalListSortingStrategy: {},
}));

vi.mock('@dnd-kit/utilities', () => ({
  CSS: {
    Transform: {
      toString: () => undefined,
    },
  },
}));

vi.mock('@/components/ui/alert-dialog', () => ({
  AlertDialog: ({ open, children }: { open: boolean; children: ReactNode }) => (
    open ? <div role="dialog">{children}</div> : null
  ),
  AlertDialogCancel: ({
    children,
    onClick,
  }: {
    children: ReactNode;
    onClick?: () => void;
  }) => <button onClick={onClick}>{children}</button>,
  AlertDialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  AlertDialogDescription: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  AlertDialogFooter: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  AlertDialogHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  AlertDialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TooltipProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    employee: {
      id: 'manager-1',
      tenant_id: 'tenant-1',
      isAdmin: false,
      is_gerente: true,
    },
  }),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast }),
}));

vi.mock('@/hooks/usePortfolioProjects', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/usePortfolioProjects')>(
    '@/hooks/usePortfolioProjects'
  );

  return {
    ...actual,
    useUpdatePortfolioStage: () => ({
      mutate: updateStageMutate,
      isPending: false,
    }),
  };
});

// O card mostra linha e serviço pelo catálogo (US-0048), lido do banco: fora deste teste.
vi.mock('@/components/catalogo/ServicoDoProjeto', () => ({
  ServicoDoProjeto: () => null,
}));

vi.mock('@/hooks/useProjectPlanningReadiness', () => ({
  useProjectPlanningReadiness: () => ({
    checkCompletionReadiness,
  }),
}));

const baseProject: PortfolioProject = {
  id: 'project-1',
  name: 'Projeto Alpha',
  manager_id: 'manager-1',
  total_value: 10000,
  start_date: '2026-01-01',
  end_date: '2026-05-31',
  completed_date: null,
  is_continuous: false,
  portfolio_stage: 'value_delivery',
  prospect_id: null,
  service_line: null,
  client: {
    id: 'client-1',
    company_name: 'Cliente Alpha',
    trading_name: null,
  },
  manager: {
    id: 'manager-1',
    nome: 'Gerente Alpha',
    cargo: 'PM',
  },
  installments: [],
};

// Data fixa: a coluna Encerramento segue a data de fim (US-0035). Em 02/03/2026 o projeto base,
// que termina em 31/05/2026, está em Entrega de Valor (a mais de 20 dias do fim).
const BOARD_TODAY = '2026-03-02';

function renderBoard(
  project: PortfolioProject = baseProject,
  canEditProject: (project: PortfolioProject) => boolean = () => true,
) {
  return render(
    <PortfolioKanbanBoard projects={[project]} year={2026} today={BOARD_TODAY} canEditProject={canEditProject} />,
  );
}

function todayInputValue() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${today.getFullYear()}-${month}-${day}`;
}

async function dropProject(targetId: string) {
  await act(async () => {
    await dnd.dragEnd?.({
      active: { id: 'project-1' },
      over: { id: targetId },
    });
  });
}

describe('PortfolioKanbanBoard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dnd.dragEnd = undefined;
    checkCompletionReadiness.mockResolvedValue({
      ready: true,
      missing: [],
      warnings: [],
      pendingInstallmentsCount: 0,
      totalInstallmentsCount: 0,
      pendingMilestonesCount: 0,
      totalMilestonesCount: 1,
    });
  });

  // US-0035 (27/11/2026): o quadro tem quatro colunas. Apresentação de Resultados e Aprendizado e
  // Case viraram Encerramento, que segue a data de fim: soltar ali avisa e não grava etapa.
  it('soltar em Encerramento avisa que a coluna segue a data de fim e nao grava etapa', async () => {
    renderBoard();

    await dropProject('closing');

    expect(updateStageMutate).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Encerramento segue a data de fim',
    }));
  });

  it('bloqueia movimento quando gerente nao e PM do projeto', async () => {
    renderBoard({ ...baseProject, manager_id: 'manager-2' }, () => false);

    await dropProject('completed');

    expect(updateStageMutate).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Ação não permitida',
    }));
  });

  it('bloqueia movimento de projeto concluido para gerente nao-admin', async () => {
    renderBoard({ ...baseProject, portfolio_stage: 'completed' });

    await dropProject('value_delivery');

    expect(updateStageMutate).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({
      description: 'Apenas administradores podem mover projetos concluídos.',
    }));
  });

  // US-0035, Cenários 1 e 6: etapa antiga aparece em Encerramento e o arrasto para Entrega de
  // Valor continua valendo.
  it('projeto em Aprendizado e Case aparece em Encerramento e volta para Entrega de Valor', async () => {
    renderBoard({ ...baseProject, portfolio_stage: 'learning_case' });

    // Já está em Encerramento: soltar na própria coluna não move nem avisa.
    await dropProject('closing');
    expect(updateStageMutate).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();

    await dropProject('value_delivery');

    expect(updateStageMutate).toHaveBeenCalledWith({
      projectId: 'project-1',
      newStage: 'value_delivery',
    });
  });

  it('abre o modal de data ao tentar concluir', async () => {
    renderBoard();

    await dropProject('completed');

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Concluir projeto?')).toBeInTheDocument();
    expect(screen.getByLabelText('Data real de conclusão')).toHaveAttribute('type', 'date');
    expect(updateStageMutate).not.toHaveBeenCalled();
  });

  it('bloqueia conclusao com etapa do cronograma pendente', async () => {
    // ADR-0038 (855328c2): a prontidão é lida ao abrir o diálogo (avisos) e de novo ao confirmar
    // (bloqueio). Com `Once`, a abertura consumia o cenário pendente e a confirmação via "pronto".
    checkCompletionReadiness.mockResolvedValue({
      ready: false,
      missing: ['Todas as etapas do cronograma concluídas (1 de 2 pendentes)'],
      warnings: [],
      pendingInstallmentsCount: 0,
      totalInstallmentsCount: 0,
      pendingMilestonesCount: 1,
      totalMilestonesCount: 2,
    });
    renderBoard();
    await dropProject('completed');

    fireEvent.click(screen.getByText('Concluir projeto'));

    await waitFor(() => {
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({
        title: 'Projeto não pode ser concluído',
      }));
    });
    expect(updateStageMutate).not.toHaveBeenCalled();
  });

  // ADR-0038: parcela pendente avisa, mas nao bloqueia a conclusao.
  it('avisa e conclui mesmo com parcela pendente', async () => {
    checkCompletionReadiness.mockResolvedValue({
      ready: true,
      missing: [],
      warnings: ['1 de 3 pagamentos ainda não recebidos'],
      pendingInstallmentsCount: 1,
      totalInstallmentsCount: 3,
      pendingMilestonesCount: 0,
      totalMilestonesCount: 1,
    });
    renderBoard();
    await dropProject('completed');

    expect(await screen.findByText(/1 de 3 pagamentos ainda não recebidos/)).toBeInTheDocument();

    const completionDate = todayInputValue();
    fireEvent.change(screen.getByLabelText('Data real de conclusão'), {
      target: { value: completionDate },
    });
    fireEvent.click(screen.getByText('Concluir projeto'));

    await waitFor(() => {
      expect(updateStageMutate).toHaveBeenCalledWith({
        projectId: 'project-1',
        newStage: 'completed',
        completedDate: completionDate,
      });
    });
  });

  it('conclui quando todas as etapas e parcelas estao finalizadas', async () => {
    renderBoard();
    await dropProject('completed');
    const completionDate = todayInputValue();
    fireEvent.change(screen.getByLabelText('Data real de conclusão'), {
      target: { value: completionDate },
    });

    fireEvent.click(screen.getByText('Concluir projeto'));

    await waitFor(() => {
      expect(updateStageMutate).toHaveBeenCalledWith({
        projectId: 'project-1',
        newStage: 'completed',
        completedDate: completionDate,
      });
    });
  });

  it('considera projeto sem parcelas como quitado quando o cronograma esta concluido', async () => {
    // Sem parcelas (ADR-0038): a prontidão é lida ao abrir o diálogo e de novo ao confirmar.
    checkCompletionReadiness.mockResolvedValue({
      ready: true,
      missing: [],
      warnings: [],
      pendingInstallmentsCount: 0,
      totalInstallmentsCount: 0,
      pendingMilestonesCount: 0,
      totalMilestonesCount: 1,
    });
    renderBoard();
    await dropProject('completed');
    const completionDate = todayInputValue();
    fireEvent.change(screen.getByLabelText('Data real de conclusão'), {
      target: { value: completionDate },
    });

    fireEvent.click(screen.getByText('Concluir projeto'));

    await waitFor(() => {
      expect(updateStageMutate).toHaveBeenCalledWith(expect.objectContaining({
        newStage: 'completed',
        completedDate: completionDate,
      }));
    });
  });
});
