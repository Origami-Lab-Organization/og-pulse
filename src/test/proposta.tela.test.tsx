import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProspectWithCompany } from '@/types/prospect';

/**
 * US-0092 na tela: mover para Proposta com o orçamento em Rascunho pergunta se ele já foi enviado
 * (Cenário 2), e o Ganho é o aceite do orçamento enviado, com o valor dele (Cenário 4). Decisões de
 * 03/12/2026: com mais de um Enviado a pessoa escolhe qual foi aceito; com um, confere as condições;
 * "Aceito" na página do orçamento abre o Ganho; o aviso do orçamento vencido ou recusado aparece na
 * ficha com a nova versão e a Perda; o motivo da recusa aparece no orçamento. Decisões de 03/12 (2ª
 * rodada): o Aceito fora de Proposta fica travado com o motivo, e os outros Enviados do Ganho
 * mostram "Outra versão aceita".
 */

const { servicos, toast } = vi.hoisted(() => ({
  servicos: {
    fetchProspectBudgets: vi.fn(),
    enviarOrcamento: vi.fn(async () => undefined),
    updateProspectStage: vi.fn(async () => undefined),
    markProspectWon: vi.fn(async () => undefined),
    fetchProspectById: vi.fn(),
    registrarResposta: vi.fn(async () => undefined),
    novaVersaoDoOrcamento: vi.fn(async () => undefined),
  },
  toast: vi.fn(),
}));
const { registrarGanhoComProjeto } = vi.hoisted(() => ({ registrarGanhoComProjeto: vi.fn(async () => 'proj1') }));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' }, employee: { id: 'e1', tenant_id: 't1' }, can: () => true }),
}));
vi.mock('@/hooks/use-toast', () => ({ toast, useToast: () => ({ toast }) }));
vi.mock('@/services/prospectDealService', () => ({ fetchProspectBudgets: servicos.fetchProspectBudgets }));
vi.mock('@/services/estadoDoOrcamentoService', () => ({
  enviarOrcamento: servicos.enviarOrcamento,
  registrarResposta: servicos.registrarResposta,
  novaVersaoDoOrcamento: servicos.novaVersaoDoOrcamento,
  lerValidadePadrao: vi.fn(async () => 30),
  gravarValidadePadrao: vi.fn(),
  prorrogarOrcamento: vi.fn(),
}));
vi.mock('@/services/prospectService', () => ({
  updateProspectStage: servicos.updateProspectStage,
  markProspectWon: servicos.markProspectWon,
  fetchProspectById: servicos.fetchProspectById,
}));
// O menu do Radix não abre no jsdom: aqui ele é uma lista de botões.
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DropdownMenuContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: (p: { children: ReactNode; onSelect?: () => void; disabled?: boolean; 'aria-describedby'?: string }) => (
    <button type="button" onClick={p.onSelect} disabled={p.disabled} aria-describedby={p['aria-describedby']}>{p.children}</button>
  ),
  DropdownMenuTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
// O catálogo de serviços (US-0091) não é desta história: as Oportunidades daqui já têm serviço.
vi.mock('@/hooks/useServicoDaOportunidade', () => ({
  useServicoSugerido: () => '',
  useServicosParaEscolher: () => [],
  useRotuloDoServico: () => null,
}));
vi.mock('@/hooks/useProspectActivities', () => ({ useRegisterActivity: () => ({ mutate: vi.fn(), isPending: false }) }));
vi.mock('@/components/prospeccao/ProspectProjectDialog', () => ({ ProspectProjectDialog: () => null }));
// Desde a US-0093 o Ganho novo cria o projeto: aqui o GP, as datas e o CNPJ já estão confirmados
// (o diálogo do projeto tem o teste dele em ganho-com-projeto.tela.test.tsx).
const DECISOES = { gpId: 'g1', datas: [], cnpj: '', cnpjConfirmado: false };
vi.mock('@/hooks/useProjetoDoGanho', () => ({
  useProjetoDoGanho: () => ({ decisoes: DECISOES, mudar: vi.fn(), parcelas: [], gestores: [], carregando: false, erro: null, pronto: true }),
}));
vi.mock('@/services/ganhoComProjetoService', () => ({ registrarGanhoComProjeto }));
const ganhoCom = (budgetId: string) =>
  expect.objectContaining({ prospectId: 'p1', budgetId, serviceId: null, gpId: 'g1' });

import { ProspectAdvanceButton } from '@/components/prospeccao/ProspectAdvanceButton';
import { ProspectWonDialog } from '@/components/prospeccao/ProspectWonDialog';
import { AvisoDaPropostaNaFicha, AvisoNoCard } from '@/components/prospeccao/AvisoDaProposta';
import { AcoesDoOrcamento } from '@/components/budgets/AcoesDoOrcamento';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { OrcamentoComEstado } from '@/types/estadoDoOrcamento';

