-- Rollback de 20261201160000_impostos_do_mes (US-0072).
-- As versões do Financeiro criadas pela alíquota dos orçamentos ficam (são histórico de vigência).
-- Os PDFs do bucket precisam ser apagados pela API de storage antes de remover o bucket.

DROP FUNCTION IF EXISTS public.definir_aliquota_dos_orcamentos(uuid, numeric, date);

DROP POLICY IF EXISTS "Financeiro le as guias do DAS da conta" ON storage.objects;
DROP POLICY IF EXISTS "Financeiro envia guias do DAS da conta" ON storage.objects;
DROP POLICY IF EXISTS "Financeiro troca guias do DAS da conta" ON storage.objects;
DROP POLICY IF EXISTS "Financeiro apaga guias do DAS da conta" ON storage.objects;
DELETE FROM storage.buckets WHERE id = 'das-guias';

DROP TABLE IF EXISTS public.das_do_mes;

ALTER TABLE public.tenants ALTER COLUMN regime_tributario DROP DEFAULT;

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261201160000';
