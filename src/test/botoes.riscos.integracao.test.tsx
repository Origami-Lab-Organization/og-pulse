import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Padrão de botões (Victor, 02/12/2026), US-0080: o que apagava sem perguntar agora confirma, e a
 * confirmação destrutiva é vermelha. Um caso por área: Comercial (excluir oportunidade), Pessoas e
 * rotina (limpar a semana, cancelar férias), Configurações (excluir papel do Custo da Hora) e
 * Projetos (OKR sem o `confirm()` do navegador).
 */

// O Checkbox do Radix mede o próprio tamanho; o jsdom não tem ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const { excluirOportunidade, limparProjetos, limparAtividades, excluirPapel, excluirOkr, excluirKr } = vi.hoisted(() => ({
  excluirOportunidade: vi.fn(async () => undefined),
  limparProjetos: vi.fn(),
  limparAtividades: vi.fn(),
  excluirPapel: vi.fn(async () => undefined),
  excluirOkr: vi.fn(async () => undefined),
  excluirKr: vi.fn(async () => undefined),
}));

const { mutacao, nada } = vi.hoisted(() => ({
  mutacao: (extra: Record<string, unknown> = {}) => ({ mutate: vi.fn(), mutateAsync: vi.fn(async () => undefined), isPending: false, ...extra }),
  nada: () => null,
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' }, employee: { id: 'e1', jornada_diaria: 8 }, can: () => true }),
}));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));

// ---------- Comercial: a ficha da oportunidade ----------
vi.mock('@/hooks/useProspects', () => ({
  useDeleteProspect: () => mutacao({ mutateAsync: excluirOportunidade }),
  useDesfazerGanho: () => mutacao(),
  useProspects: () => ({ data: [] }),
  useReopenProspect: () => mutacao(),
  useUpdateProspect: () => mutacao(),
  useUpdateProspectStage: () => mutacao(),
}));
vi.mock('@/hooks/useCompanyReceita', () => ({ useSaveCompanyReceita: () => mutacao() }));
vi.mock('@/hooks/useDevolverParaALista', () => ({ useDevolverParaALista: () => mutacao() }));
vi.mock('@/hooks/useEmployeeDirectory', () => ({ useEmployeeDirectory: () => ({ data: [] }) }));
vi.mock('@/hooks/useProspectActivities', () => ({ useProspectActivities: () => ({ data: [], isLoading: false }) }));
vi.mock('@/hooks/useProspectCompanies', () => ({ useSaveCardCompany: () => mutacao() }));
vi.mock('@/hooks/useProspectFiles', () => ({ useProspectFiles: () => ({ data: [], isLoading: false }) }));
vi.mock('@/hooks/useProspectTasks', () => ({ useProspectTasks: () => ({ data: [], isLoading: false }) }));
// O cabeçalho de verdade tem o menu; aqui basta o item que pede a exclusão.
vi.mock('@/components/prospeccao/OpportunityHeader', () => ({
  OpportunityHeader: (props: { onExcluir: () => void }) => (
    <button type="button" onClick={props.onExcluir}>
      Excluir oportunidade
    </button>
  ),
}));
vi.mock('@/components/prospeccao/OpportunityContactsCard', () => ({ OpportunityContactsCard: nada }));
vi.mock('@/components/prospeccao/OpportunityCompanyCard', () => ({ OpportunityCompanyCard: nada }));
vi.mock('@/components/prospeccao/OpportunityNextTask', () => ({ OpportunityNextTask: nada }));
vi.mock('@/components/prospeccao/ProspectDealCard', () => ({ ProspectDealCard: nada }));
vi.mock('@/components/prospeccao/CompanyFitSection', () => ({ CompanyFitSection: nada }));
vi.mock('@/components/prospeccao/CompanyReceitaCard', () => ({ CompanyReceitaCard: nada }));
vi.mock('@/components/prospeccao/FichaDaOportunidade', () => ({ BotoesDeSalvar: nada }));
vi.mock('@/components/prospeccao/estudo/EstudoDaConta', () => ({ EstudoDaConta: nada }));
vi.mock('@/components/prospeccao/ProspectActivityComposer', () => ({ ProspectActivityComposer: nada }));
vi.mock('@/components/prospeccao/ProspectActivityTimeline', () => ({ ProspectActivityTimeline: nada }));
vi.mock('@/components/prospeccao/ProspectFilesPanel', () => ({ ProspectFilesList: nada, ProspectFilesUploader: nada }));
vi.mock('@/components/prospeccao/ProspectProjectDialog', () => ({ ProspectProjectDialog: nada }));
vi.mock('@/components/prospeccao/ProspectTaskComposer', () => ({ ProspectTaskComposer: nada }));
vi.mock('@/components/prospeccao/ProspectTaskTimeline', () => ({ ProspectTaskTimeline: nada }));
vi.mock('@/components/prospeccao/RegisterMeetingDialog', () => ({ RegisterMeetingDialog: nada }));
vi.mock('@/components/prospeccao/servico/QualificarOportunidadeDialog', () => ({ QualificarOportunidadeDialog: nada }));

