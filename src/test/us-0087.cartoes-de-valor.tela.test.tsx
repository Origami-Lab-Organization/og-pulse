import { render, screen, within } from '@testing-library/react';
import { addDays, format } from 'date-fns';
import { describe, expect, it, vi } from 'vitest';

/**
 * US-0087, cenário 1 — os cartões de valor da tela do projeto só para quem tem `financeiro:ler`:
 * os indicadores e as "Informações Financeiras" da Visão Geral, o contrato e as parcelas no
 * cabeçalho do planejamento e o resultado planejado em R$ do checklist.
 */

// Se a Visão Geral sem valores chamar qualquer leitura do financeiro, o teste quebra.
const leituraDoFinanceiro = vi.hoisted(() => () => {
  throw new Error('leu o financeiro sem financeiro:ler');
});
vi.mock('@/hooks/useProjectPlannedMargin', () => ({ useProjectPlannedMargin: leituraDoFinanceiro }));
vi.mock('@/hooks/useProjectCommissions', () => ({ useProjectCommissions: leituraDoFinanceiro }));
vi.mock('@/hooks/useFinancialSettings', () => ({ useFinancialSettings: leituraDoFinanceiro }));
vi.mock('@/components/projects/detail/ProjectTeamThisMonth', () => ({
  ProjectTeamThisMonth: () => <section>Equipe do mês</section>,
}));
// O encerramento (US-0043) tem teste próprio; aqui basta saber que ele aparece e que as pendências chegam.
// US-0101: a extensão no projeto (ação e lista) tem teste próprio.
vi.mock('@/components/projects/detail/extensao/NovaOportunidadeDoProjeto', () => ({ NovaOportunidadeDoProjeto: () => null }));
vi.mock('@/components/projects/detail/extensao/ExtensoesDoProjeto', () => ({ ExtensoesDoProjeto: () => null }));
vi.mock('@/components/projects/detail/encerramento/EncerramentoNaVisaoGeral', () => ({
  EncerramentoNaVisaoGeral: () => <section>Bloco do encerramento</section>,
}));
vi.mock('@/hooks/useEncerramento', () => ({
  useSituacaoDoEncerramento: () => ({ portfolioDaLinha: null, prazoDaRenovacao: 45, encerramento: { decisao: null, entregaveis: [] } }),
}));
vi.mock('@/hooks/useProjectPlanning', () => ({ useProjectWonOn: () => ({ data: '2026-11-20' }) }));
vi.mock('@/hooks/useBudgets', () => ({ useBudget: () => ({ data: { budget_number: 'ORC-0042' } }) }));
vi.mock('@/hooks/useBudgetVersions', () => ({ useBudgetVersions: () => ({ data: [{ version_number: 2 }] }) }));

import { ProjectOverviewTab } from '@/components/projects/detail/ProjectOverviewTab';
import { PlanningHeaderMeta } from '@/components/projects/planning/PlanningHeaderMeta';
import { PlanningChecklistPanel } from '@/components/projects/planning/PlanningChecklistPanel';
import { TooltipProvider } from '@/components/ui/tooltip';
import type { ProjectWithRelations } from '@/types/project';
import type { PlanningChecklist, PlanningComparison } from '@/types/projectPlanning';

const projeto = {
  id: 'p1',
  name: 'Compete Minas',
  description: 'Aumentar a competitividade de 40 empresas mineiras.',
  total_value: 480000,
  installments: [{ id: 'i1', installment_number: 1, value: 40000, due_date: '2026-12-10', status: 'pending' }],
  payment_method: null,
  installments_count: null,
  success_fee_percent: null,
  prospect_id: 'op1',
  budget_id: 'b1',
} as unknown as ProjectWithRelations;

