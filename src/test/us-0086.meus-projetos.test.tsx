import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MyProjects from '@/pages/MyProjects';
import type { MyProjectSummary } from '@/hooks/useMyProjects';

/**
 * US-0086 — Meus Projetos: o card mostra só as horas da pessoa, e todo projeto abre a mesma
 * `/projects/:id`, inclusive o que está em Planejamento (sai o bloqueio da lista).
 */

const navegar = vi.hoisted(() => vi.fn());
const estado = vi.hoisted(() => ({ projetos: [] as MyProjectSummary[] }));

vi.mock('react-router-dom', () => ({ useNavigate: () => navegar }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ employee: { id: 'e-ana', nome: 'Ana Souza' }, can: () => false }),
}));
vi.mock('@/hooks/useMyProjects', () => ({
  useMyProjects: () => ({ data: estado.projetos, isLoading: false }),
}));
vi.mock('@/components/layout/AppLayout', () => ({
  AppLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('@/components/catalogo/ServicoDoProjeto', () => ({ ServicoDoProjeto: () => null }));

function projeto(extra: Partial<MyProjectSummary>): MyProjectSummary {
  return {
    id: 'p1', name: 'Compete Minas', description: null, startDate: '2026-06-01', endDate: '2027-03-31',
    durationMonths: 10, status: 'active', portfolioStage: 'value_delivery', serviceLine: null, isContinuous: false,
    client: null, clientLabel: 'Sebrae', manager: { nome: 'Victor Couto', cargo: 'Diretor' },
    myRole: 'Consultora', myHoursPerMonth: 40, membersCount: 3, members: [],
    totalHoursPlanned: 300, totalHoursActual: 210, nextMilestone: null, assignedActivitiesCount: 0,
    ...extra,
  };
}

describe('US-0086 — Meus Projetos', () => {
  beforeEach(() => {
    navegar.mockClear();
    estado.projetos = [projeto({}), projeto({ id: 'p2', name: 'Plano 2027', portfolioStage: 'planning', status: 'planning' })];
  });

  it('o card mostra as horas da própria pessoa', () => {
    render(<MyProjects />);
    const barra = screen.getAllByRole('progressbar')[0];
    expect(barra).toHaveAccessibleName(/^Minhas horas: 210h lançadas de 300h planejadas/);
  });

  it('o projeto em execução abre /projects/:id, a mesma tela do portfólio', () => {
    render(<MyProjects />);
    fireEvent.click(screen.getByRole('article', { name: 'Compete Minas' }));
    expect(navegar).toHaveBeenCalledWith('/projects/p1');
  });

  it('cenário 5: o projeto em Planejamento abre também, sem o bloqueio da lista', () => {
    render(<MyProjects />);
    fireEvent.click(screen.getByRole('article', { name: 'Plano 2027' }));
    expect(navegar).toHaveBeenCalledWith('/projects/p2');
  });
});
