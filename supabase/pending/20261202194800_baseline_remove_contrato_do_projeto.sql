-- US-0077 (PREPARADA, NÃO APLICADA — decisão do Victor): reaplica
-- 20260811190000_drop_project_contract_field.sql, registrada pelo baseline da migração
-- para o Supabase próprio (ADR-0026) sem nunca ter rodado em produção.
--
-- Em produção ainda existem: o gatilho project_files_clear_contract_url, as funções
-- clear_project_contract_url() e attach_project_contract(...), a coluna
-- projects.contract_url e o comentário antigo de project_files. Nenhum código do app
-- (src/, apps/, supabase/functions/) usa mais nenhum deles — só os tipos gerados.
--
-- Por que não foi aplicada: o DROP COLUMN apaga dado existente — 5 projetos têm
-- contract_url preenchido (3 na Pulse Demo Consultoria, 2 na Origami Lab). Os PDFs
-- continuam no bucket project-contracts e as linhas de project_files (category =
-- 'contract', 3 hoje) seguem com o storage_path, como a migration original já dizia.
-- Gatilho, funções e coluna vão juntos: tirar só o gatilho deixaria a coluna
-- desatualizada sem ninguém perceber.
--
-- Texto idêntico ao de 20260811190000 (idempotente: IF EXISTS).
-- Para aplicar: mover para supabase/migrations/ com timestamp livre.

DROP TRIGGER IF EXISTS project_files_clear_contract_url ON public.project_files;
DROP FUNCTION IF EXISTS public.clear_project_contract_url();

-- Depende da coluna: precisa cair antes dela.
DROP FUNCTION IF EXISTS public.attach_project_contract(uuid, uuid, text, bigint, text);

ALTER TABLE public.projects
  DROP COLUMN IF EXISTS contract_url;

COMMENT ON TABLE public.project_files IS
  'Metadados de arquivos privados de projetos. Linhas com category=contract sao historicas (ver 20260811190000); o fluxo atual grava apenas category=document, e projeto com raiz vinculada guarda os arquivos no OneDrive.';
