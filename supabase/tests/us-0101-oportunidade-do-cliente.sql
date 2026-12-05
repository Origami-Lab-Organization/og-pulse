-- US-0101 — Oportunidade de quem já é cliente, já qualificada, provada contra o banco real (ensaio
-- da migration 20261205120000, colada abaixo entre os marcadores "migration: início" e "migration: fim").
--
-- O QUE PROVA (as tentativas rodam pelo papel `authenticated`, como pelo PostgREST, com a pessoa em
-- `request.jwt.claims`; pessoas, projetos e empresas escolhidos por consulta; o que nasce some no ROLLBACK):
--   t00 escolhas (comercial, quem não edita o Comercial, GP de projeto de cliente em andamento, quem
--       edita projeto sem gerir aquele, admin de projetos, projetos concluído/cancelado/interno,
--       empresas Cliente ativo, Já foi cliente e não cliente, serviço ativo e inativo)
--   t01 cliente_da_empresa: Cliente ativo, com a fonte e o serviço do projeto
--   t02 cliente_da_empresa: empresa que não é cliente ......................... 0 linhas
--   t03 abrir pela empresa Cliente ativo ...................................... grava
--   t04 qualificada, Expansão, serviço, responsável, sem nome, sem projeto
--   t05 quatro evidências confirmadas; A e N com a fonte do cliente
--   t06 empresa que não é cliente; t07 sem serviço; t08 Budget sem fonte;
--   t09 Timing sem texto; t10 serviço inativo ................................. recusa PU001
--   t11 abrir pela empresa Já foi cliente ..................................... fonte "Já foi cliente"
--   t12 segunda Oportunidade do mesmo cliente ................................. as duas
--   t13 INSERT direto em qualificado sem BANT (a trava continua) .............. recusa PU001
--   t14 a gravação comum direto pela API ...................................... recusa 42501
--   t15 sem "Editar empresas e oportunidades" ................................. recusa PU001
--   t16 o GP abre a extensão; t17 ligada ao projeto, GP, nome, empresa, fonte
--   t18 quem não gere o projeto ............................................... recusa PU001
--   t19 concluído; t20 cancelado; t21 interno ou produto ...................... recusa PU001
--   t22 quem executa cada função
--   t30 o rollback tira a coluna e as funções
--
-- COMO RODAR (produção, nada fica gravado): o arquivo abre a transação (BEGIN), aplica a migration
-- dentro dela, faz as provas, aplica o rollback e termina num único SELECT. NÃO há COMMIT.
--   npx supabase db query --linked -f supabase/tests/us-0101-oportunidade-do-cliente.sql

BEGIN;

-- ════════════ migration: início ════════════
-- US-0101 — Nova Oportunidade de quem já é cliente, já qualificada.
--
-- Quem já é cliente não passa pelas etapas de empresa nova: a Oportunidade nasce em "Oportunidade
-- qualificada" com Budget e Timing confirmados (texto e fonte) e Authority e Need gravados pelo
-- relacionamento, com a fonte da relação ("Cliente ativo, projeto Portal"). Duas portas:
--
-- 1. `abrir_oportunidade_do_cliente`: a página da empresa cliente (Cliente ativo ou Já foi cliente,
--    a relação da carteira, ADR-0056), para quem tem `prospeccao:editar`.
-- 2. `abrir_extensao_do_projeto`: o projeto de cliente em andamento (Planejamento, Entrega de Valor
--    ou Encerramento), para quem gere o projeto, como a renovação (US-0043). A Oportunidade fica
--    ligada ao projeto por `prospects.extensao_do_projeto_id`.
--
-- As duas gravam a Oportunidade e as quatro evidências numa transação. As travas do BANT e do
-- serviço não ganham exceção: valem só para `authenticated`/`anon`, e a função confere o serviço e
-- B/T antes de gravar; com as quatro letras confirmadas, a nota é 100.
--
-- `cliente_da_empresa` diz à tela se a empresa é cliente (com uma Oportunidade em andamento, a
-- relação da Base mostra "Sendo abordada" e esconde o "Já foi cliente") e qual serviço sugerir.

-- 1. A ligação com o projeto ----------------------------------------------------------------------

