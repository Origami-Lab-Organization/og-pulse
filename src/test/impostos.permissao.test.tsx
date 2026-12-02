import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Revisão local do #137 (02/12/2026): lançar o DAS e mudar a alíquota dos orçamentos é de
 * `impostos:editar` (Admin; depois o perfil Administrativo, US-0082). Com só `financeiro:editar`,
 * que o Gerente tem para os projetos dele, a tela fica só de leitura.
 */

const capacidades = vi.hoisted(() => ({ atuais: new Set<string>() }));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ can: (c: string) => capacidades.atuais.has(c) }),
}));
vi.mock('@/hooks/useImpostos', () => ({ useAliquotaVigente: () => ({ data: { aliquota: 6 } }) }));
vi.mock('@/components/layout/AppLayout', () => ({
  AppLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/layout/AcoesDaPagina', () => ({
  AcoesDaPagina: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/financeiro/CartaoDaAliquota', () => ({
  CartaoDaAliquota: ({ podeEditar }: { podeEditar: boolean }) => <div data-testid="aliquota">{String(podeEditar)}</div>,
}));
vi.mock('@/components/financeiro/GuiasDoDas', () => ({
  GuiasDoDas: ({ podeEditar }: { podeEditar: boolean }) => <div data-testid="guias">{String(podeEditar)}</div>,
}));
vi.mock('@/components/financeiro/LancarDasDialog', () => ({ LancarDasDialog: () => null }));
vi.mock('@/components/financeiro/AliquotaDialog', () => ({ AliquotaDialog: () => null }));

import FinanceiroImpostos from '@/pages/FinanceiroImpostos';

beforeEach(() => capacidades.atuais.clear());

describe('Financeiro › Impostos: quem lança o DAS', () => {
  it('com impostos:editar, lança o DAS e edita a alíquota', () => {
    capacidades.atuais.add('financeiro:ler').add('impostos:editar');
    render(<FinanceiroImpostos />);
    expect(screen.getByRole('button', { name: 'Lançar DAS' })).toBeInTheDocument();
    expect(screen.getByTestId('aliquota')).toHaveTextContent('true');
    expect(screen.getByTestId('guias')).toHaveTextContent('true');
  });

  it('só com financeiro:editar (o Gerente), a tela fica só de leitura', () => {
    capacidades.atuais.add('financeiro:ler').add('financeiro:editar');
    render(<FinanceiroImpostos />);
    expect(screen.queryByRole('button', { name: 'Lançar DAS' })).not.toBeInTheDocument();
    expect(screen.getByTestId('aliquota')).toHaveTextContent('false');
    expect(screen.getByTestId('guias')).toHaveTextContent('false');
  });
});
