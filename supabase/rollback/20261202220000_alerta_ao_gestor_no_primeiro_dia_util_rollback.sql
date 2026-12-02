-- Rollback de 20261202220000_alerta_ao_gestor_no_primeiro_dia_util (US-0066, revisão do PR #138).
-- Volta `enviar_lembretes_de_timesheet` ao corpo de 20261201170000 (alerta ao gestor só no dia
-- configurado, sem passar para o dia útil seguinte) e remove a função auxiliar da decisão.

-- O cron chama a cada 15 minutos. Em cada conta, olha a hora local: o horário de lembrete mais
-- recente de hoje que já passou (9h ou a hora configurada) e, no dia do alerta, o alerta.
-- O registro de enviados garante uma vez só, mesmo com atraso do cron.
CREATE OR REPLACE FUNCTION public.enviar_lembretes_de_timesheet()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _s public.timesheet_reminder_settings;
  _agora timestamp;
  _horario time;
  _total integer := 0;
BEGIN
  FOR _s IN
    SELECT r.* FROM public.timesheet_reminder_settings r
    JOIN public.tenants t ON t.id = r.tenant_id
    WHERE public.tenant_is_active(t.id)
  LOOP
    SELECT now() AT TIME ZONE t.fuso_horario INTO _agora FROM public.tenants t WHERE t.id = _s.tenant_id;
    CONTINUE WHEN NOT public.eh_dia_util_da_conta(_s.tenant_id, _agora::date);

    IF _s.employee_reminder_enabled THEN
      SELECT max(h) INTO _horario
      FROM unnest(ARRAY[time '09:00', _s.employee_reminder_time]) AS h
      WHERE h <= _agora::time;
      IF _horario IS NOT NULL THEN
        _total := _total + public.lembrar_pessoas_da_conta(_s, _agora::date + _horario);
      END IF;
    END IF;

    IF _s.manager_alert_enabled
       AND extract(isodow FROM _agora) = _s.manager_alert_day
       AND _agora::time >= _s.manager_alert_time THEN
      _total := _total + public.alertar_gestores_da_conta(_s, _agora);
    END IF;
  END LOOP;
  RETURN _total;
END;
$$;

REVOKE ALL ON FUNCTION public.enviar_lembretes_de_timesheet() FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.eh_dia_do_alerta_ao_gestor(uuid, date, integer);

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202220000';
