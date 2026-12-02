import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALVO_DAS_ACOES_ID } from '@/components/layout/AcoesDaPagina';
import { RoleRateStatus } from '@/types/roleRate';

/**
 * US-0069: as telas redesenhadas gravam o mesmo que antes. Os hooks de dado são falsos; o que se
 * confere é o que cada tela manda gravar e quando o "Salvar" aparece.
 */

// O Checkbox do Radix mede o próprio tamanho; o jsdom não tem ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

// ---------- dados e hooks falsos ----------
const reminder = {
  data: {
    employee_reminder_enabled: true,
    employee_reminder_day: 5,
    employee_reminder_time: '19:00:00',
    manager_alert_enabled: true,
    manager_alert_time: '12:00:00',
  },
};
const updateReminder = vi.fn((_v: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.());
vi.mock('@/hooks/useTimesheetReminderSettings', () => ({
  useTimesheetReminderSettings: () => ({ data: reminder.data, isLoading: false }),
  useUpdateTimesheetReminderSettings: () => ({ mutate: updateReminder, isPending: false }),
}));

const upsertPayroll = vi.fn(async () => undefined);
// Mesmo objeto a cada render, como o React Query entrega; um objeto novo por render faria o
// efeito da tela regravar o formulário sem parar.
const { perfilDeFolha } = vi.hoisted(() => ({
  perfilDeFolha: {
      fgtsRateClt: 0.08, fgtsRateApprentice: 0.02, inssPatronalRate: 0.2, ratRate: 0.02, terceirosRate: 0.058, outrosRate: 0,
      inssPatronalProlaboreRate: 0.2, fgtsProlaboreRate: 0,
      applyFgtsOn13th: true, applyInssOn13th: true, applyRatOn13th: true, applyTerceirosOn13th: true, applyOutrosOn13th: false,
      applyFgtsOnVacation: true, applyInssOnVacation: true, applyRatOnVacation: true, applyTerceirosOnVacation: true, applyOutrosOnVacation: false,
  },
}));
vi.mock('@/hooks/usePayrollProfile', () => ({
  usePayrollProfile: () => ({ isLoading: false, data: perfilDeFolha }),
  useUpsertPayrollProfile: () => ({ mutateAsync: upsertPayroll, isPending: false }),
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
  useAssignRole: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(async () => undefined), isPending: false }),
  useSaveRoleProfile: () => ({ mutateAsync: saveProfile, mutate: vi.fn(), isPending: false }),
  useCreateTenantRole: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(async () => undefined), isPending: false }),
  useDeleteTenantRole: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(async () => undefined), isPending: false }),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' }, can: () => true }) }));
vi.mock('@/components/settings/AccessProfileDrawer', () => ({ AccessProfileDrawer: () => null }));

