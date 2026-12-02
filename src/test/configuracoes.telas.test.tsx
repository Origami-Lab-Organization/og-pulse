import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { avaliarConfiguracao } from '@/lib/configuracoes/minimoParaFuncionar';
import { hasAnyCapability, type CapabilityRequirement } from '@/lib/access/capabilities';
import type { ContagensDeConfiguracao, EstadoDaConfiguracao } from '@/types/configuracao';
import { RegimeTributario } from '@/types/regimeTributario';

/** US-0065: avatar (cenários 1, 2, 5 e 7), Visão geral (3, 4, 5) e Minha conta (7). */

const auth = {
  capabilities: ['configuracao:editar', 'catalogo:editar', 'integracoes:gerir'] as string[],
  employee: { id: 'e1', nome: 'Marina Costa', email: 'marina@empresa.com.br', cargo: 'Consultora', jornada_diaria: 8, tenant_id: 't1', isAdmin: true, is_gerente: false },
};
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    employee: auth.employee,
    user: { id: 'u1', last_sign_in_at: '2026-11-30T13:05:00Z' },
    signOut: vi.fn(),
    can: (r: CapabilityRequirement) => hasAnyCapability(auth.capabilities, r),
  }),
}));

const hook: { estado: EstadoDaConfiguracao | undefined; isLoading: boolean; isError: boolean } = {
  estado: undefined,
  isLoading: false,
  isError: false,
};
vi.mock('@/hooks/useConfiguracaoMinima', () => ({
  CONFIGURACAO_MINIMA_KEY: 'configuracao-minima',
  useConfiguracaoMinima: () => ({ ...hook, podeConfigurar: hasAnyCapability(auth.capabilities, 'configuracao:editar') }),
}));