// Com o serviço da Oportunidade (US-0091): a qualificada e a Proposta já o têm; o Ganho não o pede.
const oportunidade = (stage: string, extra: Partial<ProspectWithCompany> = {}) =>
  ({
    id: 'p1',
    stage,
    contact_name: 'Ana',
    primary_channel: 'email',
    won_on: null,
    won_value: null,
    service_id: 's1',
    company: { name: 'ACME' },
    ...extra,
  }) as unknown as ProspectWithCompany;

const orcamento = (id: string, status: string, final_total = 1000, extra: Record<string, unknown> = {}) => ({
  id,
  budget_number: 7,
  versao: 1,
  title: `Orçamento ${id}`,
  status,
  final_total,
  enviado_em: null,
  ...extra,
});

function comConsulta(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Cenário 2: mover para Proposta confirma o envio', () => {
  const avancar = async () => {
    comConsulta(<ProspectAdvanceButton prospect={oportunidade('qualificado')} onPrompt={vi.fn()} onQualify={vi.fn()} onWin={vi.fn()} />);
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

    await waitFor(() => expect(servicos.updateProspectStage).toHaveBeenCalledWith('p1', 'proposta', undefined, undefined));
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
    expect(screen.getByLabelText('Valor do contrato')).toBeDisabled();
    fireEvent.click(registrar);

    // Desde a US-0093, o Ganho e o projeto numa função só; o banco aceita o orçamento e grava o valor dele.
    await waitFor(() => expect(registrarGanhoComProjeto).toHaveBeenCalledWith(ganhoCom('e1')));
    expect(servicos.markProspectWon).not.toHaveBeenCalled();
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

describe('Decisão 4: o Ganho com o orçamento escolhido', () => {
  it('com mais de um Enviado, a pessoa escolhe qual foi aceito; o Ganho leva aquele', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('e1', 'sent', 500), orcamento('e2', 'sent', 900)]);
    comConsulta(<ProspectWonDialog prospect={oportunidade('proposta')} open onOpenChange={vi.fn()} />);

    const escolha = await screen.findByRole('radio', { name: /Orçamento e2/ });
    expect(screen.getByRole('button', { name: 'Registrar ganho' })).toBeDisabled();
    fireEvent.click(escolha);

    expect(await screen.findByLabelText('Condições do orçamento')).toHaveTextContent('Orçamento e2');
    const registrar = screen.getByRole('button', { name: 'Registrar ganho' });
    await waitFor(() => expect(registrar).toBeEnabled());
    fireEvent.click(registrar);

    await waitFor(() => expect(registrarGanhoComProjeto).toHaveBeenCalledWith(ganhoCom('e2')));
  });

  it('com um Enviado só, mostra as condições e os valores dele para conferir, sem escolha', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('e1', 'sent', 1500, { billing_type: 'monthly_fee', duration_months: 6 })]);
    comConsulta(<ProspectWonDialog prospect={oportunidade('proposta')} open onOpenChange={vi.fn()} />);

    const condicoes = await screen.findByLabelText('Condições do orçamento');
    expect(condicoes).toHaveTextContent('#7 · v1 · Orçamento e1');
    expect(condicoes).toHaveTextContent('6 meses');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('aberto pelo orçamento, já vem com ele escolhido', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('e1', 'sent', 500), orcamento('e2', 'sent', 900)]);
    comConsulta(<ProspectWonDialog prospect={oportunidade('proposta')} open onOpenChange={vi.fn()} orcamentoId="e1" />);

    expect(await screen.findByLabelText('Condições do orçamento')).toHaveTextContent('Orçamento e1');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar ganho' }));
    await waitFor(() => expect(registrarGanhoComProjeto).toHaveBeenCalledWith(ganhoCom('e1')));
  });
});