// ---------- Pessoas e rotina: a timesheet da semana ----------
vi.mock('@/hooks/use-pwa-environment', () => ({ usePwaEnvironment: () => ({ isOnline: true }) }));
vi.mock('@/hooks/useTimesheetOnboarding', () => ({
  useTimesheetOnboarding: () => ({ open: false, canReopen: false, reopen: vi.fn(), dismiss: vi.fn() }),
}));
vi.mock('@/hooks/useMyTimesheetData', () => ({ useMyProjectMemberships: () => ({ data: [], isLoading: false }) }));
vi.mock('@/hooks/useTimesheetData', async (original) => ({
  ...(await original<typeof import('@/hooks/useTimesheetData')>()),
  useTimesheetsByDateRange: () => ({ data: [], isLoading: false }),
}));
vi.mock('@/hooks/useProjectTimesheets', () => ({
  useUpsertTimesheet: () => mutacao(),
  useBatchUpsertTimesheets: () => mutacao(),
  useClearWeekProjectTimesheets: () => mutacao({ mutate: limparProjetos }),
}));
vi.mock('@/hooks/useActivityTimesheets', () => ({
  useUpsertActivityTimesheet: () => mutacao(),
  useActivityTimesheetsByRange: () => ({ data: [] }),
  useClearWeekActivityTimesheets: () => mutacao({ mutate: limparAtividades }),
}));
vi.mock('@/hooks/useMyActivityTypes', () => ({
  useMyActivityTypes: () => ({ data: [{ id: 'a1', name: 'Reunião interna' }], isError: false }),
}));
vi.mock('@/hooks/useTimesheetSubmissions', () => ({ useSubmitAllProjects: () => mutacao() }));
vi.mock('@/hooks/useHorasEsperadasNaSemana', () => ({
  useHorasEsperadasNaSemana: () => ({ data: null }),
  useDiasDeFeriasNaSemana: () => ({ data: new Set<string>() }),
}));
vi.mock('@/hooks/useHolidays', async (original) => ({
  ...(await original<typeof import('@/hooks/useHolidays')>()),
  useHolidays: () => ({ data: [] }),
}));
vi.mock('@/hooks/useTimesheetPrefill', () => ({ useTimesheetPrefill: () => ({}) }));
vi.mock('@/components/timesheets/TimesheetWeekSelector', () => ({ TimesheetWeekSelector: nada }));
vi.mock('@/components/timesheets/GlobalSaveIndicator', () => ({ GlobalSaveIndicator: nada }));
vi.mock('@/components/timesheets/SubmitWeekDialog', () => ({ SubmitAllProjectsDialog: nada }));
vi.mock('@/components/timesheets/weekly/WeeklyGridRow', () => ({ WeeklyGridRow: nada }));
vi.mock('@/components/timesheets/weekly/TimesheetOnboarding', () => ({ TimesheetOnboarding: nada }));

// ---------- Configurações: Custo da Hora ----------
vi.mock('@/hooks/useRoleRates', async () => {
  const { RoleRateStatus: Estado } = await import('@/types/roleRate');
  const papeis = [
    { id: 'c-jr', tenant_id: 't', role_name: 'Consultor', seniority: 'junior', hourly_rate: 120, description: null, is_active: true, status: Estado.ACTIVE, created_at: '', updated_at: '' },
    { id: 'c-sr', tenant_id: 't', role_name: 'Consultor', seniority: 'senior', hourly_rate: 220, description: null, is_active: true, status: Estado.ACTIVE, created_at: '', updated_at: '' },
  ];
  return {
    useRoleRates: () => ({ data: papeis, isLoading: false }),
    useUpdateRoleRate: () => mutacao(),
    useCreateRoleRate: () => mutacao(),
    useCreateMultipleRoleRates: () => mutacao(),
    useDeleteRoleRate: () => mutacao({ mutateAsync: excluirPapel }),
    useSetRoleRateStatus: () => mutacao(),
  };
});
vi.mock('@/components/pricing/RoleRateFormDialog', () => ({ RoleRateFormDialog: nada }));