describe('Visão Geral sem financeiro:ler', () => {
  it('mostra a descrição e a equipe do mês, sem indicadores, contrato nem condições de pagamento', () => {
    render(<ProjectOverviewTab project={projeto} podeGerir={false} mostrarValores={false} />);

    expect(screen.getByText('Aumentar a competitividade de 40 empresas mineiras.')).toBeInTheDocument();
    expect(screen.getByText('Equipe do mês')).toBeInTheDocument();
    expect(screen.queryByText('Informações Financeiras')).not.toBeInTheDocument();
    expect(screen.queryByText('Valor do Contrato')).not.toBeInTheDocument();
    expect(screen.queryByText('Forma de Pagamento')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/R\$/);
  });
});

describe('Visão Geral sem financeiro:ler, no fim do projeto', () => {
  const dia = (n: number) => format(addDays(new Date(), n), 'yyyy-MM-dd');
  const noFim = {
    ...projeto,
    status: 'active',
    portfolio_stage: 'value_delivery',
    start_date: dia(-200),
    end_date: dia(-2),
    is_billable: true,
    installments: [{ id: 'i1', installment_number: 1, value: 40000, due_date: dia(-10), status: 'pending' }],
  } as unknown as ProjectWithRelations;

  it('o GP decide a renovação e vê as pendências de fase, sem a parcela vencida (que mostra valor)', () => {
    render(<ProjectOverviewTab project={noFim} podeGerir mostrarValores={false} />);

    expect(screen.getByText('Bloco do encerramento')).toBeInTheDocument();
    const pendencias = screen.getByRole('region', { name: 'Pendências e decisões' });
    expect(within(pendencias).getByText(/Decidir a renovação: o projeto termina em/)).toBeInTheDocument();
    expect(within(pendencias).getByText(/e ainda não foi concluído/)).toBeInTheDocument();
    expect(within(pendencias).queryByText(/Parcela/)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/R\$/);
  });
});

describe('cabeçalho do planejamento', () => {
  it('sem financeiro:ler, só a origem (sem contrato nem parcelas)', () => {
    render(<TooltipProvider><PlanningHeaderMeta project={projeto} mostrarValores={false} /></TooltipProvider>);

    expect(screen.getByText(/Ganha em 20\/11\/2026 · ORC-0042 · versão 2/)).toBeInTheDocument();
    expect(screen.queryByText(/parcela/)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/R\$/);
  });

  it('com financeiro:ler, contrato e parcelas como antes', () => {
    render(<TooltipProvider><PlanningHeaderMeta project={projeto} /></TooltipProvider>);

    expect(screen.getByText(/R\$\s?480\.000,00/)).toBeInTheDocument();
    expect(screen.getByText('1 parcela')).toBeInTheDocument();
  });
});

describe('checklist do planejamento', () => {
  const checklist: PlanningChecklist = {
    items: [{ key: 'okrs', label: 'Objetivos', required: true, done: true, summary: '1 objetivo' }],
    requiredDone: 1,
    requiredTotal: 1,
    allRequiredDone: true,
  };
  const comparison: PlanningComparison = {
    planned: { contract: 480000, commission: 0, labor: 200000, costs: 0, result: 280000, margin: 58 },
    budgeted: null,
    shortfall: 0,
  };
  const painel = (mostrarResultado?: boolean) => (
    <PlanningChecklistPanel
      checklist={checklist}
      comparison={comparison}
      cta="conclude"
      activeTab="okrs"
      onSelect={() => undefined}
      justDone={null}
      mostrarResultado={mostrarResultado}
      returnReason={null}
      isBusy={false}
      onConclude={() => undefined}
      onRequestApproval={() => undefined}
      onApprove={() => undefined}
      onReturn={() => undefined}
    />
  );

  it('sem financeiro:ler, sem o resultado planejado em R$; concluir continua lá', () => {
    render(painel(false));

    expect(screen.queryByText('Resultado planejado')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/R\$/);
    expect(screen.getByRole('button', { name: 'Concluir planejamento' })).toBeInTheDocument();
  });

  it('com financeiro:ler, o resultado planejado como antes', () => {
    render(painel());

    expect(screen.getByText('Resultado planejado')).toBeInTheDocument();
    expect(document.body.textContent).toMatch(/R\$/);
  });
});
