import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Form, FormControl, FormField, FormItem, FormLabel } from '@/components/ui/form';
import {
  useTimesheetReminderSettings,
  useUpdateTimesheetReminderSettings,
  UpdateTimesheetReminderSettingsInput,
} from '@/hooks/useTimesheetReminderSettings';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { LinhaDeAjuste } from '@/components/configuracoes/LinhaDeAjuste';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { ControleSegmentado } from '@/components/configuracoes/ControleSegmentado';
import { brasiliaParaUtc, utcParaBrasilia } from '@/lib/configuracoes/horarioDeBrasilia';

/**
 * Lembretes de timesheet (US-0069). O banco guarda o horário em UTC; a tela mostra e recebe o
 * horário de Brasília, e converte ao salvar. Salvar aparece na barra só com alteração.
 */

const DIAS = [
  { valor: '1', rotulo: 'Seg' },
  { valor: '2', rotulo: 'Ter' },
  { valor: '3', rotulo: 'Qua' },
  { valor: '4', rotulo: 'Qui' },
  { valor: '5', rotulo: 'Sex' },
];

const schema = z.object({
  employee_reminder_enabled: z.boolean(),
  employee_reminder_day: z.coerce.number().min(1).max(7),
  employee_reminder_time: z.string().min(1),
  manager_alert_enabled: z.boolean(),
  manager_alert_time: z.string().min(1),
});

type FormValues = z.infer<typeof schema>;

const PADRAO: FormValues = {
  employee_reminder_enabled: true,
  employee_reminder_day: 5,
  employee_reminder_time: utcParaBrasilia('08:00'),
  manager_alert_enabled: true,
  manager_alert_time: utcParaBrasilia('15:00'),
};

export function TimesheetReminderSettings() {
  const { data: settings, isLoading } = useTimesheetReminderSettings();
  const updateMutation = useUpdateTimesheetReminderSettings();

  const salvos = useMemo<FormValues>(
    () =>
      settings
        ? {
            employee_reminder_enabled: settings.employee_reminder_enabled,
            employee_reminder_day: settings.employee_reminder_day,
            employee_reminder_time: utcParaBrasilia(settings.employee_reminder_time.slice(0, 5)),
            manager_alert_enabled: settings.manager_alert_enabled,
            manager_alert_time: utcParaBrasilia(settings.manager_alert_time.slice(0, 5)),
          }
        : PADRAO,
    [settings],
  );

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: PADRAO });
  useEffect(() => form.reset(salvos), [salvos, form]);
  const lembreteLigado = useWatch({ control: form.control, name: 'employee_reminder_enabled' });
  const alertaLigado = useWatch({ control: form.control, name: 'manager_alert_enabled' });

  const salvar = form.handleSubmit((values) => {
    const emUtc: UpdateTimesheetReminderSettingsInput = {
      ...values,
      employee_reminder_time: brasiliaParaUtc(values.employee_reminder_time),
      manager_alert_time: brasiliaParaUtc(values.manager_alert_time),
    } as UpdateTimesheetReminderSettingsInput;
    updateMutation.mutate(emUtc, { onSuccess: () => form.reset(values) });
  });

  if (isLoading) {
    return (
      <div className="grid max-w-5xl gap-4 lg:grid-cols-2">
        <Skeleton className="h-48 rounded-lg" />
        <Skeleton className="h-48 rounded-lg" />
      </div>
    );
  }

  return (
    <Form {...form}>
      <BarraDeSalvar
        sujo={form.formState.isDirty}
        salvando={updateMutation.isPending}
        onSalvar={salvar}
        onDescartar={() => form.reset(salvos)}
      />
      <form onSubmit={salvar} className="grid max-w-5xl items-start gap-4 lg:grid-cols-2">
        <CartaoDeConfiguracao
          titulo="Lembrete para o time"
          semRecuo
          extra={
            <FormField
              control={form.control}
              name="employee_reminder_enabled"
              render={({ field }) => (
                <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Lembrete para o time ligado" />
              )}
            />
          }
        >
          <LinhaDeAjuste rotulo="Dia" desligado={!lembreteLigado}>
            <FormField
              control={form.control}
              name="employee_reminder_day"
              render={({ field }) => (
                <ControleSegmentado
                  valor={String(field.value)}
                  opcoes={DIAS}
                  onChange={(v) => field.onChange(Number(v))}
                  rotuloAcessivel="Dia do lembrete"
                  disabled={!lembreteLigado}
                />
              )}
            />
          </LinhaDeAjuste>
          <FormField
            control={form.control}
            name="employee_reminder_time"
            render={({ field }) => (
              <FormItem className="space-y-0">
                <LinhaDeAjuste rotulo="Horário de Brasília" desligado={!lembreteLigado}>
                  <FormLabel className="sr-only">Horário do lembrete</FormLabel>
                  <FormControl>
                    <Input type="time" className="w-28 font-mono" {...field} disabled={!lembreteLigado} />
                  </FormControl>
                </LinhaDeAjuste>
              </FormItem>
            )}
          />
        </CartaoDeConfiguracao>

        <CartaoDeConfiguracao
          titulo="Alerta para gestores"
          semRecuo
          extra={
            <FormField
              control={form.control}
              name="manager_alert_enabled"
              render={({ field }) => (
                <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Alerta para gestores ligado" />
              )}
            />
          }
        >
          <FormField
            control={form.control}
            name="manager_alert_time"
            render={({ field }) => (
              <FormItem className="space-y-0">
                <LinhaDeAjuste rotulo="Horário de Brasília" desligado={!alertaLigado}>
                  <FormLabel className="sr-only">Horário do alerta</FormLabel>
                  <FormControl>
                    <Input type="time" className="w-28 font-mono" {...field} disabled={!alertaLigado} />
                  </FormControl>
                </LinhaDeAjuste>
              </FormItem>
            )}
          />
        </CartaoDeConfiguracao>
      </form>
    </Form>
  );
}
