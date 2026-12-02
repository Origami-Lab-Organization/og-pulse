import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useToast } from '@/hooks/use-toast';
import { useEmpresa } from '@/hooks/useEmpresa';
import { useTenantRoles } from '@/hooks/useAccessProfiles';
import { useAlertasDaConta, useSalvarAlertasDaConta } from '@/hooks/useAlertasDaConta';
import { useTimesheetReminderSettings, useUpdateTimesheetReminderSettings } from '@/hooks/useTimesheetReminderSettings';
import type { TimesheetReminderSettingsDB } from '@/hooks/useTimesheetReminderSettings';
import { avisoMudou } from '@/lib/configuracoes/alertas';
import { rotuloDoFuso } from '@/lib/configuracoes/empresa';
import { FusoHorario } from '@/types/empresa';
import type { AjustesDoTimesheet, AlertaDaConta, FormularioDeAlertas, PerfilDeAcesso } from '@/types/alertas';

/** O formulário da tela de Alertas (US-0073): timesheet e avisos, com um Salvar só. */

const TIMESHEET_PADRAO: AjustesDoTimesheet = {
  employee_reminder_enabled: true,
  employee_reminder_day: 5,
  employee_reminder_time: '16:00',
  manager_alert_enabled: true,
  manager_alert_day: 1,
  manager_alert_time: '09:00',
  fora_do_esperado_enabled: true,
  tolerancia_abaixo_horas: 0,
  tolerancia_acima_horas: 0,
};

function doBanco(s: TimesheetReminderSettingsDB | null | undefined): AjustesDoTimesheet {
  if (!s) return TIMESHEET_PADRAO;
  return {
    employee_reminder_enabled: s.employee_reminder_enabled,
    employee_reminder_day: s.employee_reminder_day,
    employee_reminder_time: s.employee_reminder_time.slice(0, 5),
    manager_alert_enabled: s.manager_alert_enabled,
    manager_alert_day: s.manager_alert_day ?? 1,
    manager_alert_time: s.manager_alert_time.slice(0, 5),
    fora_do_esperado_enabled: s.fora_do_esperado_enabled ?? true,
    tolerancia_abaixo_horas: Number(s.tolerancia_abaixo_horas ?? 0),
    tolerancia_acima_horas: Number(s.tolerancia_acima_horas ?? 0),
  };
}

function timesheetMudou(atual: AjustesDoTimesheet, salvo: AjustesDoTimesheet): boolean {
  return (Object.keys(atual) as (keyof AjustesDoTimesheet)[]).some((k) => atual[k] !== salvo[k]);
}

function usePerfis(): PerfilDeAcesso[] {
  const { data } = useTenantRoles();
  return useMemo(
    () => (data ?? []).map((r) => ({ id: r.id, nome: r.name })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [data],
  );
}

export function useFormularioDeAlertas() {
  const { toast } = useToast();
  const timesheet = useTimesheetReminderSettings();
  const alertas = useAlertasDaConta();
  const empresa = useEmpresa();
  const salvarTimesheet = useUpdateTimesheetReminderSettings();
  const salvarAvisos = useSalvarAlertasDaConta();

  const salvos = useMemo<FormularioDeAlertas>(
    () => ({ timesheet: doBanco(timesheet.data), avisos: alertas.data ?? [] }),
    [timesheet.data, alertas.data],
  );
  const form = useForm<FormularioDeAlertas>({ defaultValues: salvos });
  useEffect(() => form.reset(salvos), [salvos, form]);

  const salvar = form.handleSubmit(async (valores) => {
    const avisos = valores.avisos.filter((a: AlertaDaConta) => avisoMudou(a, salvos.avisos.find((s) => s.aviso === a.aviso)));
    try {
      if (timesheetMudou(valores.timesheet, salvos.timesheet)) await salvarTimesheet.mutateAsync(valores.timesheet);
      await salvarAvisos.mutateAsync(avisos);
      form.reset(valores);
      toast({ title: 'Alertas salvos' });
    } catch (error) {
      toast({ title: 'Não foi possível salvar', description: (error as Error)?.message, variant: 'destructive' });
    }
  });

  return {
    form,
    salvar,
    descartar: () => form.reset(salvos),
    salvando: salvarTimesheet.isPending || salvarAvisos.isPending,
    carregando: timesheet.isLoading || alertas.isLoading,
    erro: alertas.isError,
    perfis: usePerfis(),
    fuso: rotuloDoFuso((empresa.data?.fuso_horario as FusoHorario) ?? FusoHorario.BRASILIA),
  };
}
