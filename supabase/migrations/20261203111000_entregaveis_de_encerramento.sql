-- US-0043 (02/12/2026) — parte 2: os três entregáveis de encerramento.
--
-- 1. Apresentação dos resultados (OKRs): a confirmação do GP de que os resultados estão atualizados
--    na aba Objetivos. Não exige lançamento novo. Projeto criado a partir de 24/11/2026 (planejamento
--    guiado da US-0039 em produção) precisa ter resultado-chave cadastrado; os anteriores confirmam
--    mesmo sem (cenário 8a).
-- 2. Value book e 3. Case interno: o arquivo enviado pelo próprio entregável vai para a pasta do
--    projeto (OneDrive quando vinculada, senão os arquivos do Pulse, ADR-0019) e o Pulse guarda qual
--    arquivo é qual, para as pessoas e o MCP acharem. Trocar o arquivo substitui o entregável; o
--    anterior continua na pasta.
--
-- Escrita só pelas funções definer, com a guarda de tenant (ADR-0021) e `projeto:editar` +
-- `can_manage_project` (o GP do projeto ou o admin). Projeto concluído não muda entregável: reabre antes.
--
-- Rollback: supabase/rollback/20261203111000_entregaveis_de_encerramento_rollback.sql

CREATE TABLE IF NOT EXISTS public.project_entregaveis_encerramento (
  project_id        uuid        NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  tipo              text        NOT NULL CHECK (tipo IN ('resultados', 'value_book', 'case')),
  tenant_id         uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  feito_por         uuid        REFERENCES public.employees(id),
  feito_em          timestamptz NOT NULL DEFAULT now(),
  arquivo_nome      text,
  arquivo_origem    text        CHECK (arquivo_origem IN ('onedrive', 'pulse')),
  arquivo_url       text,
  onedrive_drive_id text,
  onedrive_item_id  text,
  -- O arquivo do Pulse pode sair da aba Arquivos: o entregável guarda o nome e perde o vínculo.
  project_file_id   uuid        REFERENCES public.project_files(id) ON DELETE SET NULL,
  PRIMARY KEY (project_id, tipo),
  CONSTRAINT project_entregaveis_arquivo_so_nos_de_arquivo
    CHECK ((tipo = 'resultados') = (arquivo_nome IS NULL)),
  CONSTRAINT project_entregaveis_arquivo_com_origem
    CHECK ((arquivo_nome IS NULL) = (arquivo_origem IS NULL)),
  CONSTRAINT project_entregaveis_onedrive_com_item
    CHECK (arquivo_origem IS DISTINCT FROM 'onedrive' OR onedrive_item_id IS NOT NULL)
);

COMMENT ON TABLE public.project_entregaveis_encerramento IS
  'US-0043: entregáveis de encerramento do projeto (resultados confirmados, value book e case). Uma '
  'linha por tipo; trocar o arquivo substitui a linha. Escrita só por confirmar_resultados_do_projeto e '
  'registrar_entregavel_de_arquivo.';

ALTER TABLE public.project_entregaveis_encerramento ENABLE ROW LEVEL SECURITY;

-- Como a decisão de renovação: quem vê o projeto vê os entregáveis. O arquivo em si segue o acesso
-- de cada lugar (o compartilhamento do OneDrive ou `can_view_project_document`).
DROP POLICY IF EXISTS "Ler os entregáveis de encerramento" ON public.project_entregaveis_encerramento;
CREATE POLICY "Ler os entregáveis de encerramento" ON public.project_entregaveis_encerramento
  FOR SELECT TO authenticated
  USING (public.user_belongs_to_tenant(auth.uid(), tenant_id));

GRANT SELECT ON public.project_entregaveis_encerramento TO authenticated;

-- Guarda comum dos entregáveis: quem gere o projeto, com o projeto em andamento.
CREATE OR REPLACE FUNCTION public.exigir_entregavel_editavel(p_project_id uuid)
RETURNS public.projects
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.projects%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  PERFORM public.exigir_quem_gere_o_projeto(p.tenant_id, p.id);
  IF p.portfolio_stage = 'completed' THEN
    RAISE EXCEPTION 'Projeto concluído: reabra o projeto para mudar os entregáveis.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage = 'planning' THEN
    RAISE EXCEPTION 'Os entregáveis de encerramento vêm depois do planejamento.' USING ERRCODE = 'PU001';
  END IF;
  RETURN p;
