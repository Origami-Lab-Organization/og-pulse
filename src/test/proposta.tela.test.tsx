import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProspectWithCompany } from '@/types/prospect';

/**
 * US-0092 na tela: mover para Proposta com o orçamento em Rascunho pergunta se ele já foi enviado
 * (Cenário 2), e o Ganho é o aceite do orçamento enviado, com o valor dele (Cenário 4).
 */

const { servicos, toast } = vi.hoisted(() => ({
  servicos: {
    fetchProspectBudgets: vi.fn(),
    enviarOrcamento: vi.fn(async () => undefined),
    updateProspectStage: vi.fn(async () => undefined),
    markProspectWon: vi.fn(async () => undefined),
  },
  toast: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' }, employee: { id: 'e1', tenant_id: 't1' }, can: () => true }),
}));
vi.mock('@/hooks/use-toast', () => ({ toast, useToast: () => ({ toast }) }));
vi.mock('@/services/prospectDealService', () => ({ fetchProspectBudgets: servicos.fetchProspectBudgets }));
vi.mock('@/services/estadoDoOrcamentoService', () => ({ enviarOrcamento: servicos.enviarOrcamento }));
vi.mock('@/services/prospectService', () => ({
  updateProspectStage: servicos.updateProspectStage,
  markProspectWon: servicos.markProspectWon,
}));
vi.mock('@/hooks/useProspectActivities', () => ({ useRegisterActivity: () => ({ mutate: vi.fn(), isPending: false }) }));
vi.mock('@/components/prospeccao/ProspectProjectDialog', () => ({ ProspectProjectDialog: () => null }));

import { ProspectAdvanceButton } from '@/components/prospeccao/ProspectAdvanceButton';
import { ProspectWonDialog } from '@/components/prospeccao/ProspectWonDialog';

const oportunidade = (stage: string, extra: Partial<ProspectWithCompany> = {}) =>
  ({ id: 'p1', stage, contact_name: 'Ana', primary_channel: 'email', won_on: null, won_value: null, company: { name: 'ACME' }, ...extra }) as unknown as ProspectWithCompany;

const orcamento = (id: string, status: string, final_total = 1000) => ({ id, title: `Orçamento ${id}`, status, final_total, enviado_em: null });

function comConsulta(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Cenário 2: mover para Proposta confirma o envio', () => {
  const avancar = async () => {
    comConsulta(<ProspectAdvanceButton prospect={oportunidade('qualificado')} onPrompt={vi.fn()} onWin={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Proposta/ }));
  };

  it('com só o Rascunho, pergunta se o orçamento já foi enviado; confirmando, ele vira Enviado', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('r1', 'draft')]);
    await avancar();

    expect(await screen.findByText('O orçamento já foi enviado ao cliente?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como enviado' }));

    await waitFor(() => expect(servicos.enviarOrcamento).toHaveBeenCalledWith('r1', null));
    expect(servicos.updateProspectStage).not.toHaveBeenCalled();
  });

  it('não confirmando, nada muda: o card fica onde estava', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('r1', 'draft')]);
    await avancar();

    await screen.findByText('O orçamento já foi enviado ao cliente?');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByText('O orçamento já foi enviado ao cliente?')).not.toBeInTheDocument());
    expect(servicos.enviarOrcamento).not.toHaveBeenCalled();
    expect(servicos.updateProspectStage).not.toHaveBeenCalled();
  });

  it('com o orçamento já Enviado, move sem perguntar', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('e1', 'sent')]);
    await avancar();

    await waitFor(() => expect(servicos.updateProspectStage).toHaveBeenCalledWith('p1', 'proposta', undefined));
    expect(screen.queryByText('O orçamento já foi enviado ao cliente?')).not.toBeInTheDocument();
  });

  it('sem orçamento, o card não entra: o banco recusa e a frase dele vai para a tela', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([]);
    servicos.updateProspectStage.mockRejectedValueOnce({ code: 'PU001', message: 'Para ir para Proposta, envie o orçamento ao cliente.' });
    await avancar();

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: 'Para ir para Proposta, envie o orçamento ao cliente.', variant: 'destructive' })),
    );
    expect(servicos.enviarOrcamento).not.toHaveBeenCalled();
  });
});

describe('Cenário 4: Ganho é o aceite do orçamento enviado', () => {
  it('só com Rascunho, o Ganho é recusado na tela com a frase para a pessoa', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('r1', 'draft')]);
    comConsulta(<ProspectWonDialog prospect={oportunidade('proposta')} open onOpenChange={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Sem orçamento enviado ao cliente, não há Ganho.');
    expect(screen.getByRole('button', { name: 'Registrar ganho' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Registrar sem valor' })).not.toBeInTheDocument();
  });

  it('com o orçamento enviado, o Ganho leva o valor dele (o banco o aceita no mesmo passo)', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('e1', 'sent', 12345.67), orcamento('r1', 'draft', 1)]);
    comConsulta(<ProspectWonDialog prospect={oportunidade('proposta')} open onOpenChange={vi.fn()} />);

    const registrar = screen.getByRole('button', { name: 'Registrar ganho' });
    await waitFor(() => expect(registrar).toBeEnabled());
    expect(screen.getByLabelText('Valor vendido')).toBeDisabled();
    fireEvent.click(registrar);

    await waitFor(() => expect(servicos.markProspectWon).toHaveBeenCalledWith('p1', expect.any(String), 12345.67));
  });

  it('corrigir um Ganho que já existe continua como antes (valor digitado, e "sem valor" possível)', async () => {
    comConsulta(
      <ProspectWonDialog prospect={oportunidade('ganho', { won_on: '2026-11-13', won_value: 500 })} open onOpenChange={vi.fn()} />,
    );

    expect(screen.getByLabelText('Valor vendido')).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Registrar sem valor' })).toBeInTheDocument();
    expect(servicos.fetchProspectBudgets).not.toHaveBeenCalled();
  });
});
