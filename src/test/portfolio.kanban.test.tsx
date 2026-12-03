import type { ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PortfolioKanbanBoard } from '@/components/portfolio/PortfolioKanbanBoard';
import { PortfolioProject } from '@/hooks/usePortfolioProjects';

const dnd = vi.hoisted(() => ({
  dragEnd: undefined as undefined | ((event: unknown) => unknown),
}));

const updateStageMutate = vi.hoisted(() => vi.fn());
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

  // US-0043, cenário 14: projeto concluído só sai de Concluído pelo "Reabrir projeto", no projeto.
  it('projeto concluido nao sai de Concluido pelo quadro, nem para o admin', async () => {
    renderBoard({ ...baseProject, portfolio_stage: 'completed', completed_date: '2026-02-10' });

    await dropProject('value_delivery');

    expect(updateStageMutate).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({
      description: 'Projeto concluído não sai do Concluído pelo quadro: o admin usa "Reabrir projeto", no projeto.',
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

  // US-0043, cenário 13: concluir é no projeto, com os entregáveis. O card não muda de coluna.
  it('arrastar para Concluido nao conclui e avisa que se conclui no projeto', async () => {
    renderBoard();

    await dropProject('completed');

    expect(updateStageMutate).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Concluir é no projeto',
      description: 'Abra o projeto e conclua por "Concluir projeto", com os entregáveis de encerramento.',
    }));
  });

  it('arrastar sobre um card de Concluido tambem nao conclui', async () => {
    render(
      <PortfolioKanbanBoard
        projects={[baseProject, { ...baseProject, id: 'project-2', portfolio_stage: 'completed', completed_date: '2026-02-10' }]}
        year={2026}
        today={BOARD_TODAY}
        canEditProject={() => true}
      />,
    );

    await dropProject('project-2');

    expect(updateStageMutate).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Concluir é no projeto' }));
  });
});
