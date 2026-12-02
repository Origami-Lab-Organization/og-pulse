-- Rollback de 20261202190000: remove as colunas devolvidas a employee_versions.
--
-- ATENÇÃO: apaga o que as versões gravadas depois da 20261202190000 guardaram nessas
-- colunas, e o INSERT de versão do cadastro de funcionário volta a falhar (PGRST204).
-- Só faz sentido se a 20261202190000 tiver de ser desfeita antes de qualquer gravação.

ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS nome;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS telefone;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS cpf;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS data_nascimento;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS data_admissao;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS foto_url;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS system_role;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS is_gerente;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS pix_key_type;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS pix_key;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS bank_name;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS bank_account_type;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS bank_agency;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS bank_account;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS valor_contrato_pj;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS dividendos;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS total_annual_cost_estimated;
ALTER TABLE public.employee_versions DROP COLUMN IF EXISTS breakdown_json;

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202190000';

NOTIFY pgrst, 'reload schema';
