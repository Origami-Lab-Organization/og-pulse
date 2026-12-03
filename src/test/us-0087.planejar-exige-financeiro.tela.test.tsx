import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * US-0087 (Victor Couto, 02/12/2026) — planejar exige `financeiro:ler`: sem a capacidade, o GP não
 * conclui o planejamento nem pede a aprovação do admin; o botão de concluir fica desabilitado. O
 * banco recusa os dois caminhos (gatilho de `projects` e policy do pedido, 20261203130500).
 */

const estado = vi.hoisted(() => ({ shortfall: 0 }));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ employee: { id: 'gp-1', tenant_id: 't1', nome: 'Lucas' }, can: () => false }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock('@/hooks/useProjectRoles', () => ({ useProjectAllocations: () => ({ data: [] }) }));
vi.mock('@/hooks/usePlanningFeedback', () => ({ usePlanningJustDone: () => null, useCancelStaleApproval: () => undefined }));
vi.mock('@/hooks/useProjectPlanning', () => ({
  planningApprovalKey: () => ['planning-approval'],
  useProjectPlanning: () => ({
    isLoading: false,
    counts: {},
    approval: null,
    checklist: {
      items: [{ key: 'okrs', label: 'Objetivos', required: true, done: true, summary: '' }],
      requiredDone: 1,
      requiredTotal: 1,
      allRequiredDone: true,
    },
    comparison: {
      planned: { contract: 100, commission: 0, labor: 50, costs: 0, result: 50, margin: 50 },
      budgeted: { contract: 100, commission: 0, labor: 40, costs: 0, result: 60, margin: 60 },
      shortfall: estado.shortfall,
    },
  }),
}));
vi.mock('@/services/projectPlanningService', () => ({
  concludePlanning: vi.fn(), decidePlanningApproval: vi.fn(), notifyPlanning: vi.fn(), requestPlanningApproval: vi.fn(),
}));
vi.mock('@/components/projects/planning/PlanningChecklistWidget', () => ({
  PlanningChecklistWidget: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/projects/planning/PlanningOkrsPanel', () => ({ PlanningOkrsPanel: () => null }));
vi.mock('@/components/projects/planning/PlanningRoadmapPanel', () => ({ PlanningRoadmapPanel: () => null }));
vi.mock('@/components/projects/planning/PlanningTeamPanel', () => ({ PlanningTeamPanel: () => null }));
vi.mock('@/components/projects/planning/PlanningStakeholdersPanel', () => ({ PlanningStakeholdersPanel: () => null }));
vi.mock('@/components/projects/planning/PlanningCostsPanel', () => ({ PlanningCostsPanel: () => null }));
vi.mock('@/components/projects/planning/PlanningDialogs', () => ({ PlanningFinishDialog: () => null, PlanningReturnDialog: () => null }));

import { ProjectPlanningView } from '@/components/projects/planning/ProjectPlanningView';
import type { ProjectWithRelations } from '@/types/project';

const projeto = { id: 'p1', name: 'Plano 2027', manager_id: 'gp-1' } as unknown as ProjectWithRelations;

describe('concluir o planejamento pede financeiro:ler', () => {
  beforeEach(() => {
    estado.shortfall = 0;
  });

  it('GP com a capacidade e dentro do orçado: concluir habilitado', () => {
    render(<ProjectPlanningView project={projeto} canEdit podeVerValores />);
    expect(screen.getByRole('button', { name: 'Concluir planejamento' })).toBeEnabled();
  });

  it('GP sem a capacidade: concluir desabilitado', () => {
    render(<ProjectPlanningView project={projeto} canEdit podeVerValores={false} />);
    expect(screen.getByRole('button', { name: 'Concluir planejamento' })).toBeDisabled();
  });

  it('GP sem a capacidade, abaixo do orçado: não pede aprovação', () => {
    estado.shortfall = 10;
    render(<ProjectPlanningView project={projeto} canEdit podeVerValores={false} />);
    expect(screen.queryByRole('button', { name: 'Pedir aprovação do admin' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Concluir planejamento' })).toBeDisabled();
  });

  it('GP com a capacidade, abaixo do orçado: pede aprovação, como antes', () => {
    estado.shortfall = 10;
    render(<ProjectPlanningView project={projeto} canEdit podeVerValores />);
    expect(screen.getByRole('button', { name: 'Pedir aprovação do admin' })).toBeEnabled();
  });
});
