import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PortfolioProject } from '@/hooks/usePortfolioProjects';
import {
  canceladosDoAno,
  linhaDoCancelado,
  separarCancelados,
  totalQueDeixouDeSerRecebido,
} from '@/lib/canceladosDoPortfolio';
import { alertsOf, portfolioKpis } from '@/lib/portfolioBoard';
import type { LinhaDoCancelado } from '@/types/canceladosDoPortfolio';

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));

import { PortfolioCancelados } from '@/components/portfolio/PortfolioCancelados';

/**
 * US-0095, cenários 4 e 5: a aba "Cancelados" do Portfólio pelo ano escolhido, e o cancelado nos
 * números do ano — o recebido conta; carteira ativa, esperado não emitido e pendências, não.
 */

function projeto(campos: Partial<PortfolioProject>): PortfolioProject {
  return {
    id: 'p',
    name: 'Projeto',
    manager_id: 'gp-1',
    start_date: '2026-01-01',
    end_date: '2026-12-31',
    is_continuous: false,
    portfolio_stage: 'value_delivery',
    prospect_id: null,
    total_value: 100_000,
    installments: [],
    ...campos,
  };
}

const parcela = (value: number, status: string, due_date: string) => ({ value, status, due_date });

const ATIVO = projeto({
  id: 'ativo',
  name: 'Ativo',
  total_value: 60_000,
  installments: [parcela(10_000, 'received', '2026-03-10'), parcela(20_000, 'pending', '2026-12-20')],
});
const CANCELADO = projeto({
  id: 'cancelado',
  name: 'Portal Nuno',
  total_value: 90_000,
  cancelled_at: '2026-06-17T12:00:00Z',
  cancelled_by: 'pessoa-9',
  cancellation_reason: 'client_cancellation',
  service_line: 'svc-1',
  client: { id: 'c1', company_name: 'Nuno Ltda', trading_name: 'Nuno.io' },
  installments: [
    parcela(30_000, 'received', '2026-04-10'),
    parcela(15_000, 'invoiced', '2026-06-10'),
    parcela(25_000, 'pending', '2026-08-10'),
    parcela(20_000, 'overdue', '2026-07-10'),
  ],
});
const CANCELADO_EM_2025 = projeto({ id: 'antigo', name: 'Antigo', cancelled_at: '2025-11-03T12:00:00Z' });
const CONCLUIDO = projeto({ id: 'concluido', portfolio_stage: 'completed', total_value: 40_000 });

describe('o quadro e a aba (cenário 4)', () => {
  it('o quadro fica sem o cancelado; a aba, com ele', () => {
    const { ativos, cancelados } = separarCancelados([ATIVO, CANCELADO, CONCLUIDO, CANCELADO_EM_2025]);
    expect(ativos.map((p) => p.id)).toEqual(['ativo', 'concluido']);
    expect(cancelados.map((p) => p.id)).toEqual(['cancelado', 'antigo']);
  });

  it('a aba mostra os cancelados do ano escolhido, pela data do cancelamento', () => {
    expect(canceladosDoAno([CANCELADO, CANCELADO_EM_2025], 2026).map((p) => p.id)).toEqual(['cancelado']);
    expect(canceladosDoAno([CANCELADO, CANCELADO_EM_2025], 2025).map((p) => p.id)).toEqual(['antigo']);
  });

  it('o dia do cancelamento é o de São Paulo: 01:00 UTC de 1º de janeiro ainda é o ano anterior', () => {
    const virada = projeto({ id: 'virada', cancelled_at: '2027-01-01T01:00:00Z' });
    expect(canceladosDoAno([virada], 2026).map((p) => p.id)).toEqual(['virada']);
  });

  it('a linha: cliente, linha, serviço, data, quem cancelou, motivo e o que deixou de ser recebido', () => {
    const linha = linhaDoCancelado(CANCELADO, {
      linhaEServico: () => ({ linha: { nome: 'Produtos Digitais', icone: null, portfolio: 'projetos' }, servico: 'Discovery' }),
      nomeDe: (id) => (id === 'pessoa-9' ? 'Ana Souza' : null),
    } as never);
    expect(linha).toEqual({
      id: 'cancelado',
      projeto: 'Portal Nuno',
      cliente: 'Nuno.io',
      linha: 'Produtos Digitais',
      servico: 'Discovery',
      data: '2026-06-17',
      quemCancelou: 'Ana Souza',
      motivo: 'Cancelamento pelo cliente',
      // As não emitidas (pendente e atrasada): a NF emitida o cliente ainda deve.
      valorQueDeixouDeSerRecebido: 45_000,
    });
  });

  it('sem as parcelas (sem financeiro:ler), a linha não tem valor', () => {
    const semValores = projeto({ id: 'x', cancelled_at: '2026-06-17T12:00:00Z', installments: undefined });
    const linha = linhaDoCancelado(semValores, { linhaEServico: () => null, nomeDe: () => null });
    expect(linha.valorQueDeixouDeSerRecebido).toBeNull();
    expect(linha.cliente).toBe('Cliente não definido');
  });
});

