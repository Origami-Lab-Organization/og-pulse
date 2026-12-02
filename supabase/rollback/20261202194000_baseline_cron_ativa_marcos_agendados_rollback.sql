-- Rollback de 20261202194000: desliga o cron de marcos agendados. Marco agendado volta a
-- não chegar à ficha. O que o job já aplicou em employees fica como está.
-- Sem BEGIN/COMMIT próprio: rode com psql --single-transaction.

SELECT cron.unschedule('activate-scheduled-employee-versions-daily')
 WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'activate-scheduled-employee-versions-daily');

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202194000';