describe('Decisão 4: "Aceito" na página do orçamento abre o Ganho', () => {
  const enviado = { ...orcamento('e1', 'sent', 800), prospect_id: 'p1', valid_until: null } as unknown as OrcamentoComEstado;

  it('da Oportunidade em Proposta, abre o Ganho com o orçamento; fechar não registra nada', async () => {
    servicos.fetchProspectById.mockResolvedValue(oportunidade('proposta'));
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('e1', 'sent', 800)]);
    comConsulta(<MemoryRouter><AcoesDoOrcamento orcamento={enviado} /></MemoryRouter>);

    await waitFor(() => expect(screen.getByRole('button', { name: /Registrar resposta/ })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Aceito' }));

    expect(await screen.findByRole('dialog', { name: 'Registrar ganho' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Condições do orçamento')).toHaveTextContent('Orçamento e1');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(servicos.markProspectWon).not.toHaveBeenCalled();
    expect(servicos.registrarResposta).not.toHaveBeenCalled();
  });

  it.each(['respondeu', 'reuniao_feita', 'qualificado'])(
    'da Oportunidade em "%s", o Aceito fica travado com o motivo: qualificar e enviar antes',
    async (etapa) => {
      servicos.fetchProspectById.mockResolvedValue(oportunidade(etapa));
      comConsulta(<MemoryRouter><AcoesDoOrcamento orcamento={enviado} /></MemoryRouter>);

      await waitFor(() => expect(screen.getByRole('button', { name: /Registrar resposta/ })).toBeEnabled());
      const aceito = screen.getByRole('button', { name: 'Aceito' });
      expect(aceito).toBeDisabled();
      expect(aceito).toHaveAccessibleDescription('Qualifique a Oportunidade e envie o orçamento antes de registrar o aceite.');
      expect(screen.getByRole('button', { name: 'Recusado' })).toBeEnabled();
    },
  );

  it('sem Oportunidade, registra só a resposta, como antes', async () => {
    const solto = { ...enviado, prospect_id: null } as unknown as OrcamentoComEstado;
    comConsulta(<MemoryRouter><AcoesDoOrcamento orcamento={solto} /></MemoryRouter>);

    fireEvent.click(screen.getByRole('button', { name: 'Aceito' }));
    await waitFor(() => expect(servicos.registrarResposta).toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Decisão 6: o motivo da recusa no orçamento', () => {
  it('o orçamento recusado pela Perda mostra o motivo', () => {
    const recusado = { ...orcamento('r1', 'rejected'), motivo_da_recusa: 'sem_resposta', valid_until: null } as unknown as OrcamentoComEstado;
    comConsulta(<MemoryRouter><AcoesDoOrcamento orcamento={recusado} /></MemoryRouter>);

    expect(screen.getByText(/^Motivo: /)).toBeInTheDocument();
  });

  it('o Enviado recusado no Ganho de outro mostra "Outra versão aceita" (decisão de 03/12)', () => {
    const recusado = { ...orcamento('r1', 'rejected'), motivo_da_recusa: 'outra_versao_aceita', valid_until: null } as unknown as OrcamentoComEstado;
    comConsulta(<MemoryRouter><AcoesDoOrcamento orcamento={recusado} /></MemoryRouter>);

    expect(screen.getByText('Motivo: Outra versão aceita')).toBeInTheDocument();
  });
});

describe('Decisão 2: o aviso do orçamento vencido ou recusado', () => {
  const naFicha = (onDescartar = vi.fn(), somenteLeitura = false) =>
    comConsulta(
      <MemoryRouter initialEntries={['/prospeccao']}>
        <Routes>
          <Route
            path="/prospeccao"
            element={<AvisoDaPropostaNaFicha prospect={oportunidade('proposta')} somenteLeitura={somenteLeitura} onDescartar={onDescartar} />}
          />
          <Route path="/budgets/:id/edit" element={<p>editor do orçamento</p>} />
        </Routes>
      </MemoryRouter>,
    );

  it('no card, só a etiqueta', () => {
    render(<AvisoNoCard aviso="vencido" />);
    expect(screen.getByText('Orçamento vencido')).toBeInTheDocument();
  });

  it('na ficha, o aviso com a nova versão e a Perda', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('r1', 'rejected')]);
    const onDescartar = vi.fn();
    naFicha(onDescartar);

    const aviso = await screen.findByRole('status');
    expect(aviso).toHaveTextContent('Orçamento recusado');
    expect(aviso).toHaveTextContent('#7 · v1');
    fireEvent.click(screen.getByRole('button', { name: 'Marcar perda' }));
    expect(onDescartar).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Nova versão' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Criar versão 2' }));
    await waitFor(() => expect(servicos.novaVersaoDoOrcamento).toHaveBeenCalledWith('r1'));
    expect(await screen.findByText('editor do orçamento')).toBeInTheDocument();
  });

  it('com a nova versão em Rascunho, o aviso fica e o caminho é abrir o orçamento', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('r1', 'draft', 1000, { versao: 2, estado_da_versao_anterior: 'expired' })]);
    naFicha();

    expect(await screen.findByRole('status')).toHaveTextContent('Orçamento vencido');
    expect(screen.getByRole('link', { name: 'Abrir orçamento' })).toHaveAttribute('href', '/budgets/r1');
  });

  it('com o orçamento Enviado, sem aviso', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('e1', 'sent'), orcamento('r1', 'rejected')]);
    naFicha();

    await waitFor(() => expect(servicos.fetchProspectBudgets).toHaveBeenCalled());
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('só leitura: o aviso sem os caminhos', async () => {
    servicos.fetchProspectBudgets.mockResolvedValue([orcamento('v1', 'expired')]);
    naFicha(vi.fn(), true);

    expect(await screen.findByRole('status')).toHaveTextContent('Orçamento vencido');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