describe('o cancelado nos números do ano (cenário 5)', () => {
  const kpis = portfolioKpis([ATIVO, CANCELADO, CONCLUIDO], 2026);

  it('fora de Em andamento e da carteira ativa', () => {
    expect(kpis.activeCount).toBe(1);
    expect(kpis.activeContract).toBe(60_000);
  });

  it('o recebido do cancelado entra no Recebido no ano', () => {
    expect(kpis.receivedRevenue).toBe(10_000 + 30_000);
  });

  it('do cancelado, o esperado só conta as parcelas emitidas', () => {
    expect(kpis.expectedRevenue).toBe(10_000 + 20_000 + 30_000 + 15_000);
  });

  it('o cancelado não tem pendência, como o concluído', () => {
    expect(alertsOf(CANCELADO, '2026-12-04')).toEqual([]);
    expect(alertsOf(projeto({ installments: [parcela(5_000, 'pending', '2026-01-10')] }), '2026-12-04')).not.toEqual([]);
  });
});

describe('a aba na tela', () => {
  const linhas: LinhaDoCancelado[] = [
    {
      id: 'cancelado',
      projeto: 'Portal Nuno',
      cliente: 'Nuno.io',
      linha: 'Produtos Digitais',
      servico: 'Discovery',
      data: '2026-06-17',
      quemCancelou: 'Ana Souza',
      motivo: 'Cancelamento pelo cliente',
      valorQueDeixouDeSerRecebido: 45_000,
    },
    {
      id: 'outro',
      projeto: 'App Beta',
      cliente: 'Beta',
      linha: null,
      servico: null,
      data: '2026-03-02',
      quemCancelou: null,
      motivo: null,
      valorQueDeixouDeSerRecebido: 5_000,
    },
  ];

  it('com financeiro:ler: a coluna do valor e o total no rodapé', () => {
    render(<PortfolioCancelados linhas={linhas} mostraValores hideValues={false} isLoading={false} />);
    const tabela = screen.getByRole('table', { name: 'Projetos cancelados' });
    expect(within(tabela).getByText('Deixou de ser recebido')).toBeInTheDocument();
    expect(within(tabela).getByText('Ana Souza')).toBeInTheDocument();
    expect(within(tabela).getByText('17/06/2026')).toBeInTheDocument();
    expect(within(tabela).getByText('Total')).toBeInTheDocument();
    expect(within(tabela).getByText(/50\.000,00/)).toBeInTheDocument();
  });

  it('sem financeiro:ler: tudo menos os valores', () => {
    render(<PortfolioCancelados linhas={linhas} mostraValores={false} hideValues={false} isLoading={false} />);
    const tabela = screen.getByRole('table', { name: 'Projetos cancelados' });
    expect(within(tabela).getByText('Portal Nuno')).toBeInTheDocument();
    expect(within(tabela).getByText('Cancelamento pelo cliente')).toBeInTheDocument();
    expect(within(tabela).queryByText('Deixou de ser recebido')).not.toBeInTheDocument();
    expect(within(tabela).queryByText('Total')).not.toBeInTheDocument();
    expect(within(tabela).queryByText(/45\.000/)).not.toBeInTheDocument();
  });

  it('sem cancelado no ano, diz isso', () => {
    render(<PortfolioCancelados linhas={[]} mostraValores hideValues={false} isLoading={false} />);
    expect(screen.getByText('Nenhum projeto cancelado no ano')).toBeInTheDocument();
  });

  it('o olho fechado esconde os valores', () => {
    render(<PortfolioCancelados linhas={linhas} mostraValores hideValues isLoading={false} />);
    expect(screen.queryByText(/45\.000/)).not.toBeInTheDocument();
  });

  it('total = soma do que deixou de ser recebido', () => {
    expect(totalQueDeixouDeSerRecebido(linhas)).toBe(50_000);
  });
});
