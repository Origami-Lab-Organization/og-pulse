-- Rollback de 20261202194800: devolve a coluna projects.contract_url, as funções
-- attach_project_contract e clear_project_contract_url, o gatilho e o comentário antigo
-- de project_files (definições de 20260619150002 e 20260811150000).
--
-- NÃO devolve as 5 URLs que existiam: a coluna volta vazia. Os PDFs seguem no bucket
-- project-contracts e as linhas category = 'contract' de project_files guardam o
-- storage_path. Sem BEGIN/COMMIT próprio: rode com psql --single-transaction.

ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS contract_url TEXT NULL;

-- 20260619150002_project_contract_files.sql
CREATE OR REPLACE FUNCTION public.attach_project_contract(
  p_tenant_id uuid,
  p_project_id uuid,
  p_file_name text,
  p_file_size bigint,
  p_storage_path text
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_file_id uuid;
  v_employee_id uuid;
BEGIN
  SELECT id INTO v_employee_id
  FROM public.employees
  WHERE auth_id = auth.uid()
    AND tenant_id = p_tenant_id
  LIMIT 1;

  INSERT INTO public.project_files (
    tenant_id,
    project_id,
    category,
    file_name,
    file_size,
    mime_type,
    storage_path,
    uploaded_by
  ) VALUES (
    p_tenant_id,
    p_project_id,
    'contract',
    p_file_name,
    p_file_size,
    'application/pdf',
    p_storage_path,
    v_employee_id
  )
  RETURNING id INTO v_file_id;

  UPDATE public.projects
  SET contract_url = p_storage_path
  WHERE id = p_project_id
    AND tenant_id = p_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Projeto não encontrado ou sem permissão';
  END IF;

  RETURN v_file_id;
END;
$$;

REVOKE ALL ON FUNCTION public.attach_project_contract(uuid, uuid, text, bigint, text)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.attach_project_contract(uuid, uuid, text, bigint, text)
  TO authenticated;

COMMENT ON FUNCTION public.attach_project_contract(uuid, uuid, text, bigint, text) IS
  'Registra metadados e atualiza contract_url atomicamente, respeitando as RLS do chamador.';

-- 20260811150000_project_files_any_type_and_detach.sql
CREATE OR REPLACE FUNCTION public.clear_project_contract_url()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.category = 'contract' THEN
    UPDATE public.projects
    SET contract_url = NULL
    WHERE id = OLD.project_id
      AND tenant_id = OLD.tenant_id
      AND contract_url = OLD.storage_path;
  END IF;

  RETURN OLD;
END;
$$;

COMMENT ON FUNCTION public.clear_project_contract_url() IS
  'Trigger de DELETE em project_files: zera projects.contract_url quando o arquivo removido era o contrato vigente.';

DROP TRIGGER IF EXISTS project_files_clear_contract_url ON public.project_files;
CREATE TRIGGER project_files_clear_contract_url
  AFTER DELETE ON public.project_files
  FOR EACH ROW
  EXECUTE FUNCTION public.clear_project_contract_url();

COMMENT ON TABLE public.project_files IS
  'Metadados de arquivos privados de projetos: contrato (category=contract, refletido em projects.contract_url) e documentos gerais (category=document).';

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202194800';

NOTIFY pgrst, 'reload schema';
