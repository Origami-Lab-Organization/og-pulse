-- Rollback de 20261201150000_regime_tributario (US-0066, parte 3). Os percentuais de encargos
-- gravados por escolhas de regime ficam como estão.

DROP FUNCTION IF EXISTS public.escolher_regime_tributario(uuid, text);
ALTER TABLE public.tenants DROP COLUMN IF EXISTS regime_tributario;

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261201150000';