vi.mock('@/hooks/useHolidays', () => ({
  useHolidays: () => ({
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

import { TimesheetReminderSettings } from '@/components/admin/TimesheetReminderSettings';
import { PayrollProfileSettingsForm } from '@/components/settings/PayrollProfileSettingsForm';
import { AccessProfilesSettings } from '@/components/settings/AccessProfilesSettings';
import { HolidaysSettingsForm } from '@/components/settings/HolidaysSettingsForm';
import AdminPrecos from '@/pages/AdminPrecos';

function comBarra(ui: ReactNode) {
  return render(
    <MemoryRouter>
      <div id={ALVO_DAS_ACOES_ID} data-testid="barra" />
      {ui}
    </MemoryRouter>,
  );
}
const barra = () => within(screen.getByTestId('barra'));

beforeEach(() => {
  updateReminder.mockClear();
  upsertPayroll.mockClear();
  updateRate.mockClear();
  saveProfile.mockClear();
});

describe('Lembretes', () => {
  it('mostra o horário de Brasília e grava em UTC', async () => {
    comBarra(<TimesheetReminderSettings />);
    const lembrete = await screen.findByLabelText('Horário do lembrete');
    expect(lembrete).toHaveValue('16:00');
    expect(screen.getByLabelText('Horário do alerta')).toHaveValue('09:00');
    expect(barra().queryByRole('button', { name: 'Salvar' })).toBeNull();

    fireEvent.change(lembrete, { target: { value: '17:30' } });
    await act(async () => fireEvent.click(await barra().findByRole('button', { name: 'Salvar' })));
    expect(updateReminder).toHaveBeenCalledWith(
      expect.objectContaining({ employee_reminder_time: '20:30', manager_alert_time: '12:00' }),
      expect.anything(),
    );
  });

  it('sexta 22:00 em Brasília é sábado 01:00 em UTC, na leitura e na gravação', async () => {
    const salvo = reminder.data;
    reminder.data = { ...salvo, employee_reminder_day: 6, employee_reminder_time: '01:00:00' };
    try {
      comBarra(<TimesheetReminderSettings />);
      const lembrete = await screen.findByLabelText('Horário do lembrete');
      expect(lembrete).toHaveValue('22:00');
      expect(screen.getByRole('radio', { name: 'Sex' })).toHaveAttribute('data-state', 'on');

      fireEvent.change(lembrete, { target: { value: '22:30' } });
      await act(async () => fireEvent.click(await barra().findByRole('button', { name: 'Salvar' })));
      expect(updateReminder).toHaveBeenCalledWith(
        expect.objectContaining({ employee_reminder_day: 6, employee_reminder_time: '01:30' }),
        expect.anything(),
      );
    } finally {
      reminder.data = salvo;
    }
  });

  it('não mostra mais UTC nem canais "em breve"', () => {
    comBarra(<TimesheetReminderSettings />);
    expect(screen.queryByText(/UTC/)).toBeNull();
    expect(screen.queryByText(/Em breve/)).toBeNull();
  });
});

describe('Encargos e folha', () => {
  it('uma tabela, com total da CLT; Salvar só depois de alterar', async () => {
    comBarra(<PayrollProfileSettingsForm />);
    expect(await screen.findByText('35.8%')).toBeInTheDocument();
    expect(barra().queryByRole('button', { name: 'Salvar' })).toBeNull();
    fireEvent.change(screen.getByLabelText('RAT CLT'), { target: { value: '3' } });
    expect(screen.getByText('36.8%')).toBeInTheDocument();
    await act(async () => fireEvent.click(barra().getByRole('button', { name: 'Salvar' })));
    expect(upsertPayroll).toHaveBeenCalledWith(expect.objectContaining({ ratRate: 0.03, inssPatronalRate: 0.2 }));
  });

  it('Descartar volta ao salvo', async () => {
    comBarra(<PayrollProfileSettingsForm />);
    fireEvent.change(await screen.findByLabelText('RAT CLT'), { target: { value: '9' } });
    fireEvent.click(barra().getByRole('button', { name: 'Descartar' }));
    expect(screen.getByLabelText('RAT CLT')).toHaveValue('2.0');
    expect(barra().queryByRole('button', { name: 'Salvar' })).toBeNull();
  });

  it('sem o aviso amarelo de "valores estimativos"', () => {
    comBarra(<PayrollProfileSettingsForm />);
    expect(screen.queryByText(/estimativos/i)).toBeNull();
  });
});

describe('Tabela de preços', () => {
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
    expect(barra().queryByRole('button', { name: 'Salvar' })).toBeNull();
  });
});

describe('Perfis de acesso', () => {
  it('matriz: marcar células e salvar grava cada perfil alterado', async () => {
    comBarra(<AccessProfilesSettings />);
    fireEvent.click(screen.getByLabelText('Ver portfólio · Gerente'));
    fireEvent.click(screen.getByLabelText('Ver portfólio · Admin'));
    await act(async () => fireEvent.click(barra().getByRole('button', { name: 'Salvar' })));
    expect(saveProfile).toHaveBeenCalledTimes(2);
    expect(saveProfile).toHaveBeenCalledWith(
      expect.objectContaining({ roleId: 'gp', nameChanged: false, entries: [{ capability: 'portfolio:ler', enabled: true }] }),
    );
  });

  it('não deixa desmarcar "gerir perfis" do último perfil que a tem', () => {
    comBarra(<AccessProfilesSettings />);
    expect(screen.getByLabelText('Gerir perfis · Admin')).toBeDisabled();
    expect(screen.getByLabelText('Gerir perfis · Gerente')).not.toBeDisabled();
  });

  it('com alteração pendente, o nome do perfil não abre a gaveta', () => {
    comBarra(<AccessProfilesSettings />);
    fireEvent.click(screen.getByLabelText('Ver portfólio · Gerente'));
    expect(screen.getByRole('button', { name: 'Gerente' })).toBeDisabled();
  });
});

describe('Feriados', () => {
  it('um ano por vez: fixo nos dois, móvel só no ano dele', () => {
    comBarra(<HolidaysSettingsForm />);
    const ano = new Date().getFullYear();
    expect(screen.getByText(`Calendário de ${ano}`)).toBeInTheDocument();
    expect(screen.getByText('Natal')).toBeInTheDocument();
    expect(screen.queryByText('Carnaval')).toBeNull();
    fireEvent.click(barra().getByRole('radio', { name: String(ano + 1) }));
    expect(screen.getByText('Carnaval')).toBeInTheDocument();
    expect(screen.getByText('Natal')).toBeInTheDocument();
  });

  it('ações com nome acessível e "+ Feriado ou folga" na barra', () => {
    comBarra(<HolidaysSettingsForm />);
    expect(screen.getByRole('button', { name: 'Editar Natal' })).toBeInTheDocument();
    expect(barra().getByRole('button', { name: 'Feriado ou folga' })).toBeInTheDocument();
  });
});
