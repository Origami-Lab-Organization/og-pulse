import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALVO_DAS_ACOES_ID } from '@/components/layout/AcoesDaPagina';
import { RoleRateStatus } from '@/types/roleRate';

/**
 * US-0069: as telas redesenhadas gravam o mesmo que antes (os lembretes de timesheet passaram para
 * Alertas, em configuracoes.alertas.test.tsx). Os hooks de dado são falsos; o que se
 * confere é o que cada tela manda gravar e quando o "Salvar" aparece.
 */

// O Checkbox do Radix mede o próprio tamanho; o jsdom não tem ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

// ---------- dados e hooks falsos ----------
const salvarVersao = vi.fn(async () => undefined);
// Mesmo objeto a cada render, como o React Query entrega.
const { perfilDeFolha, versoesDeFolha } = vi.hoisted(() => {
  const perfilDeFolha = {
      fgtsRateClt: 0.08, fgtsRateApprentice: 0.02, inssPatronalRate: 0.2, ratRate: 0.02, terceirosRate: 0.058, outrosRate: 0,
      inssPatronalProlaboreRate: 0.2, fgtsProlaboreRate: 0,
      applyFgtsOn13th: true, applyInssOn13th: true, applyRatOn13th: true, applyTerceirosOn13th: true, applyOutrosOn13th: false,
      applyFgtsOnVacation: true, applyInssOnVacation: true, applyRatOnVacation: true, applyTerceirosOnVacation: true, applyOutrosOnVacation: false,
  };
  // A versão de 1900 é o perfil de hoje: a tela parte da versão vigente na data escolhida.
  return { perfilDeFolha, versoesDeFolha: [{ ...perfilDeFolha, effectiveFrom: '1900-01-01' }] };
});
vi.mock('@/hooks/useRegimeTributario', () => ({ useRegimeTributario: () => ({ data: null }) }));
vi.mock('@/hooks/useSuperAdmin', () => ({ useSuperAdmin: () => ({ superAdminId: null, souSuperAdmin: false }) }));
vi.mock('@/hooks/usePayrollProfile', () => ({
  usePayrollProfile: () => ({ isLoading: false, data: perfilDeFolha }),
  usePayrollProfileVersions: () => ({ data: versoesDeFolha }),
  useSalvarVersaoDeEncargos: () => ({ mutateAsync: salvarVersao, isPending: false }),
}));

const rates = [
  { id: 'c-jr', tenant_id: 't', role_name: 'Consultor', seniority: 'junior', hourly_rate: 120, description: null, is_active: true, status: RoleRateStatus.ACTIVE, created_at: '', updated_at: '' },
  { id: 'c-sr', tenant_id: 't', role_name: 'Consultor', seniority: 'senior', hourly_rate: 220, description: null, is_active: true, status: RoleRateStatus.ACTIVE, created_at: '', updated_at: '' },
];
const updateRate = vi.fn(async () => undefined);
vi.mock('@/hooks/useRoleRates', () => ({
  useRoleRates: () => ({ data: rates, isLoading: false }),
  useUpdateRoleRate: () => ({ mutateAsync: updateRate, isPending: false }),
  useCreateRoleRate: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(async () => undefined), isPending: false }),
  useCreateMultipleRoleRates: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(async () => undefined), isPending: false }),
  useDeleteRoleRate: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(async () => undefined), isPending: false }),
  useSetRoleRateStatus: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(async () => undefined), isPending: false }),
}));

const saveProfile = vi.fn(async () => undefined);
vi.mock('@/hooks/useAccessProfiles', () => ({
  useCapabilities: () => ({
    data: [
      { key: 'pessoa:editar-papel', domain: 'pessoas', label: 'Gerir perfis', description: null, is_sensitive: false },
      { key: 'portfolio:ler', domain: 'projetos', label: 'Ver portfólio', description: null, is_sensitive: false },
    ],
    isLoading: false, isError: false, refetch: vi.fn(),
  }),
  useTenantRoles: () => ({
    data: [
      { id: 'admin', tenant_id: 't', name: 'Admin', is_default: false, created_at: '', updated_at: '', people_count: 1 },
      { id: 'gp', tenant_id: 't', name: 'Gerente', is_default: false, created_at: '', updated_at: '', people_count: 2 },
    ],
    isLoading: false, isError: false, refetch: vi.fn(),
  }),
  useRoleCapabilities: () => ({
    data: [{ role_id: 'admin', capability: 'pessoa:editar-papel', enabled: true }],
    isLoading: false, isError: false, refetch: vi.fn(),
  }),
  useCapabilityGroups: (caps: { domain: string }[]) => {
    const byDomain = new Map<string, typeof caps>();
    caps.forEach((c) => byDomain.set(c.domain, [...(byDomain.get(c.domain) ?? []), c]));
    return [...byDomain.entries()].map(([domain, capabilities]) => ({ domain, capabilities }));
  },
  usePeopleWithRole: () => ({ data: [] }),
  useAssignRoles: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(async () => ({ gravadas: [], falhas: [] })), isPending: false }),
  useCapabilityOverrides: () => ({ data: [] }),
  useSaveRoleProfile: () => ({ mutateAsync: saveProfile, mutate: vi.fn(), isPending: false }),
  useCreateTenantRole: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(async () => undefined), isPending: false }),
  useDeleteTenantRole: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(async () => undefined), isPending: false }),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' }, can: () => true }) }));
