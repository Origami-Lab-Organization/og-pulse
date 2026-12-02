-- Rollback de 20261202192500: tira a policy de DELETE da própria pessoa em
-- project_timesheets. O "Limpar" da timesheet volta a não apagar horas de projeto.
-- Sem BEGIN/COMMIT próprio: rode com psql --single-transaction.

DROP POLICY IF EXISTS "Employees can delete own timesheets" ON public.project_timesheets;

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202192500';