END;
$$;

REVOKE ALL ON FUNCTION public.exigir_entregavel_editavel(uuid) FROM PUBLIC, anon, authenticated;

-- Planejamento guiado (US-0039) em produção desde 24/11/2026: dali em diante o projeto nasce com
-- resultado-chave, e a confirmação dos resultados o exige.
CREATE OR REPLACE FUNCTION public.confirmar_resultados_do_projeto(p_project_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.projects%ROWTYPE;
BEGIN
  p := public.exigir_entregavel_editavel(p_project_id);
  IF (p.created_at AT TIME ZONE 'America/Sao_Paulo')::date >= DATE '2026-11-24'
     AND NOT EXISTS (
       SELECT 1 FROM public.project_key_results kr
         JOIN public.project_okrs o ON o.id = kr.okr_id
        WHERE o.project_id = p.id) THEN
    RAISE EXCEPTION 'Cadastre os resultados-chave do projeto antes de confirmar.' USING ERRCODE = 'PU001';
  END IF;

  INSERT INTO public.project_entregaveis_encerramento (project_id, tipo, tenant_id, feito_por, feito_em)
  VALUES (p.id, 'resultados', p.tenant_id, public.employee_id_for(auth.uid(), p.tenant_id), now())
  ON CONFLICT (project_id, tipo) DO UPDATE SET feito_por = EXCLUDED.feito_por, feito_em = EXCLUDED.feito_em;
END;
$$;

REVOKE ALL ON FUNCTION public.confirmar_resultados_do_projeto(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirmar_resultados_do_projeto(uuid) TO authenticated;

-- Registra o arquivo já enviado à pasta do projeto como value book ou case. O arquivo do Pulse
-- precisa ser deste projeto; o do OneDrive precisa do id do item, para o MCP achar.
CREATE OR REPLACE FUNCTION public.registrar_entregavel_de_arquivo(
  p_project_id uuid, p_tipo text, p_nome text, p_origem text,
  p_project_file_id uuid DEFAULT NULL, p_drive_id text DEFAULT NULL, p_item_id text DEFAULT NULL, p_url text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.projects%ROWTYPE;
BEGIN
  p := public.exigir_entregavel_editavel(p_project_id);
  IF p_tipo IS NULL OR p_tipo NOT IN ('value_book', 'case') OR length(btrim(coalesce(p_nome, ''))) = 0 THEN
    RAISE EXCEPTION 'Envie o arquivo do value book ou do case.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT (
    (p_origem = 'pulse' AND EXISTS (SELECT 1 FROM public.project_files f WHERE f.id = p_project_file_id AND f.project_id = p.id))
    OR (p_origem = 'onedrive' AND length(btrim(coalesce(p_item_id, ''))) > 0)
  ) THEN
    RAISE EXCEPTION 'O arquivo não chegou à pasta do projeto. Envie de novo.' USING ERRCODE = 'PU001';
  END IF;

  INSERT INTO public.project_entregaveis_encerramento (
    project_id, tipo, tenant_id, feito_por, feito_em, arquivo_nome, arquivo_origem, arquivo_url,
    onedrive_drive_id, onedrive_item_id, project_file_id
  ) VALUES (
    p.id, p_tipo, p.tenant_id, public.employee_id_for(auth.uid(), p.tenant_id), now(), btrim(p_nome), p_origem, p_url,
    CASE WHEN p_origem = 'onedrive' THEN p_drive_id END, CASE WHEN p_origem = 'onedrive' THEN p_item_id END,
    CASE WHEN p_origem = 'pulse' THEN p_project_file_id END
  )
  ON CONFLICT (project_id, tipo) DO UPDATE SET
    feito_por = EXCLUDED.feito_por, feito_em = EXCLUDED.feito_em, arquivo_nome = EXCLUDED.arquivo_nome,
    arquivo_origem = EXCLUDED.arquivo_origem, arquivo_url = EXCLUDED.arquivo_url,
    onedrive_drive_id = EXCLUDED.onedrive_drive_id, onedrive_item_id = EXCLUDED.onedrive_item_id,
    project_file_id = EXCLUDED.project_file_id;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_entregavel_de_arquivo(uuid, text, text, text, uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_entregavel_de_arquivo(uuid, text, text, text, uuid, text, text, text) TO authenticated;
