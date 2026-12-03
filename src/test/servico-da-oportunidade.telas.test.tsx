import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DndContext } from '@dnd-kit/core';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DadosComerciaisDoOrcamento } from '@/components/budgets/DadosComerciaisDoOrcamento';
import { ProspectAdvanceButton } from '@/components/prospeccao/ProspectAdvanceButton';
import { ProspectDealCard } from '@/components/prospeccao/ProspectDealCard';
import { ProspectKanbanCard } from '@/components/prospeccao/ProspectKanbanCard';
import { ProspectWonDialog } from '@/components/prospeccao/ProspectWonDialog';
import { QualificarOportunidadeDialog } from '@/components/prospeccao/servico/QualificarOportunidadeDialog';
import type { ProspectWithCompany } from '@/types/prospect';
import type { CompanyFit } from '@/types/receita';

/**
 * US-0091 — o serviço na Oportunidade, nas telas: qualificar com o de maior fit já escolhido, a
 * recusa do banco com a frase dele, o Ganho de quem não tem serviço, o serviço no card e na ficha, e
 * o orçamento com o serviço da Oportunidade, sem trocar.
 */

const estado = vi.hoisted(() => ({
  fits: null as CompanyFit[] | null,
  orcamentos: [] as Array<{ id: string; status: string; service_id: string | null; final_total?: number }>,
}));

const servicos = vi.hoisted(() => ({
  updateProspectStage: vi.fn(),
  markProspectWon: vi.fn(),
  registrarGanhoComProjeto: vi.fn(async () => 'proj1'),
  toast: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ employee: { id: 'emp-1', tenant_id: 't1' }, can: () => true }),
}));
vi.mock('@/hooks/use-toast', () => ({ toast: servicos.toast, useToast: () => ({ toast: servicos.toast }) }));
vi.mock('@/services/prospectService', () => ({
  updateProspectStage: servicos.updateProspectStage,
  markProspectWon: servicos.markProspectWon,
}));
vi.mock('@/hooks/useServices', () => ({
  useServices: () => ({
    data: [
      { id: 's-mvp', name: 'MVP', serviceLineId: 'l-studio', isActive: true },
      { id: 's-lei', name: 'Lei do Bem', serviceLineId: 'l-fomento', isActive: true },
    ],
  }),
}));
vi.mock('@/hooks/useServiceLines', () => ({
  useServiceLines: () => ({
    data: [
      { id: 'l-studio', name: 'Studio de Produto', isActive: true },
      { id: 'l-fomento', name: 'Fomento', isActive: true },
    ],
  }),
}));
vi.mock('@/hooks/useServiceRevenueModels', () => ({
  useServiceRevenueModels: () => ({
    data: [{ id: 'm-mvp', serviceId: 's-mvp', name: 'Escopo fixo', formas: ['fixed'], isActive: true }],
  }),
}));
vi.mock('@/hooks/useFitDoCatalogo', () => ({
  useFitDoCatalogo: () => ({ projetar: () => estado.fits, servicos: [], grupos: [], linhas: [] }),
}));
vi.mock('@/hooks/useEstadoDoOrcamento', () => ({
  CHAVE_DOS_ORCAMENTOS: 'prospect-budgets',
  useOrcamentosDaOportunidade: () => ({ data: estado.orcamentos, isLoading: false, isError: false, isSuccess: true }),
}));
vi.mock('@/hooks/useProspectDeal', () => ({ useProspectBudget: () => ({ data: null }) }));
vi.mock('@/hooks/useProspectActivities', () => ({ useRegisterActivity: () => ({ mutate: vi.fn(), isPending: false }) }));
vi.mock('@/hooks/useEmployeeDirectory', () => ({ useEmployeeDirectoryMap: () => ({ byId: new Map() }) }));
// O pós-Ganho (criar projeto) não é desta história. Desde a US-0093 o Ganho cria o projeto: aqui o
// GP, as datas e o CNPJ já estão confirmados.
vi.mock('@/hooks/useProjetoDoGanho', () => ({
  useProjetoDoGanho: () => ({
    decisoes: { gpId: 'g1', datas: [], cnpj: '', cnpjConfirmado: false },
    mudar: vi.fn(), parcelas: [], gestores: [], carregando: false, erro: null, pronto: true,
  }),
}));
vi.mock('@/services/ganhoComProjetoService', () => ({ registrarGanhoComProjeto: servicos.registrarGanhoComProjeto }));
vi.mock('@/components/prospeccao/ProspectProjectDialog', () => ({ ProspectProjectDialog: () => null }));