// Conta pronta mostra o painel (US-0068); aqui só interessa o kanban, que fica em "Ver itens".
vi.mock('@/hooks/usePainelDaConta', () => ({ usePainelDaConta: () => ({ data: undefined, isLoading: true, isError: false }) }));
vi.mock('@/hooks/useSuperAdmin', () => ({ useSuperAdmin: () => ({ superAdminId: null, souSuperAdmin: false }) }));
vi.mock('@/hooks/useEmpresa', () => ({ useMeuCadastroNoTime: () => ({ data: null }) }));
vi.mock('@/hooks/useEmployeeDirectory', () => ({ useEmployeeDirectoryMap: () => ({ byId: new Map() }) }));
vi.mock('@/hooks/useAccessProfiles', () => ({ useProfileNameForUser: () => ({ data: 'Admin' }) }));
const openOnboarding = vi.fn();
vi.mock('@/components/onboarding/OnboardingProvider', () => ({ useOnboardingModal: () => ({ openOnboarding }) }));
vi.mock('@/components/layout/AppLayout', () => ({
  AppLayout: ({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {actions}
      {children}
    </div>
  ),
}));

import { UserMenu } from '@/components/layout/UserMenu';
import ConfiguracoesVisaoGeral from '@/pages/ConfiguracoesVisaoGeral';
import MinhaConta from '@/pages/MinhaConta';

const TUDO: ContagensDeConfiguracao = {
  perfis: 4, excecoes: 0, servicosCompletos: 3, servicosCadastrados: 3, precosComValor: 2, precosCadastrados: 2, financeiroVigente: 1,
  regimeTributario: RegimeTributario.SIMPLES, impostosInformados: true, centrosAtivos: 3, feriadosDoAno: 12, atividadesAtivas: 5,
  contaAzulConectada: false, empresaFaltando: 0, empresaObrigatorios: 9, cadastroCompleto: true, cadastroComecado: true,
};
const estadoCom = (c: Partial<ContagensDeConfiguracao>) =>
  avaliarConfiguracao({ ...TUDO, ...c }, (r) => hasAnyCapability(auth.capabilities, r), 2026);

function Onde() {
  return <div data-testid="onde">{useLocation().pathname}</div>;
}

function abrir(ui: ReactNode, path = '/x') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={path} element={ui} />
        <Route path="*" element={<Onde />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Abre pelo teclado: no jsdom o Radix não abre pelo ponteiro, e Enter é o caminho acessível. */
function abrirMenuDaConta() {
  const botao = screen.getByRole('button', { name: /Menu da conta/ });
  fireEvent.keyDown(botao, { key: 'Enter' });
  return botao;
}

beforeEach(() => {
  auth.capabilities = ['configuracao:editar', 'catalogo:editar', 'integracoes:gerir'];
  hook.estado = undefined;
  hook.isLoading = false;
  hook.isError = false;
  openOnboarding.mockClear();
});

describe('avatar', () => {
  it('cenário 2: com pendências, o avatar avisa e Configurações mostra quantas', () => {
    hook.estado = estadoCom({ precosComValor: 0, financeiroVigente: 0 });
    abrir(<UserMenu />);
    const botao = abrirMenuDaConta();
    expect(botao).toHaveAccessibleName('Menu da conta, 2 pendências nas configurações');
    const item = screen.getByRole('menuitem', { name: /Configurações/ });
    expect(within(item).getByText('2')).toBeInTheDocument();
  });

  it('cenário 5: conta pronta, sem aviso e sem número', () => {
    hook.estado = estadoCom({});
    abrir(<UserMenu />);
    const botao = abrirMenuDaConta();
    expect(botao).toHaveAccessibleName('Menu da conta');
    expect(within(screen.getByRole('menuitem', { name: /Configurações/ })).queryByText(/\d/)).toBeNull();
  });

  it('cenário 1: Configurações leva à Visão geral; senha, tour e primeiros passos saíram do menu', () => {
    hook.estado = estadoCom({});
    abrir(<UserMenu />);
    abrirMenuDaConta();
    expect(screen.queryByRole('menuitem', { name: /Alterar Senha/i })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: /Refazer onboarding/i })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: /Primeiros passos/i })).toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: /Configurações/ }));
    expect(screen.getByTestId('onde')).toHaveTextContent('/configuracoes');
  });

  it('cenário 7: quem não configura a empresa vai direto para Minha conta', () => {
    auth.capabilities = ['timesheet-proprio:apontar'];
    abrir(<UserMenu />);
    abrirMenuDaConta();
    fireEvent.click(screen.getByRole('menuitem', { name: /Configurações/ }));
    expect(screen.getByTestId('onde')).toHaveTextContent('/configuracoes/minha-conta');
  });
});