ALTER TABLE public.prospects
  ADD COLUMN IF NOT EXISTS extensao_do_projeto_id uuid REFERENCES public.projects(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.prospects.extensao_do_projeto_id IS
  'Projeto pelo qual a Oportunidade de extensão foi aberta (US-0101); o projeto lista as abertas.';

CREATE INDEX IF NOT EXISTS prospects_extensao_do_projeto_idx
  ON public.prospects (extensao_do_projeto_id) WHERE extensao_do_projeto_id IS NOT NULL;

-- 2. A empresa é cliente? -------------------------------------------------------------------------
-- A mesma regra da relação (`_shared/relacao.ts`, US-0019 e US-0051), pela raiz do CNPJ: projeto do
-- cliente (ou da Oportunidade), Ganho, ou a marca "Cliente antes do Pulse". Cliente ativo com projeto
-- em andamento. Sem nada disso, não devolve linha.

CREATE OR REPLACE FUNCTION public.relacao_de_cliente_da_empresa(p_company_id uuid)
RETURNS TABLE(relacao text, projeto_id uuid, projeto_nome text, servico_id uuid, fonte text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid;
  v_raiz text;
  v_empresas uuid[];
  v_clientes uuid[];
  v_projeto record;
  v_ganho boolean;
  v_antes smallint;
BEGIN
  SELECT pc.tenant_id, CASE WHEN length(pc.cnpj) = 14 THEN left(pc.cnpj, 8) END
    INTO v_tenant, v_raiz
    FROM public.prospect_companies pc
   WHERE pc.id = p_company_id;
  IF v_tenant IS NULL THEN
    RETURN;
  END IF;

  SELECT array_agg(e.id) INTO v_empresas
    FROM public.prospect_companies e
   WHERE e.tenant_id = v_tenant
     AND (e.id = p_company_id OR (v_raiz IS NOT NULL AND left(e.cnpj, 8) = v_raiz));

  SELECT array_agg(c.id) INTO v_clientes
    FROM public.clients c
   WHERE c.tenant_id = v_tenant
     AND (c.id IN (SELECT e.client_id FROM public.prospect_companies e WHERE e.id = ANY (v_empresas))
          OR (v_raiz IS NOT NULL AND left(regexp_replace(coalesce(c.cnpj, ''), '\D', '', 'g'), 8) = v_raiz));

  SELECT p.id, p.name, p.service_line,
         public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) AS ativo
    INTO v_projeto
    FROM public.projects p
   WHERE p.tenant_id = v_tenant
     AND (p.client_id = ANY (coalesce(v_clientes, '{}'))
          OR p.prospect_id IN (SELECT o.id FROM public.prospects o WHERE o.company_id = ANY (v_empresas)))
   ORDER BY public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) DESC,
            CASE WHEN public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) THEN p.start_date
                 ELSE coalesce(p.completed_date, (p.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date, p.end_date, p.start_date)
            END DESC NULLS LAST
   LIMIT 1;

  v_ganho := EXISTS (
    SELECT 1 FROM public.prospects o
     WHERE o.company_id = ANY (v_empresas) AND o.stage IN ('ganho', 'convertido'));

  SELECT m.cliente_antes_do_pulse INTO v_antes
    FROM public.prospect_marcas_da_empresa m
   WHERE m.tenant_id = v_tenant AND v_raiz IS NOT NULL AND m.cnpj_raiz = v_raiz
     AND m.cliente_antes_do_pulse IS NOT NULL
   LIMIT 1;

  IF v_projeto.id IS NULL AND NOT v_ganho AND v_antes IS NULL THEN
    RETURN;
  END IF;

  relacao := CASE WHEN coalesce(v_projeto.ativo, false) THEN 'cliente_ativo' ELSE 'ja_foi_cliente' END;
  projeto_id := v_projeto.id;
  projeto_nome := v_projeto.name;
  SELECT s.id INTO servico_id
    FROM public.services s
   WHERE s.tenant_id = v_tenant AND s.id::text = v_projeto.service_line;
  fonte := left(
    CASE WHEN relacao = 'cliente_ativo' THEN 'Cliente ativo' ELSE 'Já foi cliente' END
    || CASE WHEN v_projeto.id IS NOT NULL THEN ', projeto ' || v_projeto.name
            WHEN v_ganho THEN ', com Ganho'
            ELSE ', antes do Pulse (' || v_antes || ')' END,
    500);
  RETURN NEXT;
END;
$$;

COMMENT ON FUNCTION public.relacao_de_cliente_da_empresa(uuid) IS
  'Cliente ativo ou Já foi cliente da empresa (US-0101), com o projeto mais recente, o serviço dele e a fonte do BANT.';
REVOKE ALL ON FUNCTION public.relacao_de_cliente_da_empresa(uuid) FROM PUBLIC, anon, authenticated;

-- A leitura da tela: quem lê o Comercial, no próprio tenant.
CREATE OR REPLACE FUNCTION public.cliente_da_empresa(p_company_id uuid)
RETURNS TABLE(relacao text, projeto_id uuid, projeto_nome text, servico_id uuid, fonte text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid;
BEGIN
  SELECT pc.tenant_id INTO v_tenant FROM public.prospect_companies pc WHERE pc.id = p_company_id;
  IF v_tenant IS NULL THEN
    RETURN;
  END IF;
  PERFORM public.assert_tenant_access(v_tenant);
  IF NOT public.has_capability(auth.uid(), v_tenant, 'prospeccao:ler') THEN
    RAISE EXCEPTION 'Sem acesso às empresas do Comercial.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT * FROM public.relacao_de_cliente_da_empresa(p_company_id);
END;
$$;

COMMENT ON FUNCTION public.cliente_da_empresa(uuid) IS
  'A empresa é cliente? (US-0101) Para a página da empresa oferecer a Oportunidade já qualificada.';
REVOKE ALL ON FUNCTION public.cliente_da_empresa(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cliente_da_empresa(uuid) TO authenticated;

-- 3. A gravação comum às duas portas --------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.gravar_oportunidade_qualificada_do_cliente(
  p_tenant uuid,
  p_company_id uuid,
  p_service_id uuid,
  p_owner_id uuid,
  p_titulo text,
  p_budget_texto text,
  p_budget_fonte text,
  p_timing_texto text,
  p_timing_fonte text,
  p_fonte_do_cliente text,
  p_extensao_do_projeto_id uuid,
  p_quem uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_titulo text := nullif(btrim(coalesce(p_titulo, '')), '');
BEGIN
  IF p_service_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.services s
      LEFT JOIN public.service_lines l ON l.id = s.service_line_id
     WHERE s.id = p_service_id AND s.tenant_id = p_tenant AND s.is_active AND coalesce(l.is_active, true)) THEN
    RAISE EXCEPTION 'Escolha um serviço ativo do catálogo.' USING ERRCODE = 'PU001';
  END IF;
  IF nullif(btrim(coalesce(p_budget_texto, '')), '') IS NULL OR nullif(btrim(coalesce(p_budget_fonte, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Confirme o Budget com o texto e a fonte.' USING ERRCODE = 'PU001';
  END IF;
  IF nullif(btrim(coalesce(p_timing_texto, '')), '') IS NULL OR nullif(btrim(coalesce(p_timing_fonte, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Confirme o Timing com o texto e a fonte.' USING ERRCODE = 'PU001';
  END IF;
  IF char_length(btrim(p_budget_texto)) > 2000 OR char_length(btrim(p_timing_texto)) > 2000
     OR char_length(btrim(p_budget_fonte)) > 500 OR char_length(btrim(p_timing_fonte)) > 500 THEN
    RAISE EXCEPTION 'O texto vai até 2.000 caracteres e a fonte até 500.' USING ERRCODE = 'PU001';
  END IF;
  IF v_titulo IS NOT NULL AND char_length(v_titulo) > 200 THEN
    RAISE EXCEPTION 'O nome da Oportunidade vai até 200 caracteres.' USING ERRCODE = 'PU001';
  END IF;
  IF p_owner_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.employees e WHERE e.id = p_owner_id AND e.tenant_id = p_tenant) THEN
    RAISE EXCEPTION 'Responsável não encontrado.' USING ERRCODE = 'PU001';
  END IF;

  INSERT INTO public.prospects (tenant_id, company_id, owner_id, lever, stage, created_by, title, service_id, extensao_do_projeto_id)
  VALUES (p_tenant, p_company_id, coalesce(p_owner_id, p_quem), 'expansao', 'qualificado', p_quem,
          v_titulo, p_service_id, p_extensao_do_projeto_id)
  RETURNING id INTO v_id;

  INSERT INTO public.prospect_bant_evidencias (tenant_id, prospect_id, letra, estado, texto, fonte, origem, created_by)
  VALUES
    (p_tenant, v_id, 'B', 'confirmado', btrim(p_budget_texto), btrim(p_budget_fonte), 'pessoa', p_quem),
    (p_tenant, v_id, 'A', 'confirmado', 'Quem decide já contratou a Origami.', p_fonte_do_cliente, 'pessoa', p_quem),
    (p_tenant, v_id, 'N', 'confirmado', 'O próprio cliente pediu a nova Oportunidade.', p_fonte_do_cliente, 'pessoa', p_quem),
    (p_tenant, v_id, 'T', 'confirmado', btrim(p_timing_texto), btrim(p_timing_fonte), 'pessoa', p_quem);

  RETURN v_id;
END;
$$;

COMMENT ON FUNCTION public.gravar_oportunidade_qualificada_do_cliente(uuid, uuid, uuid, uuid, text, text, text, text, text, text, uuid, uuid) IS
  'Grava a Oportunidade qualificada do cliente e as quatro evidências do BANT (US-0101). Só pelas duas portas.';
REVOKE ALL ON FUNCTION public.gravar_oportunidade_qualificada_do_cliente(uuid, uuid, uuid, uuid, text, text, text, text, text, text, uuid, uuid)
  FROM PUBLIC, anon, authenticated;

-- 4. A porta da empresa ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.abrir_oportunidade_do_cliente(
  p_company_id uuid,
  p_service_id uuid,
  p_owner_id uuid,
  p_titulo text,
  p_budget_texto text,
  p_budget_fonte text,
  p_timing_texto text,
  p_timing_fonte text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid;
  v_fonte text;
BEGIN
  SELECT pc.tenant_id INTO v_tenant FROM public.prospect_companies pc WHERE pc.id = p_company_id;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Empresa não encontrada.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM public.assert_tenant_access(v_tenant);
  IF NOT public.has_capability(auth.uid(), v_tenant, 'prospeccao:editar') THEN
    RAISE EXCEPTION 'Só quem edita empresas e oportunidades abre a Oportunidade.' USING ERRCODE = 'PU001';
  END IF;

  SELECT r.fonte INTO v_fonte FROM public.relacao_de_cliente_da_empresa(p_company_id) r;
  IF v_fonte IS NULL THEN
    RAISE EXCEPTION 'A empresa ainda não é cliente: a Oportunidade começa pela Qualificação.' USING ERRCODE = 'PU001';
  END IF;

  RETURN public.gravar_oportunidade_qualificada_do_cliente(
    v_tenant, p_company_id, p_service_id, p_owner_id, p_titulo,
    p_budget_texto, p_budget_fonte, p_timing_texto, p_timing_fonte,
    v_fonte, NULL, public.employee_id_for(auth.uid(), v_tenant));
END;
$$;

COMMENT ON FUNCTION public.abrir_oportunidade_do_cliente(uuid, uuid, uuid, text, text, text, text, text) IS
  'Oportunidade já qualificada da empresa cliente (US-0101), com Budget e Timing confirmados.';
REVOKE ALL ON FUNCTION public.abrir_oportunidade_do_cliente(uuid, uuid, uuid, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.abrir_oportunidade_do_cliente(uuid, uuid, uuid, text, text, text, text, text) TO authenticated;

-- 5. A porta do projeto ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.abrir_extensao_do_projeto(
  p_project_id uuid,
  p_service_id uuid,
  p_owner_id uuid,
  p_titulo text,
  p_budget_texto text,
  p_budget_fonte text,
  p_timing_texto text,
  p_timing_fonte text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  p public.projects%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id;
  -- Projeto inexistente, outro tenant, sem `projeto:editar` ou GP de outro projeto: recusa.
  PERFORM public.exigir_quem_gere_o_projeto(p.tenant_id, p.id);
  IF p.client_id IS NULL OR p.is_billable = false OR p.is_internal_product THEN
    RAISE EXCEPTION 'A extensão vale para projeto de cliente.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) THEN
    RAISE EXCEPTION 'Projeto concluído ou cancelado não abre extensão: abra pela página da empresa.' USING ERRCODE = 'PU001';
  END IF;

  RETURN public.gravar_oportunidade_qualificada_do_cliente(
    p.tenant_id, public.empresa_do_cliente_do_projeto(p.id), p_service_id, coalesce(p_owner_id, p.manager_id), p_titulo,
    p_budget_texto, p_budget_fonte, p_timing_texto, p_timing_fonte,
    left('Cliente ativo, projeto ' || p.name, 500), p.id, public.employee_id_for(auth.uid(), p.tenant_id));
END;
$$;

COMMENT ON FUNCTION public.abrir_extensao_do_projeto(uuid, uuid, uuid, text, text, text, text, text) IS
  'Oportunidade de extensão, já qualificada, aberta pelo GP no projeto de cliente em andamento (US-0101).';
REVOKE ALL ON FUNCTION public.abrir_extensao_do_projeto(uuid, uuid, uuid, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.abrir_extensao_do_projeto(uuid, uuid, uuid, text, text, text, text, text) TO authenticated;

-- O PostgREST relê o schema (coluna e funções novas).
NOTIFY pgrst, 'reload schema';

-- ════════════ migration: fim ════════════

-- ════════════════════════════════════════════════════════════════════════════════════════════
-- PROVAS (depois da migration)
-- ════════════════════════════════════════════════════════════════════════════════════════════

CREATE TEMP TABLE us0101_ensaio (ordem serial, prova text, esperado text, resultado text, detalhe text) ON COMMIT DROP;
GRANT ALL ON us0101_ensaio TO authenticated;
GRANT USAGE ON SEQUENCE us0101_ensaio_ordem_seq TO authenticated;

-- ---------- escolhas por consulta (como postgres) ----------
SELECT set_config('us0101.tenant', (
  SELECT t.id::text FROM public.tenants t
   ORDER BY (SELECT count(*) FROM public.prospects p WHERE p.tenant_id = t.id) DESC, t.id LIMIT 1), true);

-- O comercial: edita empresas e oportunidades.
SELECT set_config('us0101.com_uid', x.auth_id::text, true), set_config('us0101.com', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0101.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND public.has_capability(e.auth_id, e.tenant_id, 'prospeccao:editar')
         ORDER BY e.nome LIMIT 1) x;

-- Quem não edita (nem lê) o Comercial.
SELECT set_config('us0101.sem_uid', coalesce((
  SELECT e.auth_id::text FROM public.employees e
   WHERE e.tenant_id = current_setting('us0101.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
     AND NOT public.has_capability(e.auth_id, e.tenant_id, 'prospeccao:editar')
   ORDER BY public.has_capability(e.auth_id, e.tenant_id, 'prospeccao:ler'), e.nome LIMIT 1), ''), true);

-- Projeto de cliente em andamento cujo GP edita projeto (o GP, de preferência, sem gerir qualquer projeto).
SELECT set_config('us0101.proj', x.id::text, true), set_config('us0101.proj_nome', x.name, true),
       set_config('us0101.gp_uid', x.auth_id::text, true), set_config('us0101.gp', x.manager_id::text, true)
  FROM (SELECT p.id, p.name, p.manager_id, e.auth_id FROM public.projects p
          JOIN public.employees e ON e.id = p.manager_id
         WHERE p.tenant_id = current_setting('us0101.tenant')::uuid AND p.client_id IS NOT NULL
           AND p.is_billable AND NOT p.is_internal_product
           AND public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at)
           AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND public.has_capability(e.auth_id, p.tenant_id, 'projeto:editar')
         ORDER BY public.has_capability(e.auth_id, p.tenant_id, 'projeto:gerir-qualquer'), p.name LIMIT 1) x;

-- Quem edita projeto mas não gere aquele (nem qualquer um).
SELECT set_config('us0101.outro_uid', coalesce((
  SELECT e.auth_id::text FROM public.employees e
   WHERE e.tenant_id = current_setting('us0101.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
     AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
     AND NOT public.can_manage_project(e.auth_id, current_setting('us0101.proj')::uuid)
   ORDER BY e.nome LIMIT 1), ''), true);

-- O admin de projetos: gere qualquer projeto (prova as recusas pela fase, não pela permissão).
SELECT set_config('us0101.adm_uid', (
  SELECT e.auth_id::text FROM public.employees e
   WHERE e.tenant_id = current_setting('us0101.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
     AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
     AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:gerir-qualquer')
   ORDER BY e.nome LIMIT 1), true);

-- Projetos que não abrem extensão.
SELECT set_config('us0101.concluido', coalesce((SELECT p.id::text FROM public.projects p
   WHERE p.tenant_id = current_setting('us0101.tenant')::uuid AND p.client_id IS NOT NULL
     AND p.portfolio_stage = 'completed' AND p.cancelled_at IS NULL ORDER BY p.name LIMIT 1), ''), true);
SELECT set_config('us0101.cancelado', coalesce((SELECT p.id::text FROM public.projects p
   WHERE p.tenant_id = current_setting('us0101.tenant')::uuid AND p.client_id IS NOT NULL
     AND p.cancelled_at IS NOT NULL ORDER BY p.name LIMIT 1), ''), true);
SELECT set_config('us0101.interno', coalesce((SELECT p.id::text FROM public.projects p
   WHERE p.tenant_id = current_setting('us0101.tenant')::uuid
     AND (p.client_id IS NULL OR NOT p.is_billable OR p.is_internal_product)
     AND public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) ORDER BY p.name LIMIT 1), ''), true);

-- Empresas: Cliente ativo (a do projeto), Já foi cliente e uma que não é cliente.
SELECT set_config('us0101.emp_ativo', public.empresa_do_cliente_do_projeto(current_setting('us0101.proj')::uuid)::text, true);
SELECT set_config('us0101.emp_foi', coalesce((
  SELECT pc.id::text FROM public.prospect_companies pc
   CROSS JOIN LATERAL public.relacao_de_cliente_da_empresa(pc.id) r
   WHERE pc.tenant_id = current_setting('us0101.tenant')::uuid AND r.relacao = 'ja_foi_cliente'
   ORDER BY pc.name LIMIT 1), ''), true);
SELECT set_config('us0101.emp_nao', (
  SELECT pc.id::text FROM public.prospect_companies pc
   WHERE pc.tenant_id = current_setting('us0101.tenant')::uuid
     AND NOT EXISTS (SELECT 1 FROM public.relacao_de_cliente_da_empresa(pc.id))
   ORDER BY pc.name LIMIT 1), true);

-- Serviços: um ativo (numa linha ativa) e, se houver, um inativo.
SELECT set_config('us0101.servico', (
  SELECT s.id::text FROM public.services s LEFT JOIN public.service_lines l ON l.id = s.service_line_id
   WHERE s.tenant_id = current_setting('us0101.tenant')::uuid AND s.is_active AND coalesce(l.is_active, true)
   ORDER BY s.name LIMIT 1), true);
SELECT set_config('us0101.servico_inativo', coalesce((
  SELECT s.id::text FROM public.services s
   WHERE s.tenant_id = current_setting('us0101.tenant')::uuid AND NOT s.is_active ORDER BY s.name LIMIT 1), ''), true);

INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe)
SELECT 't00 escolhas', 'todas',
       CASE WHEN current_setting('us0101.com_uid', true) IS NOT NULL AND current_setting('us0101.gp_uid', true) IS NOT NULL
                 AND current_setting('us0101.adm_uid', true) IS NOT NULL AND current_setting('us0101.emp_nao', true) IS NOT NULL
                 AND current_setting('us0101.servico', true) IS NOT NULL THEN 'todas' ELSE 'FALTA' END,
       json_build_object('sem', current_setting('us0101.sem_uid') <> '', 'outro', current_setting('us0101.outro_uid') <> '',
                         'concluido', current_setting('us0101.concluido') <> '', 'cancelado', current_setting('us0101.cancelado') <> '',
                         'interno', current_setting('us0101.interno') <> '', 'foi', current_setting('us0101.emp_foi') <> '',
                         'inativo', current_setting('us0101.servico_inativo') <> '')::text;

-- ════════════ o comercial ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0101.com_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe)
  SELECT 't01 cliente_da_empresa: a empresa do projeto é Cliente ativo', 'cliente_ativo',
         coalesce(max(relacao), 'nenhuma'), max(fonte) || ' · serviço ' || coalesce(max(servico_id::text), '—')
    FROM public.cliente_da_empresa(current_setting('us0101.emp_ativo')::uuid);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t01 cliente_da_empresa', 'cliente_ativo', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  INSERT INTO us0101_ensaio (prova, esperado, resultado)
  SELECT 't02 cliente_da_empresa: empresa que não é cliente', '0 linhas', count(*) || ' linhas'
    FROM public.cliente_da_empresa(current_setting('us0101.emp_nao')::uuid);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t02 cliente_da_empresa', '0 linhas', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v uuid; BEGIN
  v := public.abrir_oportunidade_do_cliente(current_setting('us0101.emp_ativo')::uuid, current_setting('us0101.servico')::uuid,
         current_setting('us0101.com')::uuid, NULL, 'Verba de 80 mil aprovada', 'Reunião de 04/12', 'Começar em janeiro', 'E-mail de 05/12');
  PERFORM set_config('us0101.op1', v::text, true);
  INSERT INTO us0101_ensaio (prova, esperado, resultado) VALUES ('t03 abrir pela empresa Cliente ativo', 'grava', 'grava');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t03 abrir pela empresa Cliente ativo', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe)
  SELECT 't04 a Oportunidade: qualificada, Expansão, serviço, responsável, sem nome, sem projeto',
         'qualificado expansao serviço responsável sem-nome sem-projeto',
         p.stage || ' ' || coalesce(p.lever, '—') || ' '
           || CASE WHEN p.service_id::text = current_setting('us0101.servico') THEN 'serviço' ELSE 'SERVIÇO ERRADO' END || ' '
           || CASE WHEN p.owner_id::text = current_setting('us0101.com') THEN 'responsável' ELSE 'RESPONSÁVEL ERRADO' END || ' '
           || CASE WHEN p.title IS NULL THEN 'sem-nome' ELSE 'COM NOME' END || ' '
           || CASE WHEN p.extensao_do_projeto_id IS NULL THEN 'sem-projeto' ELSE 'COM PROJETO' END,
         p.id::text
    FROM public.prospects p WHERE p.id = current_setting('us0101.op1')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t04 a Oportunidade', 'conferida', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe)
  SELECT 't05 as quatro evidências confirmadas e aceitas; A e N com a fonte do cliente',
         'A:Cliente ativo B:Reunião de 04/12 N:Cliente ativo T:E-mail de 05/12',
         string_agg(e.letra || ':' || CASE WHEN e.letra IN ('A', 'N') THEN split_part(e.fonte, ',', 1) ELSE e.fonte END, ' ' ORDER BY e.letra),
         string_agg(e.letra || '=' || e.estado || '/' || e.situacao || '/' || e.origem || ' «' || e.texto || '» [' || e.fonte || ']', ' | ' ORDER BY e.letra)
    FROM public.prospect_bant_evidencias e WHERE e.prospect_id = current_setting('us0101.op1')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t05 evidências', 'quatro', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.abrir_oportunidade_do_cliente(current_setting('us0101.emp_nao')::uuid, current_setting('us0101.servico')::uuid,
            NULL, NULL, 'Verba', 'Reunião', 'Janeiro', 'E-mail');
  INSERT INTO us0101_ensaio (prova, esperado, resultado) VALUES ('t06 empresa que não é cliente', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t06 empresa que não é cliente', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.abrir_oportunidade_do_cliente(current_setting('us0101.emp_ativo')::uuid, NULL, NULL, NULL, 'Verba', 'Reunião', 'Janeiro', 'E-mail');
  INSERT INTO us0101_ensaio (prova, esperado, resultado) VALUES ('t07 sem serviço', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t07 sem serviço', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.abrir_oportunidade_do_cliente(current_setting('us0101.emp_ativo')::uuid, current_setting('us0101.servico')::uuid,
            NULL, NULL, 'Verba', '   ', 'Janeiro', 'E-mail');
  INSERT INTO us0101_ensaio (prova, esperado, resultado) VALUES ('t08 Budget sem fonte', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t08 Budget sem fonte', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.abrir_oportunidade_do_cliente(current_setting('us0101.emp_ativo')::uuid, current_setting('us0101.servico')::uuid,
            NULL, NULL, 'Verba', 'Reunião', NULL, 'E-mail');
  INSERT INTO us0101_ensaio (prova, esperado, resultado) VALUES ('t09 Timing sem texto', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t09 Timing sem texto', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  IF current_setting('us0101.servico_inativo') = '' THEN
    INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t10 serviço inativo', 'recusa PU001', 'recusa PU001', 'sem serviço inativo no tenant: não se aplica');
    RETURN;
  END IF;
  PERFORM public.abrir_oportunidade_do_cliente(current_setting('us0101.emp_ativo')::uuid, current_setting('us0101.servico_inativo')::uuid,
            NULL, NULL, 'Verba', 'Reunião', 'Janeiro', 'E-mail');
  INSERT INTO us0101_ensaio (prova, esperado, resultado) VALUES ('t10 serviço inativo', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t10 serviço inativo', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v uuid; BEGIN
  IF current_setting('us0101.emp_foi') = '' THEN
    INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t11 abrir pela empresa Já foi cliente', 'Já foi cliente', 'Já foi cliente', 'sem empresa Já foi cliente: não se aplica');
    RETURN;
  END IF;
  v := public.abrir_oportunidade_do_cliente(current_setting('us0101.emp_foi')::uuid, current_setting('us0101.servico')::uuid,
         NULL, 'Contrato novo', 'Verba', 'Reunião', 'Janeiro', 'E-mail');
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe)
  SELECT 't11 abrir pela empresa Já foi cliente', 'Já foi cliente', split_part(e.fonte, ',', 1), e.fonte || ' · nome ' || p.title
    FROM public.prospect_bant_evidencias e JOIN public.prospects p ON p.id = e.prospect_id
   WHERE e.prospect_id = v AND e.letra = 'A';
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t11 abrir pela empresa Já foi cliente', 'Já foi cliente', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.abrir_oportunidade_do_cliente(current_setting('us0101.emp_ativo')::uuid, current_setting('us0101.servico')::uuid,
            NULL, 'Segunda', 'Verba', 'Reunião', 'Janeiro', 'E-mail');
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe)
  SELECT 't12 segunda Oportunidade do mesmo cliente', '2 em andamento', count(*) || ' em andamento', NULL
    FROM public.prospects p
   WHERE p.company_id = current_setting('us0101.emp_ativo')::uuid AND p.stage = 'qualificado' AND p.lever = 'expansao'
     AND p.created_at = now();
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t12 segunda Oportunidade', '2 em andamento', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- A trava do BANT continua para o resto: INSERT direto em "Oportunidade qualificada" sem BANT.
DO $$ BEGIN
  INSERT INTO public.prospects (tenant_id, company_id, stage, service_id, created_by)
  VALUES (current_setting('us0101.tenant')::uuid, current_setting('us0101.emp_ativo')::uuid, 'qualificado',
          current_setting('us0101.servico')::uuid, current_setting('us0101.com')::uuid);
  INSERT INTO us0101_ensaio (prova, esperado, resultado) VALUES ('t13 INSERT direto qualificado sem BANT', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t13 INSERT direto qualificado sem BANT', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.gravar_oportunidade_qualificada_do_cliente(current_setting('us0101.tenant')::uuid, current_setting('us0101.emp_nao')::uuid,
            current_setting('us0101.servico')::uuid, NULL, NULL, 'a', 'b', 'c', 'd', 'e', NULL, NULL);
  INSERT INTO us0101_ensaio (prova, esperado, resultado) VALUES ('t14 a gravação comum direto pela API', 'recusa 42501', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t14 a gravação comum direto pela API', 'recusa 42501', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;

-- ════════════ quem não edita o Comercial ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', nullif(current_setting('us0101.sem_uid'), ''), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  IF current_setting('us0101.sem_uid') = '' THEN
    INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t15 sem "Editar empresas e oportunidades"', 'recusa PU001', 'recusa PU001', 'todos editam: não se aplica');
    RETURN;
  END IF;
  PERFORM public.abrir_oportunidade_do_cliente(current_setting('us0101.emp_ativo')::uuid, current_setting('us0101.servico')::uuid,
            NULL, NULL, 'Verba', 'Reunião', 'Janeiro', 'E-mail');
  INSERT INTO us0101_ensaio (prova, esperado, resultado) VALUES ('t15 sem "Editar empresas e oportunidades"', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t15 sem "Editar empresas e oportunidades"', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;

-- ════════════ o GP do projeto ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0101.gp_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ DECLARE v uuid; BEGIN
  v := public.abrir_extensao_do_projeto(current_setting('us0101.proj')::uuid, current_setting('us0101.servico')::uuid,
         NULL, 'Extensão — ' || current_setting('us0101.proj_nome'), 'Aditivo de 40 mil', 'Reunião de status', 'Março', 'Ata de 03/12');
  PERFORM set_config('us0101.ext', v::text, true);
  INSERT INTO us0101_ensaio (prova, esperado, resultado) VALUES ('t16 o GP abre a extensão do próprio projeto', 'grava', 'grava');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t16 o GP abre a extensão do próprio projeto', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;

INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe)
SELECT 't17 a extensão: qualificada, ligada ao projeto, GP responsável, nome, empresa do cliente, fonte do projeto',
       'qualificado projeto GP nome empresa fonte',
       p.stage || ' '
         || CASE WHEN p.extensao_do_projeto_id::text = current_setting('us0101.proj') THEN 'projeto' ELSE 'SEM PROJETO' END || ' '
         || CASE WHEN p.owner_id::text = current_setting('us0101.gp') THEN 'GP' ELSE 'OUTRO RESPONSÁVEL' END || ' '
         || CASE WHEN p.title = 'Extensão — ' || current_setting('us0101.proj_nome') THEN 'nome' ELSE 'NOME ERRADO' END || ' '
         || CASE WHEN p.company_id::text = current_setting('us0101.emp_ativo') THEN 'empresa' ELSE 'OUTRA EMPRESA' END || ' '
         || CASE WHEN a.fonte = 'Cliente ativo, projeto ' || current_setting('us0101.proj_nome') THEN 'fonte' ELSE 'FONTE ERRADA' END,
       a.fonte
  FROM public.prospects p
  LEFT JOIN public.prospect_bant_evidencias a ON a.prospect_id = p.id AND a.letra = 'A'
 WHERE p.id = nullif(current_setting('us0101.ext', true), '')::uuid;

-- ════════════ quem edita projeto mas não gere este ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', nullif(current_setting('us0101.outro_uid'), ''), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  IF current_setting('us0101.outro_uid') = '' THEN
    INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t18 quem não gere o projeto', 'recusa PU001', 'recusa PU001', 'ninguém fora: não se aplica');
    RETURN;
  END IF;
  PERFORM public.abrir_extensao_do_projeto(current_setting('us0101.proj')::uuid, current_setting('us0101.servico')::uuid,
            NULL, NULL, 'Verba', 'Reunião', 'Janeiro', 'E-mail');
  INSERT INTO us0101_ensaio (prova, esperado, resultado) VALUES ('t18 quem não gere o projeto', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES ('t18 quem não gere o projeto', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;

-- ════════════ o admin de projetos: as recusas pela fase e pelo tipo ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0101.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT * FROM (VALUES ('t19 projeto concluído', 'us0101.concluido'), ('t20 projeto cancelado', 'us0101.cancelado'),
                                 ('t21 projeto interno ou produto', 'us0101.interno')) AS x(prova, chave) LOOP
    BEGIN
      IF current_setting(r.chave) = '' THEN
        INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES (r.prova, 'recusa PU001', 'recusa PU001', 'sem caso no tenant: não se aplica');
        CONTINUE;
      END IF;
      PERFORM public.abrir_extensao_do_projeto(current_setting(r.chave)::uuid, current_setting('us0101.servico')::uuid,
                NULL, NULL, 'Verba', 'Reunião', 'Janeiro', 'E-mail');
      INSERT INTO us0101_ensaio (prova, esperado, resultado) VALUES (r.prova, 'recusa PU001', 'GRAVOU');
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO us0101_ensaio (prova, esperado, resultado, detalhe) VALUES (r.prova, 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
    END;
  END LOOP;
END $$;

RESET ROLE;

-- ════════════ permissões das funções ════════════
INSERT INTO us0101_ensaio (prova, esperado, resultado)
SELECT 't22 quem executa: as três da tela para authenticated; a gravação e a relação internas; anon nenhuma',
       'tela sim · internas não · anon não',
       CASE WHEN has_function_privilege('authenticated', 'public.abrir_oportunidade_do_cliente(uuid,uuid,uuid,text,text,text,text,text)', 'EXECUTE')
                 AND has_function_privilege('authenticated', 'public.abrir_extensao_do_projeto(uuid,uuid,uuid,text,text,text,text,text)', 'EXECUTE')
                 AND has_function_privilege('authenticated', 'public.cliente_da_empresa(uuid)', 'EXECUTE')
            THEN 'tela sim' ELSE 'TELA NÃO' END || ' · '
       || CASE WHEN NOT has_function_privilege('authenticated', 'public.gravar_oportunidade_qualificada_do_cliente(uuid,uuid,uuid,uuid,text,text,text,text,text,text,uuid,uuid)', 'EXECUTE')
                 AND NOT has_function_privilege('authenticated', 'public.relacao_de_cliente_da_empresa(uuid)', 'EXECUTE')
            THEN 'internas não' ELSE 'INTERNAS SIM' END || ' · '
       || CASE WHEN NOT has_function_privilege('anon', 'public.abrir_oportunidade_do_cliente(uuid,uuid,uuid,text,text,text,text,text)', 'EXECUTE')
                 AND NOT has_function_privilege('anon', 'public.abrir_extensao_do_projeto(uuid,uuid,uuid,text,text,text,text,text)', 'EXECUTE')
                 AND NOT has_function_privilege('anon', 'public.cliente_da_empresa(uuid)', 'EXECUTE')
            THEN 'anon não' ELSE 'ANON SIM' END;

-- ════════════ rollback: início ════════════
-- Rollback da US-0101 (20261205120000_oportunidade_do_cliente.sql). As Oportunidades já abertas
-- continuam, só perdem a ligação com o projeto.

DROP FUNCTION IF EXISTS public.abrir_extensao_do_projeto(uuid, uuid, uuid, text, text, text, text, text);
DROP FUNCTION IF EXISTS public.abrir_oportunidade_do_cliente(uuid, uuid, uuid, text, text, text, text, text);
DROP FUNCTION IF EXISTS public.gravar_oportunidade_qualificada_do_cliente(uuid, uuid, uuid, uuid, text, text, text, text, text, text, uuid, uuid);
DROP FUNCTION IF EXISTS public.cliente_da_empresa(uuid);
DROP FUNCTION IF EXISTS public.relacao_de_cliente_da_empresa(uuid);

DROP INDEX IF EXISTS public.prospects_extensao_do_projeto_idx;
ALTER TABLE public.prospects DROP COLUMN IF EXISTS extensao_do_projeto_id;

NOTIFY pgrst, 'reload schema';
-- ════════════ rollback: fim ════════════

INSERT INTO us0101_ensaio (prova, esperado, resultado)
SELECT 't30 o rollback tira a coluna e as funções', 'nada da US-0101',
       CASE WHEN to_regproc('public.abrir_oportunidade_do_cliente') IS NULL AND to_regproc('public.abrir_extensao_do_projeto') IS NULL
                 AND to_regproc('public.cliente_da_empresa') IS NULL AND to_regproc('public.relacao_de_cliente_da_empresa') IS NULL
                 AND to_regproc('public.gravar_oportunidade_qualificada_do_cliente') IS NULL
                 AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                                   AND table_name = 'prospects' AND column_name = 'extensao_do_projeto_id')
            THEN 'nada da US-0101' ELSE 'SOBROU' END;

-- ---------- resultado (único SELECT final) ----------
SELECT ordem, CASE WHEN resultado = esperado THEN 'ok' ELSE 'FALHOU' END AS situacao,
       prova, esperado, resultado, detalhe
  FROM us0101_ensaio ORDER BY ordem;
