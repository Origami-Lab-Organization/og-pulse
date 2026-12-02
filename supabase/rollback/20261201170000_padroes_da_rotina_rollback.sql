-- Rollback de 20261201170000_padroes_da_rotina (US-0066, parte 3b).
-- Os feriados nacionais por ano ficam como estão (deixam de ser travados); os fixos recorrentes que
-- a migration converteu em registros por ano não são recriados.

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('enviar-lembretes-de-timesheet')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'enviar-lembretes-de-timesheet');
    PERFORM cron.unschedule('garantir-feriados-nacionais-mensal')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'garantir-feriados-nacionais-mensal');
  END IF;
END
$do$;

DROP FUNCTION IF EXISTS public.enviar_lembretes_de_timesheet();
DROP FUNCTION IF EXISTS public.alertar_gestores_da_conta(public.timesheet_reminder_settings, timestamp);
DROP FUNCTION IF EXISTS public.lembrar_pessoas_da_conta(public.timesheet_reminder_settings, timestamp);
DROP FUNCTION IF EXISTS public.semana_pendente(uuid, date);
DROP FUNCTION IF EXISTS public.horas_enviadas_na_semana(uuid, date);
DROP FUNCTION IF EXISTS public.horas_esperadas_na_semana(uuid, date);
DROP FUNCTION IF EXISTS public.eh_dia_util_da_conta(uuid, date);
DROP TABLE IF EXISTS public.lembretes_de_timesheet_enviados;

ALTER TABLE public.timesheet_reminder_settings DROP COLUMN IF EXISTS manager_alert_day;
ALTER TABLE public.timesheet_reminder_settings
  ALTER COLUMN employee_reminder_time SET DEFAULT '08:00',
  ALTER COLUMN manager_alert_time SET DEFAULT '15:00';

CREATE OR REPLACE FUNCTION public.seed_tenant_defaults(_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_tenant_roles(_tenant_id);
  PERFORM public.seed_tenant_cost_centers(_tenant_id);
  PERFORM public.seed_tenant_service_lines(_tenant_id);
  PERFORM public.seed_tenant_payroll_profile(_tenant_id);
END;
$$;
DROP FUNCTION IF EXISTS public.seed_tenant_activity_types(uuid);
DROP FUNCTION IF EXISTS public.seed_tenant_reminder_settings(uuid);

DROP TRIGGER IF EXISTS trg_company_holidays_guarda_nacional ON public.company_holidays;
DROP FUNCTION IF EXISTS public.company_holidays_guarda_nacional();
DROP FUNCTION IF EXISTS public.garantir_feriados_nacionais_de_todas_as_contas();
DROP FUNCTION IF EXISTS public.garantir_feriados_nacionais(uuid, int);
DROP FUNCTION IF EXISTS public.eh_mexida_interna_em_feriado();
DROP FUNCTION IF EXISTS public.feriados_nacionais(int);
DROP FUNCTION IF EXISTS public.domingo_de_pascoa(int);
DROP INDEX IF EXISTS public.company_holidays_um_nacional_por_ano;
ALTER TABLE public.company_holidays DROP CONSTRAINT IF EXISTS company_holidays_feriado_nacional_por_ano;
ALTER TABLE public.company_holidays DROP COLUMN IF EXISTS feriado_nacional;

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261201170000';
