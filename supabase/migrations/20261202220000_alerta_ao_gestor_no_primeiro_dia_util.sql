-- US-0066, correção do alerta ao gestor (revisão do PR #138).
--
-- Por quê: em `enviar_lembretes_de_timesheet` (20261201170000), a conta inteira é pulada em dia
-- não útil, e o alerta ao gestor só roda quando o dia da semana é exatamente o configurado. Se o
-- dia configurado cai em feriado — a segunda de Carnaval é feriado nacional ligado todo ano —, o
-- alerta daquela semana não sai nem no dia nem depois.
--
-- O que muda: o alerta ao gestor passa a rodar no primeiro dia útil da conta igual ou posterior
-- ao dia configurado, dentro da mesma semana (segunda de Carnaval → terça; se a terça também for
-- feriado → quarta). A decisão fica em `eh_dia_do_alerta_ao_gestor(conta, dia, dia_configurado)`,
-- que recebe a data e pode ser ensaiada sem disparar notificações. Dia configurado no sábado ou no
-- domingo continua sem alerta (já era assim: fim de semana não é dia útil).
--
-- Envio duplicado não acontece: `alertar_gestores_da_conta` registra um alerta por gestor por
-- semana em `lembretes_de_timesheet_enviados` (momento = segunda da semana cobrada, único por
-- destinatário e tipo), e a semana cobrada é a anterior à de hoje — igual em qualquer dia da
-- mesma semana. Se um feriado for ligado ou desligado no meio da semana e o "primeiro dia útil"
-- mudar, quem já recebeu não recebe de novo.
--
-- O lembrete às pessoas não muda. Assinatura, SECURITY DEFINER, search_path e grants da função
-- ficam iguais.
--
-- Rollback: supabase/rollback/20261202220000_alerta_ao_gestor_no_primeiro_dia_util_rollback.sql

-- Hoje é o dia do alerta ao gestor? É o primeiro dia útil da conta, na semana de `_dia`, igual ou
-- posterior ao dia configurado (1 = segunda … 7 = domingo, ISO).
CREATE OR REPLACE FUNCTION public.eh_dia_do_alerta_ao_gestor(_tenant_id uuid, _dia date, _dia_configurado integer)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT extract(isodow FROM _dia)::int >= _dia_configurado
     AND public.eh_dia_util_da_conta(_tenant_id, _dia)
     AND NOT EXISTS (
       SELECT 1
       FROM generate_series(
         (_dia - (extract(isodow FROM _dia)::int - _dia_configurado))::timestamp,
         (_dia - 1)::timestamp,
         interval '1 day'
       ) AS d(dia)
       WHERE public.eh_dia_util_da_conta(_tenant_id, d.dia::date)
     )
$$;

REVOKE ALL ON FUNCTION public.eh_dia_do_alerta_ao_gestor(uuid, date, integer) FROM PUBLIC, anon, authenticated;

-- O cron chama a cada 15 minutos. Em cada conta, olha a hora local: o horário de lembrete mais
-- recente de hoje que já passou (9h ou a hora configurada) e, no primeiro dia útil a partir do
-- dia do alerta, o alerta. O registro de enviados garante uma vez só, mesmo com atraso do cron.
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
       AND public.eh_dia_do_alerta_ao_gestor(_s.tenant_id, _agora::date, _s.manager_alert_day)
       AND _agora::time >= _s.manager_alert_time THEN
      _total := _total + public.alertar_gestores_da_conta(_s, _agora);
    END IF;
  END LOOP;
  RETURN _total;
END;
$$;

REVOKE ALL ON FUNCTION public.enviar_lembretes_de_timesheet() FROM PUBLIC, anon, authenticated;