vi.mock('@/components/settings/AccessProfileDrawer', () => ({ AccessProfileDrawer: () => null }));
vi.mock('@/hooks/useSuperAdmin', () => ({ useSuperAdmin: () => ({ superAdminId: null, souSuperAdmin: false }) }));

vi.mock('@/hooks/useHolidays', () => ({
  useAjustarFeriadoNacional: () => ({ mutate: vi.fn(), isPending: false }),
  useFeriadosDaConfiguracao: () => ({
    isLoading: false,
    data: [
      { id: 'n', tenant_id: 't', name: 'Natal', holiday_type: 'fixed', fixed_day: 25, fixed_month: 12, specific_date: null, reference_year: null, is_active: true, created_at: '', updated_at: '' },
      { id: 'c', tenant_id: 't', name: 'Carnaval', holiday_type: 'floating', fixed_day: null, fixed_month: null, specific_date: `${new Date().getFullYear() + 1}-02-09`, reference_year: new Date().getFullYear() + 1, is_active: true, created_at: '', updated_at: '' },
    ],
  }),
}));
vi.mock('@/components/settings/HolidayFormDialog', () => ({ HolidayFormDialog: () => null }));
vi.mock('@/components/settings/DeleteHolidayDialog', () => ({ DeleteHolidayDialog: () => null }));
vi.mock('@/components/pricing/RoleRateFormDialog', () => ({ RoleRateFormDialog: () => null }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));

import { PayrollProfileSettingsForm } from '@/components/settings/PayrollProfileSettingsForm';
import { AccessProfilesSettings } from '@/components/settings/AccessProfilesSettings';
import { HolidaysSettingsForm } from '@/components/settings/HolidaysSettingsForm';
import AdminPrecos from '@/pages/AdminPrecos';

function comBarra(ui: ReactNode, endereco = '/') {
  return render(
    <MemoryRouter initialEntries={[endereco]}>
      <div id={ALVO_DAS_ACOES_ID} data-testid="barra" />
      {ui}
    </MemoryRouter>,
  );
}
const barra = () => within(screen.getByTestId('barra'));

beforeEach(() => {
  salvarVersao.mockClear();
  updateRate.mockClear();
  saveProfile.mockClear();
});