// ---------- Projetos: OKRs ----------
vi.mock('@/hooks/useProjectOKRs', () => ({
  useProjectOKRs: () => ({
    isLoading: false,
    data: [
      {
        id: 'o1', project_id: 'p1', objective: 'Reduzir o retrabalho', description: null, target_date: null,
        status: 'in_progress', progress_percent: 0, created_at: '', updated_at: '',
        key_results: [
          { id: 'k1', okr_id: 'o1', description: 'Retrabalho abaixo de 5%', target_value: 5, current_value: 8, unit: '%', confidence_level: 'medium', created_at: '', updated_at: '' },
        ],
      },
    ],
  }),
  useDeleteOKR: () => mutacao({ mutateAsync: excluirOkr }),
  useDeleteKeyResult: () => mutacao({ mutateAsync: excluirKr }),
}));
vi.mock('@/components/projects/okrs/OKRFormDialog', () => ({ OKRFormDialog: nada }));
vi.mock('@/components/projects/okrs/KeyResultFormDialog', () => ({ KeyResultFormDialog: nada }));
vi.mock('@/components/projects/okrs/OKRHistoryPopover', () => ({ OKRHistoryPopover: nada }));

import { ProspectDetailDialog } from '@/components/prospeccao/ProspectDetailDialog';
import { WeeklyTimesheetGrid } from '@/components/timesheets/weekly/WeeklyTimesheetGrid';
import { VacationRequestList } from '@/components/vacation/VacationRequestList';
import AdminPrecos from '@/pages/AdminPrecos';
import { ProjectOKRsTab } from '@/components/projects/detail/ProjectOKRsTab';
import type { ProspectWithCompany } from '@/types/prospect';
import type { ProjectWithRelations } from '@/types/project';
import type { VacationRequest } from '@/types/vacation';

/** A confirmação aberta: pergunta como nome, o botão de sair e o verbo em vermelho. */
function confirmacaoVermelha(pergunta: string | RegExp, verbo: string) {
  const dialogo = screen.getByRole('alertdialog', { name: pergunta });
  const botao = within(dialogo).getByRole('button', { name: verbo });
  expect(botao).toHaveClass('bg-destructive');
  expect(botao.className).not.toMatch(/bg-primary\b|destructive\/90/);
  // Ao lado de uma ação que cancela, sair é "Voltar" (padrão de botões, 03/12/2026).
  const sair = /cancel/i.test(verbo) ? 'Voltar' : 'Cancelar';
  return { dialogo, botao, cancelar: within(dialogo).getByRole('button', { name: sair }) };
}

const abrirMenu = (nome: string) => fireEvent.keyDown(screen.getByRole('button', { name: nome }), { key: 'Enter' });

let confirmNativo: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.clearAllMocks();
  confirmNativo = vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => confirmNativo.mockRestore());

