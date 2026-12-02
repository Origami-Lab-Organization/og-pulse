import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export interface TimesheetReminderSettingsDB {
  id: string;
  tenant_id: string;
  employee_reminder_enabled: boolean;
  employee_reminder_day: number;
  employee_reminder_time: string;
  manager_alert_enabled: boolean;
  /** 1 = segunda … 7 = domingo (US-0066). */
  manager_alert_day: number;
  manager_alert_time: string;
  notification_channels: string[];
  /** US-0071: alerta de semana enviada fora do esperado e a tolerância, em horas por semana. */
  fora_do_esperado_enabled: boolean;
  tolerancia_abaixo_horas: number | string;
  tolerancia_acima_horas: number | string;
}

export interface UpdateTimesheetReminderSettingsInput {
  employee_reminder_enabled: boolean;
  employee_reminder_day: number;
  employee_reminder_time: string;
  manager_alert_enabled: boolean;
  manager_alert_day: number;
  manager_alert_time: string;
  fora_do_esperado_enabled: boolean;
  tolerancia_abaixo_horas: number;
  tolerancia_acima_horas: number;
}

export const useTimesheetReminderSettings = () => {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;

  return useQuery({
    queryKey: ['timesheet-reminder-settings', tenantId],
    queryFn: async (): Promise<TimesheetReminderSettingsDB | null> => {
      if (!tenantId) return null;
      const { data, error } = await supabase
        .from('timesheet_reminder_settings')
        .select('*')
        .eq('tenant_id', tenantId)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as TimesheetReminderSettingsDB | null;
    },
    enabled: !!tenantId,
  });
};

export const useUpdateTimesheetReminderSettings = () => {
  const queryClient = useQueryClient();
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;

  return useMutation({
    mutationFn: async (input: UpdateTimesheetReminderSettingsInput) => {
      if (!tenantId) throw new Error('Tenant não identificado');
      const { error } = await supabase
        .from('timesheet_reminder_settings')
        .upsert({ tenant_id: tenantId, ...input } as never, { onConflict: 'tenant_id' });
      if (error) throw error;
    },
    // A tela de Alertas salva o timesheet junto com os avisos e dá um aviso só.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['timesheet-reminder-settings', tenantId] }),
  });
};