describe('Encargos e folha', () => {
  it('uma tabela, com total da CLT; Salvar só depois de alterar', async () => {
    comBarra(<PayrollProfileSettingsForm />);
    expect(await screen.findByText('35,8%')).toBeInTheDocument();
    expect(barra().getByRole('button', { name: 'Salvar nova versão' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('RAT CLT'), { target: { value: '3,5' } });
    expect(screen.getByText('37,3%')).toBeInTheDocument();
    await act(async () => fireEvent.click(barra().getByRole('button', { name: 'Salvar nova versão' })));
    expect(salvarVersao).toHaveBeenCalledWith(
      expect.objectContaining({ valores: expect.objectContaining({ ratRate: 0.035, inssPatronalRate: 0.2 }) }),
    );
  });

  it('Descartar volta ao salvo', async () => {
    comBarra(<PayrollProfileSettingsForm />);
    fireEvent.change(await screen.findByLabelText('RAT CLT'), { target: { value: '9' } });
    fireEvent.click(barra().getByRole('button', { name: 'Descartar' }));
    expect(screen.getByLabelText('RAT CLT')).toHaveValue('2,0');
    expect(barra().getByRole('button', { name: 'Salvar nova versão' })).toBeDisabled();
    expect(barra().queryByRole('button', { name: 'Descartar' })).toBeNull();
  });

  it('sem o aviso amarelo de "valores estimativos"', () => {
    comBarra(<PayrollProfileSettingsForm />);
    expect(screen.queryByText(/estimativos/i)).toBeNull();
  });
});

describe('Custo da Hora', () => {
  it('grade papel × senioridade; grava só a célula alterada, com o valor', async () => {
    comBarra(<AdminPrecos />);
    const junior = screen.getByLabelText('Consultor Júnior valor por hora');
    expect(junior).toHaveValue('120,00');
    expect(screen.getByLabelText('Acrescentar Pleno em Consultor')).toBeInTheDocument();
    fireEvent.change(junior, { target: { value: '135,50' } });
    await act(async () => fireEvent.click(barra().getByRole('button', { name: 'Salvar' })));
    expect(updateRate).toHaveBeenCalledTimes(1);
    expect(updateRate).toHaveBeenCalledWith({ id: 'c-jr', input: { hourlyRate: 135.5 } });
  });

  it('valor igual ao gravado não pede salvar', () => {
    comBarra(<AdminPrecos />);
    fireEvent.change(screen.getByLabelText('Consultor Sênior valor por hora'), { target: { value: '220' } });
    expect(barra().getByRole('button', { name: 'Salvar' })).toBeDisabled();
  });

  it('busca e estado na barra da lista, não no topo; a busca filtra e o "x" limpa', () => {
    comBarra(<AdminPrecos />);
    expect(barra().queryByRole('group', { name: 'Estado dos papéis' })).toBeNull();
    expect(barra().queryByRole('searchbox')).toBeNull();
    expect(screen.getByRole('group', { name: 'Estado dos papéis' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar papel' }), { target: { value: 'zzz' } });
    expect(screen.queryByLabelText('Consultor Júnior valor por hora')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar a busca' }));
    expect(screen.getByLabelText('Consultor Júnior valor por hora')).toBeInTheDocument();
  });
});

describe('Perfis de acesso › Capacidades (US-0075: Pessoas abre primeiro)', () => {
  it('matriz: marcar células e salvar grava cada perfil alterado', async () => {
    comBarra(<AccessProfilesSettings />, '/configuracoes/perfis?aba=capacidades');
    fireEvent.click(screen.getByLabelText('Ver portfólio · Gerente'));
    fireEvent.click(screen.getByLabelText('Ver portfólio · Admin'));
    await act(async () => fireEvent.click(barra().getByRole('button', { name: 'Salvar' })));
    expect(saveProfile).toHaveBeenCalledTimes(2);
    expect(saveProfile).toHaveBeenCalledWith(
      expect.objectContaining({ roleId: 'gp', nameChanged: false, entries: [{ capability: 'portfolio:ler', enabled: true }] }),
    );
  });

  it('não deixa desmarcar "gerir perfis" do último perfil que a tem', () => {
    comBarra(<AccessProfilesSettings />, '/configuracoes/perfis?aba=capacidades');
    expect(screen.getByLabelText('Gerir perfis · Admin')).toBeDisabled();
    expect(screen.getByLabelText('Gerir perfis · Gerente')).not.toBeDisabled();
  });

  it('com alteração pendente, o nome do perfil não abre a gaveta', () => {
    comBarra(<AccessProfilesSettings />, '/configuracoes/perfis?aba=capacidades');
    fireEvent.click(screen.getByLabelText('Ver portfólio · Gerente'));
    expect(screen.getByRole('button', { name: 'Gerente' })).toBeDisabled();
  });
});

/** Feriados e folgas é só o calendário do ano desde 02/12/2026 (US-0078). */
const FERIADOS = '/configuracoes/feriados';
const dia = (nome: RegExp) => screen.queryByRole('button', { name: nome });

describe('Feriados', () => {
  it('um ano por vez: fixo nos dois, móvel só no ano dele', () => {
    comBarra(<HolidaysSettingsForm />, FERIADOS);
    const ano = new Date().getFullYear();
    expect(screen.getByRole('grid', { name: `Janeiro de ${ano}` })).toBeInTheDocument();
    expect(dia(new RegExp(`25 de dezembro de ${ano}, Natal`))).toBeInTheDocument();
    expect(dia(/Carnaval/)).toBeNull();
    // O ano é filtro da lista: fica na barra da lista, não no topo (US-0081: o SeletorDeAno).
    expect(barra().queryByRole('combobox', { name: 'Ano' })).toBeNull();
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Ano' }), { key: 'Enter' });
    const anos = within(screen.getByRole('listbox'));
    // Do primeiro ano com feriado (o atual) até o atual + 3.
    expect(anos.getAllByRole('option').map((o) => o.textContent)).toEqual([ano + 3, ano + 2, ano + 1, ano].map(String));
    fireEvent.click(anos.getByRole('option', { name: String(ano + 1) }));
    expect(dia(new RegExp(`9 de fevereiro de ${ano + 1}, Carnaval`))).toBeInTheDocument();
    expect(dia(new RegExp(`25 de dezembro de ${ano + 1}, Natal`))).toBeInTheDocument();
  });

  it('ações do dia com nome acessível e "+ Feriado ou folga" na barra', () => {
    comBarra(<HolidaysSettingsForm />, FERIADOS);
    fireEvent.click(dia(/25 de dezembro de \d{4}, Natal/)!);
    const acoes = within(screen.getByRole('dialog', { name: 'Natal' }));
    expect(acoes.getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(acoes.getByRole('button', { name: 'Remover' })).toBeInTheDocument();
    expect(barra().getByRole('button', { name: 'Feriado ou folga' })).toBeInTheDocument();
  });

  it('só o calendário: sem o "Calendário | Lista" e sem tabela, mesmo com ?visao=lista', () => {
    comBarra(<HolidaysSettingsForm />, `${FERIADOS}?visao=lista`);
    expect(screen.getAllByRole('grid')).toHaveLength(12);
    expect(screen.queryByRole('radio', { name: 'Lista' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Calendário' })).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