const fit = (serviceId: string, nota: number): CompanyFit => ({ frente: 'studio', serviceId, rotulo: serviceId, nota, motivos: [] });

function oportunidade(extra: Partial<ProspectWithCompany> = {}): ProspectWithCompany {
  return {
    id: 'p1',
    tenant_id: 't1',
    company_id: 'c1',
    title: null,
    contact_id: null,
    contact_name: null,
    contact_role: null,
    contact_email: null,
    contact_phone: null,
    linkedin_url: null,
    instagram_url: null,
    primary_channel: 'email',
    owner_id: null,
    lever: null,
    stage: 'reuniao_feita',
    first_touch_at: null,
    activity_count: 0,
    next_activity_on: null,
    discard_reason: null,
    discarded_at: null,
    won_on: null,
    won_value: null,
    estimated_value: null,
    notes: null,
    service_id: null,
    closed_at: null,
    created_by: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    company: { id: 'c1', name: 'Rodosafra' } as ProspectWithCompany['company'],
    contacts: [],
    ...extra,
  };
}

function comConsultas(children: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return (
    <MemoryRouter>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </MemoryRouter>
  );
}

const seletor = () => screen.getByRole('combobox', { name: 'Serviço' });

beforeEach(() => {
  vi.clearAllMocks();
  estado.fits = null;
  estado.orcamentos = [];
  servicos.updateProspectStage.mockResolvedValue(undefined);
  servicos.markProspectWon.mockResolvedValue(undefined);
});

describe('qualificar a Oportunidade (Cenários 1 e 2)', () => {
  it('o próximo passo "Oportunidade qualificada" abre a escolha do serviço, sem mover direto', () => {
    const onQualify = vi.fn();
    render(comConsultas(<ProspectAdvanceButton prospect={oportunidade()} onPrompt={vi.fn()} onWin={vi.fn()} onQualify={onQualify} />));

    fireEvent.click(screen.getByRole('button', { name: /Oportunidade qualificada/ }));

    expect(onQualify).toHaveBeenCalled();
    expect(servicos.updateProspectStage).not.toHaveBeenCalled();
  });

  it('o seletor já vem com o serviço de maior fit, e qualificar grava etapa e serviço juntos', async () => {
    estado.fits = [fit('s-mvp', 40), fit('s-lei', 72)];
    render(comConsultas(<QualificarOportunidadeDialog prospect={oportunidade()} open onOpenChange={vi.fn()} />));

    expect(seletor()).toHaveTextContent('Fomento › Lei do Bem');
    fireEvent.click(screen.getByRole('button', { name: 'Qualificar' }));

    await waitFor(() => expect(servicos.updateProspectStage).toHaveBeenCalledWith('p1', 'qualificado', undefined, 's-lei'));
  });

  it('sem nota de fit, o seletor vem vazio e não dá para qualificar', () => {
    render(comConsultas(<QualificarOportunidadeDialog prospect={oportunidade()} open onOpenChange={vi.fn()} />));

    expect(seletor()).toHaveTextContent('Escolha');
    expect(screen.getByRole('button', { name: 'Qualificar' })).toBeDisabled();
  });

  it('o serviço que a Oportunidade já tem vem escolhido no lugar do sugerido', () => {
    estado.fits = [fit('s-lei', 72)];
    render(comConsultas(<QualificarOportunidadeDialog prospect={oportunidade({ service_id: 's-mvp' })} open onOpenChange={vi.fn()} />));

    expect(seletor()).toHaveTextContent('Studio de Produto › MVP');
  });

  it('a recusa do banco chega à pessoa com a frase dele (PU001, mensagemParaUsuario)', async () => {
    estado.fits = [fit('s-mvp', 40)];
    const frase = 'Escolha o serviço da Oportunidade para levá-la a Oportunidade qualificada.';
    servicos.updateProspectStage.mockRejectedValue({ code: 'PU001', message: frase });
    const fechar = vi.fn();
    render(comConsultas(<QualificarOportunidadeDialog prospect={oportunidade()} open onOpenChange={fechar} />));

    fireEvent.click(screen.getByRole('button', { name: 'Qualificar' }));

    await waitFor(() =>
      expect(servicos.toast).toHaveBeenCalledWith(expect.objectContaining({ description: frase, variant: 'destructive' })),
    );
    expect(fechar).not.toHaveBeenCalledWith(false);
  });
});