describe('Comercial: excluir oportunidade', () => {
  const oportunidade = { id: 'op1', title: null, stage: 'qualificado', company: { name: 'Acme Ltda' } } as unknown as ProspectWithCompany;

  it('pede confirmação em vermelho; Cancelar não exclui; Excluir exclui e fecha a ficha', async () => {
    const onOpenChange = vi.fn();
    render(<ProspectDetailDialog prospect={oportunidade} open onOpenChange={onOpenChange} onDiscard={vi.fn()} onWin={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Excluir oportunidade' }));
    const primeira = confirmacaoVermelha('Excluir “Acme Ltda”?', 'Excluir');
    fireEvent.click(primeira.cancelar);
    expect(excluirOportunidade).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir oportunidade' }));
    await act(async () => fireEvent.click(confirmacaoVermelha('Excluir “Acme Ltda”?', 'Excluir').botao));
    expect(excluirOportunidade).toHaveBeenCalledWith({ id: 'op1' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('Pessoas e rotina: limpar a semana', () => {
  it('Limpar pergunta antes de apagar as horas; só o botão vermelho limpa', async () => {
    render(<WeeklyTimesheetGrid selectedDate={new Date(2026, 10, 25)} onDateChange={vi.fn()} viewMonth={new Date(2026, 10, 1)} onViewMonthChange={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    const { cancelar } = confirmacaoVermelha('Limpar as horas da semana?', 'Limpar');
    fireEvent.click(cancelar);
    expect(limparProjetos).not.toHaveBeenCalled();
    expect(limparAtividades).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    await act(async () => fireEvent.click(confirmacaoVermelha('Limpar as horas da semana?', 'Limpar').botao));
    expect(limparAtividades).toHaveBeenCalledWith({ employeeId: 'e1', weekStart: '2026-11-23', weekEnd: '2026-11-27' });
  });
});

describe('Pessoas e rotina: cancelar férias', () => {
  const pedido = { id: 'v1', start_date: '2027-01-04', end_date: '2027-01-15', days_requested: 12, status: 'pending', approvals: [] } as unknown as VacationRequest;

  it('o rótulo vira "Cancelar solicitação" e confirma em vermelho antes de cancelar', async () => {
    const onCancel = vi.fn();
    render(<VacationRequestList requests={[pedido]} onCancel={onCancel} />);

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar solicitação' }));
    const pergunta = 'Cancelar a solicitação de 04/01/2027 – 15/01/2027?';
    fireEvent.click(confirmacaoVermelha(pergunta, 'Cancelar solicitação').cancelar);
    expect(onCancel).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar solicitação' }));
    await act(async () => fireEvent.click(confirmacaoVermelha(pergunta, 'Cancelar solicitação').botao));
    expect(onCancel).toHaveBeenCalledWith('v1');
  });
});

describe('Configurações: excluir papel do Custo da Hora', () => {
  it('a confirmação de excluir o papel é vermelha, e Cancelar não exclui', async () => {
    render(
      <MemoryRouter>
        <AdminPrecos />
      </MemoryRouter>,
    );
    abrirMenu('Ações de Consultor');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Excluir papel' }));
    const pergunta = 'Excluir Consultor e todas as senioridades?';
    fireEvent.click(confirmacaoVermelha(pergunta, 'Excluir').cancelar);
    expect(excluirPapel).not.toHaveBeenCalled();

    abrirMenu('Ações de Consultor');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Excluir papel' }));
    await act(async () => fireEvent.click(confirmacaoVermelha(pergunta, 'Excluir').botao));
    await waitFor(() => expect(excluirPapel).toHaveBeenCalledTimes(2));
  });
});

describe('Projetos: OKR sem a confirmação nativa do navegador', () => {
  const projeto = { id: 'p1', portfolio_stage: 'execution' } as unknown as ProjectWithRelations;

  it('excluir o objetivo usa a confirmação do sistema, em vermelho', async () => {
    render(<ProjectOKRsTab project={projeto} />);
    abrirMenu('Mais ações de Reduzir o retrabalho');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Excluir' }));
    const { cancelar } = confirmacaoVermelha('Excluir “Reduzir o retrabalho”?', 'Excluir');
    fireEvent.click(cancelar);
    expect(excluirOkr).not.toHaveBeenCalled();

    abrirMenu('Mais ações de Reduzir o retrabalho');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Excluir' }));
    await act(async () => fireEvent.click(confirmacaoVermelha('Excluir “Reduzir o retrabalho”?', 'Excluir').botao));
    expect(excluirOkr).toHaveBeenCalledWith({ id: 'o1', projectId: 'p1' });
    expect(confirmNativo).not.toHaveBeenCalled();
  });

  it('excluir o resultado-chave também', async () => {
    render(<ProjectOKRsTab project={projeto} />);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Retrabalho abaixo de 5%' }));
    await act(async () => fireEvent.click(confirmacaoVermelha('Excluir “Retrabalho abaixo de 5%”?', 'Excluir').botao));
    expect(excluirKr).toHaveBeenCalledWith({ id: 'k1', projectId: 'p1' });
    expect(confirmNativo).not.toHaveBeenCalled();
  });
});
