-- US-0074: devolve a employee_versions as colunas que o cadastro de funcionário grava.
--
-- 20260721190000 (dados pessoais) e 20260721200000 (PJ/Sócio e derivados) constam como
-- aplicadas em supabase_migrations.schema_migrations, mas nunca rodaram: o registro foi
-- feito pelo baseline da migração para o Supabase próprio (created_by =
-- 'baseline-migracao-supabase-proprio', statements vazio, ADR-0026), e o banco de
-- origem não tinha essas colunas. Desde então todo INSERT de versão falha com PGRST204
-- e a última versão gravada é de 15/07/2026.
--
-- Só esquema, aditivo e idempotente: mesmos nomes, tipos e ausência de DEFAULT das
-- migrations originais. Nenhuma linha é alterada; versões existentes ficam com NULL,
-- que o código de leitura já trata (EmployeeVersionsTable, resolveVersionSegments).
-- O dado que faltou é tratado à parte, em 20261202191000 (backfill, decisão do Victor).

-- 20260721190000_employee_versions_personal_data.sql
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS nome TEXT;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS telefone TEXT;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS cpf TEXT;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS data_nascimento DATE;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS data_admissao DATE;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS foto_url TEXT;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS system_role TEXT;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS is_gerente BOOLEAN;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS pix_key_type TEXT;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS pix_key TEXT;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS bank_name TEXT;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS bank_account_type TEXT;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS bank_agency TEXT;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS bank_account TEXT;

-- 20260721200000_employee_versions_pj_socio_and_derived_fields.sql
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS valor_contrato_pj NUMERIC;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS dividendos NUMERIC;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS total_annual_cost_estimated NUMERIC;
ALTER TABLE public.employee_versions ADD COLUMN IF NOT EXISTS breakdown_json JSONB;

-- PostgREST guarda o esquema em cache; sem isso o INSERT continua recusando as colunas
-- novas até o próximo reload automático.
NOTIFY pgrst, 'reload schema';
