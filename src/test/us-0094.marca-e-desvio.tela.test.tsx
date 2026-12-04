import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PortfolioCard } from '@/components/portfolio/PortfolioCard';
import { ProjectHeader } from '@/components/projects/detail/ProjectHeader';
import { ProjectPendingPanel } from '@/components/projects/detail/ProjectPendingPanel';
import { LinhaDeBaseDoProjeto } from '@/components/projects/detail/LinhaDeBaseDoProjeto';
import { pendenciaDaLinhaDeBase } from '@/lib/linhaDeBase';
import type { PortfolioProject } from '@/hooks/usePortfolioProjects';
import type { LinhaDeBase } from '@/types/linhaDeBase';
import type { ProjectWithRelations } from '@/types/project';

/**
 * US-0094 — telas: a marca "Sem orçamento" no card e no cabeçalho (cenário 2), a pendência do sino
 * que leva ao planejamento (cenário 5) e a Linha de base × Planejado com o desvio (cenário 7).
 */

const navegar = vi.hoisted(() => vi.fn());

vi.mock('react-router-dom', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useNavigate: () => navegar,
}));
vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/catalogo/ServicoDoProjeto', () => ({ ServicoDoProjeto: () => null }));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => undefined, transform: null, transition: undefined, isDragging: false }),
}));

const cardDoProjeto = (extra: Partial<PortfolioProject> = {}): PortfolioProject => ({
  id: 'p1',
  name: 'Inteligência de Negócio',
  manager_id: 'gp',
  start_date: '2026-11-04',
  end_date: '2027-03-30',
  is_continuous: false,
  portfolio_stage: 'value_delivery',
  prospect_id: null,
  budget_id: null,
  total_value: 25200,
  installments: [],
  ...extra,
});

beforeEach(() => navegar.mockReset());

describe('US-0094 cenário 2 — a marca "Sem orçamento"', () => {
  it('o card do projeto sem orçamento leva a marca', () => {
    render(<PortfolioCard project={cardDoProjeto()} column="value_delivery" today="2026-12-03" semOrcamento />);
    expect(screen.getByText('Sem orçamento')).toBeInTheDocument();
  });

  it('o card do projeto com orçamento não leva (cenário 6)', () => {
    render(<PortfolioCard project={cardDoProjeto({ budget_id: 'orc' })} column="value_delivery" today="2026-12-03" />);
    expect(screen.queryByText('Sem orçamento')).not.toBeInTheDocument();
  });

  it('o cabeçalho do projeto sem orçamento leva a marca ao lado do nome', () => {
    const projeto = { id: 'p1', name: 'Injepol', start_date: '2026-11-04', end_date: '2027-03-30', portfolio_stage: 'value_delivery', cancelled_at: null } as unknown as ProjectWithRelations;
    const { rerender } = render(<ProjectHeader project={projeto} semOrcamento />);
    expect(screen.getByText('Sem orçamento')).toBeInTheDocument();
    rerender(<ProjectHeader project={projeto} />);
    expect(screen.queryByText('Sem orçamento')).not.toBeInTheDocument();
  });
});

describe('US-0094 cenário 5 — a pendência leva ao planejamento', () => {
  const pendencia = pendenciaDaLinhaDeBase({ id: 'p1', portfolio_stage: 'value_delivery', cancelled_at: null }, 'projetos', false);

  it('o sino do card mostra a pendência e o clique no card leva ao planejamento', () => {
    render(<PortfolioCard project={cardDoProjeto()} column="value_delivery" today="2026-12-03" alerts={pendencia} semOrcamento />);
    expect(screen.getByLabelText(/1 pendência: Planejar e fixar a linha de base/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Inteligência de Negócio'));
    expect(navegar).toHaveBeenCalledWith('/projects/p1?tab=planejamento');
  });

  it('sem a pendência, o clique no card abre o projeto', () => {
    render(<PortfolioCard project={cardDoProjeto()} column="value_delivery" today="2026-12-03" />);
    fireEvent.click(screen.getByText('Inteligência de Negócio'));
    expect(navegar).toHaveBeenCalledWith('/projects/p1');
  });

  it('na Visão Geral, a pendência é um link para o planejamento', () => {
    render(<ProjectPendingPanel alerts={pendencia} />);
    expect(screen.getByRole('link', { name: 'Planejar e fixar a linha de base' })).toHaveAttribute('href', '/projects/p1?tab=planejamento');
  });
});

describe('US-0094 cenário 7 — Linha de base × Planejado, com o desvio', () => {
  const linhaDeBase: LinhaDeBase = {
    project_id: 'p1',
    receita_prevista: 30000,
    custo_da_equipe: 10000,
    custos: 1000,
    horas: 60,
    custos_por_categoria: {},
    origem: 'fixar_linha_de_base',
    fixada_em: '2026-12-03T15:00:00Z',
    fixada_por_nome: 'Kauany',
  };

  it('mostra quando e quem fixou, e o desvio da equipe', () => {
    render(<LinhaDeBaseDoProjeto linhaDeBase={linhaDeBase} planejado={{ receita: 30000, equipe: 12000, custos: 1000 }} />);
    expect(screen.getByText(/Fixada em 03\/12\/2026 · Kauany/)).toBeInTheDocument();
    const equipe = screen.getByText('Equipe').closest('tr') as HTMLElement;
    expect(within(equipe).getByText(/\+R\$\s?2\.000,00/)).toBeInTheDocument();
    const receita = screen.getByText('Receita').closest('tr') as HTMLElement;
    expect(within(receita).getByText('—')).toBeInTheDocument();
  });
});
