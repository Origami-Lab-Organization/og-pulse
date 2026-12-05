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
