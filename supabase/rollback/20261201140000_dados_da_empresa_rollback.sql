-- Rollback de 20261201140000: tira os dados da empresa, o fuso e o bucket do logo.
-- Os arquivos do bucket precisam ser apagados antes (pela API de storage); o DELETE abaixo só
-- remove o bucket se ele estiver vazio.

DROP POLICY IF EXISTS "Admins read tenant logos in their tenant" ON storage.objects;
DROP POLICY IF EXISTS "Admins upload tenant logos in their tenant" ON storage.objects;
DROP POLICY IF EXISTS "Admins update tenant logos in their tenant" ON storage.objects;
DROP POLICY IF EXISTS "Admins delete tenant logos in their tenant" ON storage.objects;
DELETE FROM storage.buckets b
 WHERE b.id = 'tenant-logos'
   AND NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'tenant-logos');

ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_fuso_horario_check;
ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_uf_check;
ALTER TABLE public.tenants
  DROP COLUMN IF EXISTS razao_social,
  DROP COLUMN IF EXISTS nome_fantasia,
  DROP COLUMN IF EXISTS cep,
  DROP COLUMN IF EXISTS logradouro,
  DROP COLUMN IF EXISTS numero,
  DROP COLUMN IF EXISTS complemento,
  DROP COLUMN IF EXISTS bairro,
  DROP COLUMN IF EXISTS cidade,
  DROP COLUMN IF EXISTS uf,
  DROP COLUMN IF EXISTS logo_url,
  DROP COLUMN IF EXISTS fuso_horario;
