import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProspectWithCompany } from '@/types/prospect';

/**
 * US-0093 na tela: o Ganho novo pede o GP, confirma as datas das parcelas (o valor não se digita) e
 * o CNPJ de faturamento, que vem com o da matriz, e cria o projeto numa chamada só (Cenários 1 e 2);
 * o Ganho aceito que ficou sem projeto cria o projeto com os mesmos campos; o projeto mostra o CNPJ
 * pendente e deixa informar (Cenário 6).
 */

const { servicos, toast, podeTudo } = vi.hoisted(() => ({
  servicos: {
    fetchProspectBudgets: vi.fn(),
    parcelasDoGanho: vi.fn(),
    gestoresDeProjeto: vi.fn(),
    registrarGanhoComProjeto: vi.fn(async () => 'proj1'),
    criarProjetoDoGanho: vi.fn(async () => 'proj1'),
    informarCnpjDeFaturamento: vi.fn(async () => undefined),
    markProspectWon: vi.fn(async () => undefined),
  },
  toast: vi.fn(),
  podeTudo: { valor: true },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' }, employee: { id: 'e1', tenant_id: 't1' }, can: () => podeTudo.valor }),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }));
vi.mock('@/hooks/use-toast', () => ({ toast, useToast: () => ({ toast }) }));
vi.mock('@/services/prospectDealService', () => ({ fetchProspectBudgets: servicos.fetchProspectBudgets }));
vi.mock('@/services/prospectService', () => ({ markProspectWon: servicos.markProspectWon }));
vi.mock('@/services/ganhoComProjetoService', () => ({
  parcelasDoGanho: servicos.parcelasDoGanho,
  gestoresDeProjeto: servicos.gestoresDeProjeto,
  registrarGanhoComProjeto: servicos.registrarGanhoComProjeto,
  criarProjetoDoGanho: servicos.criarProjetoDoGanho,
  informarCnpjDeFaturamento: servicos.informarCnpjDeFaturamento,
}));
vi.mock('@/hooks/useServicoDaOportunidade', () => ({
  useServicoSugerido: () => '',
  useServicosParaEscolher: () => [],
  useRotuloDoServico: () => null,
}));
// O Select do Radix não abre no jsdom: aqui ele é um <select> nativo, com o mesmo rótulo.
vi.mock('@/components/ui/select', () => ({
  Select: (p: { value: string; onValueChange: (v: string) => void; disabled?: boolean; children: ReactNode }) => (
    <select id="ganho-gp" value={p.value} disabled={p.disabled} onChange={(e) => p.onValueChange(e.target.value)}>
      <option value="">Escolha</option>
      {p.children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => <option value={value}>{children}</option>,
}));

import { ProspectWonDialog } from '@/components/prospeccao/ProspectWonDialog';
import { ProjetoDoGanhoDialog } from '@/components/prospeccao/ganho/ProjetoDoGanhoDialog';
import { CnpjDeFaturamento } from '@/components/projects/detail/CnpjDeFaturamento';

const oportunidade = (extra: Partial<ProspectWithCompany> = {}) =>
  ({
    id: 'p1',
    stage: 'proposta',
    contact_name: 'Ana',
    won_on: null,
    won_value: null,
    service_id: 's1',
    company: { name: 'ACME', cnpj: '93009300000112' },
    ...extra,
  }) as unknown as ProspectWithCompany;

const PARCELAS = [
  { numero: 1, valor: 5000, vencimento: '2027-01-10', emissao: '2026-12-03' },
  { numero: 2, valor: 5000, vencimento: '2027-02-10', emissao: '2027-01-03' },
];

function comConsulta(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  podeTudo.valor = true;
  servicos.fetchProspectBudgets.mockResolvedValue([
    { id: 'b1', budget_number: 7, versao: 1, title: 'Orçamento b1', status: 'sent', final_total: 10000, enviado_em: null },
  ]);
  servicos.parcelasDoGanho.mockResolvedValue(PARCELAS);
  servicos.gestoresDeProjeto.mockResolvedValue([{ id: 'g1', nome: 'Gi Gestora' }]);
});

const abrirGanho = async () => {
  comConsulta(<ProspectWonDialog prospect={oportunidade()} open onOpenChange={vi.fn()} />);
  await screen.findByLabelText('Vencimento da parcela 1');
};

describe('Cenário 2: o Ganho confirma o projeto', () => {
  it('mostra as parcelas do orçamento com o valor fixo e as datas sugeridas, e o CNPJ da matriz', async () => {
    await abrirGanho();
    expect(servicos.parcelasDoGanho).toHaveBeenCalledWith('b1');
    expect(screen.getAllByText(/5\.000,00/)).toHaveLength(2);
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Vencimento da parcela 1')).toHaveValue('2027-01-10');
    expect(screen.getByLabelText('Emissão da NF da parcela 2')).toHaveValue('2027-01-03');
    expect(screen.getByLabelText('CNPJ de faturamento')).toHaveValue('93.009.300/0001-12');
    expect(screen.getByRole('checkbox', { name: 'Confirmado com o cliente' })).not.toBeChecked();
  });

  it('sem o GP o botão trava; CNPJ com dígito errado também trava e avisa', async () => {
    await abrirGanho();
    const registrar = screen.getByRole('button', { name: 'Registrar ganho' });
    expect(registrar).toBeDisabled();
    fireEvent.change(screen.getByLabelText('GP do projeto'), { target: { value: 'g1' } });
    await waitFor(() => expect(registrar).toBeEnabled());

    fireEvent.change(screen.getByLabelText('CNPJ de faturamento'), { target: { value: '93.009.300/0001-13' } });
    expect(screen.getByRole('alert')).toHaveTextContent('CNPJ inválido');
    expect(registrar).toBeDisabled();
  });

  it('emissão da NF depois do vencimento trava o botão', async () => {
    await abrirGanho();
    fireEvent.change(screen.getByLabelText('GP do projeto'), { target: { value: 'g1' } });
    fireEvent.change(screen.getByLabelText('Emissão da NF da parcela 1'), { target: { value: '2027-01-20' } });
    expect(screen.getByRole('button', { name: 'Registrar ganho' })).toBeDisabled();
  });
});

describe('Cenário 1: o Ganho e o projeto num passo só', () => {
  it('registra com o GP, as datas confirmadas (mudadas pela pessoa) e o CNPJ confirmado', async () => {
    const fechar = vi.fn();
    comConsulta(<ProspectWonDialog prospect={oportunidade()} open onOpenChange={fechar} />);
    await screen.findByLabelText('Vencimento da parcela 1');
    fireEvent.change(screen.getByLabelText('GP do projeto'), { target: { value: 'g1' } });
    fireEvent.change(screen.getByLabelText('Vencimento da parcela 1'), { target: { value: '2027-01-15' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Confirmado com o cliente' }));
    fireEvent.click(screen.getByRole('button', { name: 'Registrar ganho' }));

    await waitFor(() =>
      expect(servicos.registrarGanhoComProjeto).toHaveBeenCalledWith({
        prospectId: 'p1',
        wonOn: expect.any(String),
        budgetId: 'b1',
        serviceId: null,
        gpId: 'g1',
        datas: [
          { vencimento: '2027-01-15', emissao: '2026-12-03' },
          { vencimento: '2027-02-10', emissao: '2027-01-03' },
        ],
        cnpj: '93009300000112',
        cnpjConfirmado: true,
      }),
    );
    expect(servicos.markProspectWon).not.toHaveBeenCalled();
    await waitFor(() => expect(fechar).toHaveBeenCalledWith(false));
  });

  it('se o banco recusa, o diálogo fica aberto e a frase do banco aparece', async () => {
    servicos.registrarGanhoComProjeto.mockRejectedValueOnce({ code: 'PU001', message: 'Confirme as 2 parcelas do orçamento.' });
    const fechar = vi.fn();
    comConsulta(<ProspectWonDialog prospect={oportunidade()} open onOpenChange={fechar} />);
    await screen.findByLabelText('Vencimento da parcela 1');
    fireEvent.change(screen.getByLabelText('GP do projeto'), { target: { value: 'g1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar ganho' }));

    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })));
    expect(fechar).not.toHaveBeenCalled();
  });

  it('não há mais a oferta de "Criar projeto" depois do Ganho', async () => {
    await abrirGanho();
    expect(screen.queryByText('Ganho registrado')).not.toBeInTheDocument();
  });

  it('corrigir um Ganho continua no Ganho de sempre, sem os campos do projeto', async () => {
    comConsulta(<ProspectWonDialog prospect={oportunidade({ stage: 'ganho', won_on: '2026-11-13', won_value: 500 })} open onOpenChange={vi.fn()} />);
    expect(screen.queryByLabelText('GP do projeto')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(servicos.markProspectWon).toHaveBeenCalledWith('p1', '2026-11-13', 500, null, null));
    expect(servicos.registrarGanhoComProjeto).not.toHaveBeenCalled();
  });
});

describe('Ganho aceito sem projeto (registrado na janela do deploy)', () => {
  it('cria o projeto com os mesmos campos e a mesma regra, deixando o CNPJ pendente', async () => {
    comConsulta(<ProjetoDoGanhoDialog prospect={oportunidade({ stage: 'ganho' })} budgetId="b1" open onOpenChange={vi.fn()} />);
    await screen.findByLabelText('Vencimento da parcela 1');
    fireEvent.change(screen.getByLabelText('GP do projeto'), { target: { value: 'g1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar projeto' }));

    await waitFor(() =>
      expect(servicos.criarProjetoDoGanho).toHaveBeenCalledWith(
        expect.objectContaining({ prospectId: 'p1', gpId: 'g1', cnpj: '93009300000112', cnpjConfirmado: false }),
      ),
    );
  });
});

describe('Cenário 6: o CNPJ de faturamento no projeto', () => {
  const doGanho = { nasceu_do_ganho: true, cnpj_de_faturamento: '93009300000112', cnpj_de_faturamento_confirmado_em: null };

  it('pendente: mostra o sugerido e deixa informar', async () => {
    comConsulta(<CnpjDeFaturamento projectId="proj1" projeto={doGanho} podeGerir />);
    expect(screen.getByText('Pendente')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Informar' }));
    const campo = await screen.findByLabelText('CNPJ');
    fireEvent.change(campo, { target: { value: '93.009.310/0001-58' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(servicos.informarCnpjDeFaturamento).toHaveBeenCalledWith('proj1', '93009310000158'));
  });

  it('confirmado: sem a pendência; projeto antigo nem mostra o campo', () => {
    const { rerender } = comConsulta(
      <CnpjDeFaturamento projectId="proj1" projeto={{ ...doGanho, cnpj_de_faturamento_confirmado_em: '2026-12-03' }} podeGerir />,
    );
    expect(screen.queryByText('Pendente')).not.toBeInTheDocument();
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <CnpjDeFaturamento projectId="proj1" projeto={{ nasceu_do_ganho: false }} podeGerir />
      </QueryClientProvider>,
    );
    expect(screen.queryByText('CNPJ de faturamento')).not.toBeInTheDocument();
  });

  it('sem poder informar, só lê', () => {
    podeTudo.valor = false;
    comConsulta(<CnpjDeFaturamento projectId="proj1" projeto={doGanho} podeGerir={false} />);
    expect(screen.queryByRole('button', { name: 'Informar' })).not.toBeInTheDocument();
  });
});