describe('Ganho de quem ainda não tem serviço (Cenário 4)', () => {
  // Desde a US-0092, o Ganho é o aceite do orçamento Enviado e sai de Proposta: é o caso das
  // Oportunidades que o de-para levou a Proposta sem serviço.
  const enviadoSemServico = { id: 'e1', status: 'sent', service_id: null, final_total: 1000 };

  it('pede o serviço, com o de maior fit escolhido, e o grava com o Ganho', async () => {
    estado.fits = [fit('s-mvp', 55)];
    estado.orcamentos = [enviadoSemServico];
    render(comConsultas(<ProspectWonDialog prospect={oportunidade({ stage: 'proposta' })} open onOpenChange={vi.fn()} />));

    expect(seletor()).toHaveTextContent('Studio de Produto › MVP');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar ganho' }));

    await waitFor(() =>
      expect(servicos.registrarGanhoComProjeto).toHaveBeenCalledWith(expect.objectContaining({ prospectId: 'p1', budgetId: 'e1', serviceId: 's-mvp' })),
    );
  });

  it('sem serviço escolhido, não registra', () => {
    estado.orcamentos = [enviadoSemServico];
    render(comConsultas(<ProspectWonDialog prospect={oportunidade({ stage: 'proposta' })} open onOpenChange={vi.fn()} />));

    expect(screen.getByRole('button', { name: 'Registrar ganho' })).toBeDisabled();
  });

  it('quem já tem serviço não vê o seletor', () => {
    render(comConsultas(<ProspectWonDialog prospect={oportunidade({ stage: 'qualificado', service_id: 's-lei' })} open onOpenChange={vi.fn()} />));

    expect(screen.queryByRole('combobox', { name: 'Serviço' })).not.toBeInTheDocument();
  });
});

describe('o serviço no card e na ficha (Cenário 1)', () => {
  it('o card mostra o serviço da Oportunidade', () => {
    const p = oportunidade({ stage: 'qualificado', service_id: 's-lei' });
    render(
      <DndContext>
        <ProspectKanbanCard prospect={p} currentStage="qualificado" emAndamentoPorEmpresa={new Map()} onOpen={vi.fn()} />
      </DndContext>,
    );

    expect(screen.getByText('Fomento › Lei do Bem')).toBeInTheDocument();
  });

  it('a ficha mostra o serviço no Negócio', () => {
    const p = oportunidade({ stage: 'qualificado', service_id: 's-mvp' });
    render(
      comConsultas(
        <ProspectDealCard prospect={p} responsavel={null} diretorio={[]} editando={false} rascunho={{}} definir={() => vi.fn()} podeEditar onEditar={vi.fn()} />,
      ),
    );

    expect(screen.getByText('Serviço')).toBeInTheDocument();
    expect(screen.getByText('Studio de Produto › MVP')).toBeInTheDocument();
  });

  it('na edição, o serviço troca enquanto nenhum orçamento saiu; com um Enviado, trava', () => {
    const p = oportunidade({ stage: 'qualificado', service_id: 's-mvp' });
    const ficha = () => (
      <ProspectDealCard prospect={p} responsavel={null} diretorio={[]} editando rascunho={{ service_id: 's-mvp' }} definir={() => vi.fn()} podeEditar onEditar={vi.fn()} />
    );
    estado.orcamentos = [{ id: 'b1', status: 'draft', service_id: 's-mvp' }];
    const { unmount } = render(comConsultas(ficha()));
    expect(seletor()).toBeEnabled();
    unmount();

    estado.orcamentos = [{ id: 'b1', status: 'sent', service_id: 's-mvp' }];
    render(comConsultas(ficha()));
    expect(seletor()).toBeDisabled();
  });
});

describe('o orçamento segue o serviço da Oportunidade (Cenário 3)', () => {
  const vazio = { linhaId: '', serviceId: '', revenueModelId: '', validUntil: '', parcelas: '1' };

  it('o orçamento novo já vem com o serviço da Oportunidade e o modelo único', async () => {
    const mudar = vi.fn();
    render(<DadosComerciaisDoOrcamento dados={vazio} mudar={mudar} servicoTravado servicoDaOportunidade="s-mvp" />);

    await waitFor(() => expect(mudar).toHaveBeenCalledWith({ serviceId: 's-mvp', revenueModelId: 'm-mvp' }));
  });

  it('linha e serviço não trocam no orçamento da Oportunidade; o modelo, sim', () => {
    const dados = { ...vazio, linhaId: 'l-studio', serviceId: 's-mvp', revenueModelId: 'm-mvp' };
    render(<DadosComerciaisDoOrcamento dados={dados} mudar={vi.fn()} servicoTravado />);

    expect(screen.getByRole('combobox', { name: 'Linha de serviço' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Serviço' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Modelo de receita' })).toBeEnabled();
  });
});
