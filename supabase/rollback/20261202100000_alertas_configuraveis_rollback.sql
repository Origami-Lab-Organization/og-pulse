-- Rollback de 20261202100000_alertas_configuraveis (US-0073).
-- Volta os crons antigos (Edge Functions e retomar às 08:00 de Brasília) e tira o que a migration criou.

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(j.jobname) FROM cron.job j WHERE j.jobname = 'enviar-alertas-da-conta';

    PERFORM cron.schedule('notify-installment-alerts-daily', '0 8 * * *', $job$
  select net.http_post(
    url     := public.cron_secret('app_supabase_url') || '/functions/v1/notify-installment-alerts',
    headers := jsonb_build_object('Content-Type','application/json',
                                  'Authorization','Bearer ' || public.cron_secret('app_service_role_key')),
    body    := '{}'::jsonb
  ) as request_id
$job$);
    PERFORM cron.schedule('notify-time-tracking-reminders-daily', '0 9 * * *', $job$
  select net.http_post(
    url     := public.cron_secret('app_supabase_url') || '/functions/v1/notify-time-tracking-reminders',
    headers := jsonb_build_object('Content-Type','application/json',
                                  'Authorization','Bearer ' || public.cron_secret('app_service_role_key')),
    body    := '{}'::jsonb
  ) as request_id
$job$);
    PERFORM cron.schedule('prospeccao-avisar-retomadas-daily', '0 11 * * *', $job$
  SELECT public.avisar_empresas_para_retomar()
$job$);
  END IF;
END
$do$;

DROP TRIGGER IF EXISTS trg_notifications_filtra_empresa_acompanhada ON public.notifications;
DROP FUNCTION IF EXISTS public.notifications_filtra_empresa_acompanhada();
DROP FUNCTION IF EXISTS public.enviar_alertas_da_conta();
DROP FUNCTION IF EXISTS public.rodar_alerta(uuid, text, timestamp, text);
DROP FUNCTION IF EXISTS public.avisar_empresas_para_retomar_da_conta(uuid, date);
DROP FUNCTION IF EXISTS public.avisar_ajuste_de_ponto_parado(uuid);
DROP FUNCTION IF EXISTS public.avisar_fechamento_do_ponto(uuid, date);
DROP FUNCTION IF EXISTS public.avisar_ponto_por_pessoa(uuid, text, text, text, text, text, text, jsonb);
DROP FUNCTION IF EXISTS public.avisar_parcelas_da_conta(uuid, text, date, text);
DROP FUNCTION IF EXISTS public.reais(numeric);
DROP FUNCTION IF EXISTS public.alertas_efetivos_da_conta(uuid);
DROP FUNCTION IF EXISTS public.destinatarios_do_alerta(uuid, text, uuid);
DROP FUNCTION IF EXISTS public.alerta_efetivo(uuid, text);
DROP FUNCTION IF EXISTS public.alerta_padrao(text);
DROP TABLE IF EXISTS public.alertas_rodados;
DROP TABLE IF EXISTS public.alertas_da_conta;
