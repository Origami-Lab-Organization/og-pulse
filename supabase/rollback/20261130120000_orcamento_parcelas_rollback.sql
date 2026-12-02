-- Rollback de 20261130120000_orcamento_parcelas.sql.
ALTER TABLE public.budgets DROP COLUMN IF EXISTS parcelas;
