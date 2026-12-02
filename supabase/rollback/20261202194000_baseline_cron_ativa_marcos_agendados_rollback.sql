-- Rollback de 20261202194000: desliga o cron de marcos agendados. Marco agendado volta a
-- não chegar à ficha. O que o job já aplicou em employees fica como está.
-- Sem BEGIN/COMMIT próprio: rode com psql --single-transaction.

-- cron.job só mostra o job a quem o criou (RLS por username). Se ele não aparece mas rodou nas
-- últimas 26h, para com erro em vez de apagar a migration com o cron ainda ligado.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'activate-scheduled-employee-versions-daily') THEN
    PERFORM cron.unschedule('activate-scheduled-employee-versions-daily');
  ELSIF EXISTS (
    SELECT 1 FROM cron.job_run_details
    WHERE command LIKE '%activate_scheduled_employee_versions%'
      AND start_time > now() - interval '26 hours'
  ) THEN
    RAISE EXCEPTION 'Job activate-scheduled-employee-versions-daily existe mas nao aparece em cron.job nesta sessao (RLS por username): rode o rollback com o papel que criou o job.';
  END IF;
END $$;

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202194000';
