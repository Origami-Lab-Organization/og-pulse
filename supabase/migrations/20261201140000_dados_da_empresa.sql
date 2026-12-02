-- US-0066, parte 2 (ADR-0058): dados da empresa, fuso e logo.
--
-- A conta guardava só nome e CNPJ. Agora guarda razão social, nome fantasia e endereço completo
-- (obrigatórios para o item "Empresa" contar como pronto, o que a tela decide), fuso (Brasília por
-- padrão) e logo (opcional; por enquanto só aparece na tela Empresa).
--
-- Quem edita: a policy "Admins can update their tenant" (configuracao:editar) já cobre as colunas
-- novas; o plano e o super-admin continuam com as travas próprias. Endereço de empresa não é dado
-- pessoal nem financeiro: quem é da conta lê, como já lê nome e CNPJ.

-- ---------------------------------------------------------------------------------------------
-- 1. Colunas
-- ---------------------------------------------------------------------------------------------

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS razao_social  text,
  ADD COLUMN IF NOT EXISTS nome_fantasia text,
  ADD COLUMN IF NOT EXISTS cep           text,
  ADD COLUMN IF NOT EXISTS logradouro    text,
  ADD COLUMN IF NOT EXISTS numero        text,
  ADD COLUMN IF NOT EXISTS complemento   text,
  ADD COLUMN IF NOT EXISTS bairro        text,
  ADD COLUMN IF NOT EXISTS cidade        text,
  ADD COLUMN IF NOT EXISTS uf            text,
  ADD COLUMN IF NOT EXISTS logo_url      text,
  ADD COLUMN IF NOT EXISTS fuso_horario  text NOT NULL DEFAULT 'America/Sao_Paulo';

-- Os quatro fusos do Brasil. Sem horário de verão desde 2019, cada um é um deslocamento fixo.
ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_fuso_horario_check;
ALTER TABLE public.tenants ADD CONSTRAINT tenants_fuso_horario_check
  CHECK (fuso_horario IN ('America/Sao_Paulo', 'America/Noronha', 'America/Manaus', 'America/Rio_Branco'));

ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_uf_check;
ALTER TABLE public.tenants ADD CONSTRAINT tenants_uf_check
  CHECK (uf IS NULL OR uf ~ '^[A-Z]{2}$');

COMMENT ON COLUMN public.tenants.fuso_horario IS
  'Fuso da empresa (US-0066). Brasília por padrão; os lembretes passam a segui-lo na parte 3.';
COMMENT ON COLUMN public.tenants.logo_url IS
  'URL pública do logo no bucket tenant-logos (opcional, US-0066).';

-- ---------------------------------------------------------------------------------------------
-- 2. Logo: bucket público, escrita só por quem configura a conta, na pasta da própria conta
-- ---------------------------------------------------------------------------------------------
--
-- Público porque logo não é dado sensível e vai aparecer em proposta e relatório. Sem SVG: o
-- arquivo é servido como veio, e SVG carrega script.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('tenant-logos', 'tenant-logos', true, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Admins read tenant logos in their tenant" ON storage.objects;
CREATE POLICY "Admins read tenant logos in their tenant"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'tenant-logos'
       AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'configuracao:editar'));

DROP POLICY IF EXISTS "Admins upload tenant logos in their tenant" ON storage.objects;
CREATE POLICY "Admins upload tenant logos in their tenant"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'tenant-logos'
            AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'configuracao:editar'));

DROP POLICY IF EXISTS "Admins update tenant logos in their tenant" ON storage.objects;
CREATE POLICY "Admins update tenant logos in their tenant"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'tenant-logos'
       AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'configuracao:editar'))
WITH CHECK (bucket_id = 'tenant-logos'
            AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'configuracao:editar'));

DROP POLICY IF EXISTS "Admins delete tenant logos in their tenant" ON storage.objects;
CREATE POLICY "Admins delete tenant logos in their tenant"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'tenant-logos'
       AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'configuracao:editar'));