describe('Visão geral (kanban)', () => {
  const coluna = (nome: string) => screen.getByRole('region', { name: nome });
  /** Com a conta pronta, a Visão geral abre no painel; o kanban fica em "Ver itens". */
  const verItens = () => fireEvent.click(screen.getByRole('button', { name: /Ver itens/ }));

  it('cenário 3: mostra N de M e as três colunas, com o atalho para a primeira pendência', () => {
    hook.estado = estadoCom({ financeiroVigente: 0, precosComValor: 0, precosCadastrados: 0 });
    abrir(<ConfiguracoesVisaoGeral />);
    expect(screen.getByText('10 de 12')).toBeInTheDocument();
    expect(screen.getByText('para a conta funcionar')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Continuar · Tabela de preços/ })).toHaveAttribute('href', '/configuracoes/precos');
    expect(within(coluna('A configurar')).getByRole('link', { name: /Tabela de preços/ })).toHaveAttribute('href', '/configuracoes/precos');
    expect(within(coluna('A configurar')).getByRole('link', { name: /Financeiro.*Percentuais de orçamento não salvos/ })).toBeInTheDocument();
    expect(within(coluna('Em andamento')).getByText('Nada aqui')).toBeInTheDocument();
    expect(within(coluna('Pronto')).getAllByRole('link')).toHaveLength(10);
  });

  it('começado sem chegar ao pronto vai para Em andamento', () => {
    hook.estado = estadoCom({ precosComValor: 0, precosCadastrados: 2 });
    abrir(<ConfiguracoesVisaoGeral />);
    expect(within(coluna('Em andamento')).getByRole('link', { name: /Tabela de preços.*2 papéis sem valor\/hora/ })).toBeInTheDocument();
    expect(within(coluna('A configurar')).getByText('Nada aqui')).toBeInTheDocument();
  });

  it('o que nasce com a conta aparece como Padrão em Pronto', () => {
    hook.estado = estadoCom({});
    abrir(<ConfiguracoesVisaoGeral />);
    verItens();
    const centros = within(coluna('Pronto')).getByRole('link', { name: /Centros de custo/ });
    expect(within(centros).getByText('Padrão')).toBeInTheDocument();
    const servicos = within(coluna('Pronto')).getByRole('link', { name: /Serviços/ });
    expect(within(servicos).queryByText('Padrão')).toBeNull();
  });

  it('opcionais ficam fora do kanban, com o valor atual', () => {
    hook.estado = estadoCom({});
    abrir(<ConfiguracoesVisaoGeral />);
    verItens();
    expect(screen.getByRole('link', { name: /Integrações.*Nenhuma conectada/ })).toHaveAttribute('href', '/configuracoes/integracoes');
    expect(within(coluna('Pronto')).queryByRole('link', { name: /Integrações/ })).toBeNull();
  });

  it('cenário 5: com tudo pronto, mostra "Conta pronta para funcionar" e sem atalho', () => {
    hook.estado = estadoCom({});
    abrir(<ConfiguracoesVisaoGeral />);
    verItens();
    expect(screen.getByText('Conta pronta para funcionar')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Continuar/ })).toBeNull();
    expect(within(coluna('A configurar')).getByText('Nada aqui')).toBeInTheDocument();
  });

  it('carregando e erro', () => {
    hook.isLoading = true;
    const { unmount } = abrir(<ConfiguracoesVisaoGeral />);
    expect(screen.queryByText('para a conta funcionar')).toBeNull();
    unmount();
    hook.isLoading = false;
    hook.isError = true;
    abrir(<ConfiguracoesVisaoGeral />);
    expect(screen.getByText('Não foi possível carregar as configurações.')).toBeInTheDocument();
  });
});

describe('Minha conta', () => {
  it('nome e e-mail aparecem como texto, não como campo que não aceita digitar', () => {
    abrir(<MinhaConta />);
    expect(screen.getByText('Marina Costa')).toBeInTheDocument();
    expect(screen.getByText('marina@empresa.com.br')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('mostra os dados da pessoa que existem: cargo, perfil, jornada e último acesso', () => {
    abrir(<MinhaConta />);
    expect(screen.getByText('Consultora')).toBeInTheDocument();
    expect(screen.getByText('Perfil de acesso').nextSibling).toHaveTextContent('Admin');
    expect(screen.getByText('8 h por dia')).toBeInTheDocument();
    expect(screen.getByText('Último acesso').nextSibling).toHaveTextContent(/30\/11\/2026 às/);
  });

  it('dado que não existe não aparece', () => {
    const jornada = auth.employee.jornada_diaria;
    auth.employee.jornada_diaria = 0;
    abrir(<MinhaConta />);
    expect(screen.queryByText('Jornada')).toBeNull();
    auth.employee.jornada_diaria = jornada;
  });

  it('senha e tour funcionam daqui', () => {
    abrir(<MinhaConta />);
    fireEvent.click(screen.getByRole('button', { name: 'Refazer o tour' }));
    expect(openOnboarding).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));
    expect(screen.getByTestId('onde')).toHaveTextContent('/change-password');
  });

  it('transferir super-admin só aparece para o super-admin', () => {
    abrir(<MinhaConta />);
    expect(screen.queryByRole('button', { name: 'Transferir super-admin' })).toBeNull();
  });

  it('primeiros passos só para quem configura a empresa', () => {
    abrir(<MinhaConta />);
    expect(screen.getByText('Primeiros passos')).toBeInTheDocument();
  });

  it('colaborador não vê primeiros passos', () => {
    auth.capabilities = ['timesheet-proprio:apontar'];
    abrir(<MinhaConta />);
    expect(screen.queryByText('Primeiros passos')).toBeNull();
  });
});
