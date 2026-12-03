-- US-0043 (02/12/2026) — parte 1: a decisão de renovação do projeto.
--
-- 45 dias antes do fim, o GP de um projeto da linha Projetos decide a continuidade: abre uma
-- Oportunidade de renovação no Pipeline ou confirma que o projeto encerra. A decisão vale uma vez
-- (quem, quando e qual); o admin pode desfazer, e a Oportunidade já aberta continua no Pipeline.
--
-- 1. Capacidade `projeto:reabrir` (ADR-0027): desfazer a decisão de renovação e, na parte 3,
--    reabrir o projeto concluído. Nasce espelhando `projeto:gerir-qualquer`, a capacidade de admin
--    sobre projetos que o banco já usa (US-0030). Decidir, entregar e concluir seguem
--    `projeto:editar` + `can_manage_project`, como editar o projeto.
-- 2. `prospects.renovacao_do_projeto_id`: a Oportunidade de renovação liga ao projeto de origem.
-- 2a. `service_lines.portfolio`: a linha diz se é de Projetos, Governo ou Fomento, sem depender do nome.
-- 3. `project_renovacoes`: a decisão, com histórico (desfazer marca `desfeita_*`, não apaga).
--    Uma decisão valendo por projeto (índice único parcial): dois cliques ou duas pessoas ao mesmo
--    tempo não abrem duas renovações — a função ainda trava a linha do projeto antes de conferir.
-- 4. Funções definer, com a guarda de tenant da ADR-0021:
--    - `decidir_renovacao(projeto, 'renovacao' | 'encerra')`, para o GP do projeto ou o admin;
--    - `desfazer_decisao_de_renovacao(projeto)`, só com `projeto:reabrir`.
--
-- O GP não tem `prospeccao:editar`: a Oportunidade nasce pela função definer, restrita ao projeto
-- que a pessoa gere, e nada nela dá acesso ao Pipeline. Ela nasce direto em "Oportunidade
-- qualificada", por INSERT. O BANT da US-0038 (gatilho `prospects_exige_bant_para_qualificar`) era
-- exigido só no UPDATE OF stage; esta migration o exige também no INSERT de quem chega pela API
-- (`authenticated`), para nenhuma Oportunidade nascer qualificada sem BANT. A renovação passa porque
-- nasce dentro da função definer, e a carga do tenant de demonstração porque roda como service_role.
--
-- Rollback: supabase/rollback/20261203110000_renovacao_do_projeto_rollback.sql

-- ── 1. Capacidade ──────────────────────────────────────────────────────────────────────────

INSERT INTO public.capabilities (key, domain, label, description, is_sensitive) VALUES
  ('projeto:reabrir', 'projeto', 'Reabrir projeto concluído',
   'Reabrir o projeto concluído, que volta ao Encerramento, e desfazer a decisão de renovação (US-0043).', false)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.role_capabilities DISABLE TRIGGER trg_role_capabilities_keeps_admin;
ALTER TABLE public.user_capability_overrides DISABLE TRIGGER trg_user_capability_overrides_keeps_admin;

INSERT INTO public.role_capabilities (role_id, capability, enabled)
SELECT rc.role_id, 'projeto:reabrir', true
FROM public.role_capabilities rc
WHERE rc.capability = 'projeto:gerir-qualquer' AND rc.enabled
ON CONFLICT (role_id, capability) DO NOTHING;

INSERT INTO public.default_role_capabilities (role_name, capability)
SELECT drc.role_name, 'projeto:reabrir'
FROM public.default_role_capabilities drc
WHERE drc.capability = 'projeto:gerir-qualquer'
ON CONFLICT (role_name, capability) DO NOTHING;

INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT DISTINCT o.user_id, o.tenant_id, 'projeto:reabrir', o.enabled,
       'espelhamento de projeto:gerir-qualquer (encerramento com renovação, US-0043, 03/12/2026)'
FROM public.user_capability_overrides o
WHERE o.capability = 'projeto:gerir-qualquer'
ON CONFLICT (user_id, tenant_id, capability) DO NOTHING;

ALTER TABLE public.user_capability_overrides ENABLE TRIGGER trg_user_capability_overrides_keeps_admin;
ALTER TABLE public.role_capabilities ENABLE TRIGGER trg_role_capabilities_keeps_admin;

-- ── 2. A Oportunidade sabe de que projeto é a renovação ────────────────────────────────────

ALTER TABLE public.prospects
  ADD COLUMN IF NOT EXISTS renovacao_do_projeto_id uuid REFERENCES public.projects(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.prospects.renovacao_do_projeto_id IS
  'US-0043: projeto de origem da Oportunidade de renovação, aberta pelo GP no projeto. NULL nas demais.';

CREATE INDEX IF NOT EXISTS prospects_renovacao_do_projeto_idx
  ON public.prospects (renovacao_do_projeto_id) WHERE renovacao_do_projeto_id IS NOT NULL;

-- ── 2a. A linha do catálogo diz a que portfólio pertence ──────────────────────────────────────

-- O encerramento com renovação vale para a linha Projetos; Governo e Fomento têm épicos próprios.
-- A regra não lê o nome (texto livre, que o admin renomeia no catálogo): lê esta marca, no modelo
-- de `services.regra_de_fit` (US-0047). Nasce 'projetos'; as linhas hoje chamadas Governo e Fomento
-- recebem a marca delas aqui. A escolha na tela do catálogo entra com os épicos de Governo e Fomento.
ALTER TABLE public.service_lines
  ADD COLUMN IF NOT EXISTS portfolio text NOT NULL DEFAULT 'projetos';
ALTER TABLE public.service_lines DROP CONSTRAINT IF EXISTS service_lines_portfolio_check;
ALTER TABLE public.service_lines
  ADD CONSTRAINT service_lines_portfolio_check CHECK (portfolio IN ('projetos', 'governo', 'fomento'));
UPDATE public.service_lines SET portfolio = lower(btrim(name))
 WHERE lower(btrim(name)) IN ('governo', 'fomento') AND portfolio = 'projetos';

COMMENT ON COLUMN public.service_lines.portfolio IS
  'US-0043: portfólio da linha (projetos, governo, fomento). Só a linha projetos tem renovação e '
  'entregáveis de encerramento. Não depende do nome, que o admin renomeia.';

-- ── 3. A decisão ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.project_renovacoes (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  project_id   uuid        NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  decisao      text        NOT NULL CHECK (decisao IN ('renovacao', 'encerra')),
  prospect_id  uuid        REFERENCES public.prospects(id) ON DELETE SET NULL,
  decidida_por uuid        REFERENCES public.employees(id),
  decidida_em  timestamptz NOT NULL DEFAULT now(),
  desfeita_por uuid        REFERENCES public.employees(id),
  desfeita_em  timestamptz
);

COMMENT ON TABLE public.project_renovacoes IS
  'US-0043: decisão de renovação do projeto (abrir Oportunidade ou confirmar que encerra). Uma valendo '
  'por projeto; o admin desfaz marcando desfeita_*. Escrita só por decidir_renovacao e '
  'desfazer_decisao_de_renovacao.';

CREATE UNIQUE INDEX IF NOT EXISTS project_renovacoes_uma_valendo
  ON public.project_renovacoes (project_id) WHERE desfeita_em IS NULL;

ALTER TABLE public.project_renovacoes ENABLE ROW LEVEL SECURITY;

-- Quem vê o projeto vê a decisão (a leitura de `projects` é do tenant inteiro): o aviso aparece
-- também para quem não é GP nem admin (cenário 6). Sem policy de escrita: só pelas funções.
DROP POLICY IF EXISTS "Ler a decisão de renovação do projeto" ON public.project_renovacoes;
CREATE POLICY "Ler a decisão de renovação do projeto" ON public.project_renovacoes
  FOR SELECT TO authenticated
  USING (public.user_belongs_to_tenant(auth.uid(), tenant_id));

GRANT SELECT ON public.project_renovacoes TO authenticated;

-- ── 3a. BANT também ao nascer qualificada ─────────────────────────────────────────────────────

-- Quem cria pela API não escolhe nascer em "Oportunidade qualificada": a mesma guarda do UPDATE
-- (US-0038) vale no INSERT. Sem evidência aceita (Oportunidade nova não tem), a nota é 0 e recusa.
-- `current_user` é `authenticated` no PostgREST; dentro de `abrir_oportunidade_de_renovacao`
-- (definer) é o dono da função, e na carga do tenant de demonstração é service_role.
DROP TRIGGER IF EXISTS prospects_exige_bant_ao_nascer_qualificada ON public.prospects;
CREATE TRIGGER prospects_exige_bant_ao_nascer_qualificada
  BEFORE INSERT ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'qualificado' AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_exige_bant_para_qualificar();

-- ── 4. Funções ─────────────────────────────────────────────────────────────────────────────

-- O projeto entra no encerramento com renovação e entregáveis: de cliente (nem interno nem produto,
-- ADR-0049), não contínuo, com data de fim, e que segue a linha Projetos: toda linha do catálogo
-- (US-0048) menos as marcadas Governo e Fomento (`service_lines.portfolio`), que têm épico próprio.
-- Linha antiga, serviço com a chave fixa de antes do catálogo e projeto sem serviço também seguem
-- (Victor Couto, 02/12/2026).
CREATE OR REPLACE FUNCTION public.projeto_no_encerramento_com_renovacao(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.projects p
      LEFT JOIN public.services s ON s.id::text = p.service_line AND s.tenant_id = p.tenant_id
      LEFT JOIN public.service_lines l ON l.id = s.service_line_id
     WHERE p.id = p_project_id
       AND p.is_billable
       AND NOT p.is_internal_product
       AND p.client_id IS NOT NULL
       AND NOT p.is_continuous
       AND p.end_date IS NOT NULL
       AND coalesce(l.portfolio, 'projetos') = 'projetos'
  );
$$;

REVOKE ALL ON FUNCTION public.projeto_no_encerramento_com_renovacao(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.projeto_no_encerramento_com_renovacao(uuid) TO authenticated;

-- Guarda comum: projeto existe, quem chama é do tenant (ADR-0021) e gere o projeto com
-- `projeto:editar` — a mesma pergunta da policy de UPDATE de `projects`.
CREATE OR REPLACE FUNCTION public.exigir_quem_gere_o_projeto(p_tenant_id uuid, p_project_id uuid)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_project_id IS NULL THEN
    RAISE EXCEPTION 'Projeto não encontrado.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM public.assert_tenant_access(p_tenant_id);
  IF NOT public.has_capability(auth.uid(), p_tenant_id, 'projeto:editar')
     OR NOT public.can_manage_project(auth.uid(), p_project_id) THEN
    RAISE EXCEPTION 'Só o GP do projeto ou o admin faz isso.' USING ERRCODE = 'PU001';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.exigir_quem_gere_o_projeto(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- A empresa do cliente do projeto (US-0045: `prospect_companies.client_id`). Cliente de antes da
-- US-0045 ainda sem empresa (regularização da US-0052): a de mesmo CNPJ, matriz ou filial; sem
-- nenhuma, a empresa nasce do cliente, ligada a ele, para a renovação não depender da regularização.
CREATE OR REPLACE FUNCTION public.empresa_do_cliente_do_projeto(p_project_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.projects%ROWTYPE;
  c public.clients%ROWTYPE;
  v_empresa uuid;
  v_cnpj text;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id;
  SELECT id INTO v_empresa FROM public.prospect_companies
   WHERE tenant_id = p.tenant_id AND client_id = p.client_id ORDER BY created_at LIMIT 1;
  IF v_empresa IS NOT NULL THEN
    RETURN v_empresa;
  END IF;

  SELECT * INTO c FROM public.clients WHERE id = p.client_id;
  v_cnpj := nullif(regexp_replace(coalesce(c.cnpj, ''), '\D', '', 'g'), '');
  v_cnpj := CASE WHEN length(v_cnpj) = 14 THEN v_cnpj END;
  SELECT id INTO v_empresa FROM public.prospect_companies
   WHERE tenant_id = p.tenant_id AND v_cnpj IS NOT NULL AND (cnpj = v_cnpj OR v_cnpj = ANY (filiais))
   ORDER BY created_at LIMIT 1;
  IF v_empresa IS NOT NULL THEN
    RETURN v_empresa;
  END IF;

  INSERT INTO public.prospect_companies (tenant_id, name, cnpj, client_id)
  VALUES (p.tenant_id, left(coalesce(nullif(btrim(c.trading_name), ''), c.company_name), 160), v_cnpj, c.id)
  RETURNING id INTO v_empresa;
  RETURN v_empresa;
END;
$$;

REVOKE ALL ON FUNCTION public.empresa_do_cliente_do_projeto(uuid) FROM PUBLIC, anon, authenticated;

-- Aviso no sino a quem edita a Prospecção (menos quem abriu). Com outra Oportunidade da empresa em
-- andamento (cenário 4a), um segundo aviso aponta para ela.
CREATE OR REPLACE FUNCTION public.avisar_renovacao_aberta(p_prospect_id uuid, p_outra_id uuid, p_quem uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
  v_projeto text;
  v_empresa text;
  v_quem text;
BEGIN
  SELECT pr.tenant_id, p.name, co.name INTO v_tenant, v_projeto, v_empresa
    FROM public.prospects pr
    JOIN public.projects p ON p.id = pr.renovacao_do_projeto_id
    JOIN public.prospect_companies co ON co.id = pr.company_id
   WHERE pr.id = p_prospect_id;
  SELECT nome INTO v_quem FROM public.employees WHERE id = p_quem;

  INSERT INTO public.notifications (tenant_id, recipient_id, type, category, title, message, action_url, reference_id)
  SELECT v_tenant, e.id, a.tipo, 'comercial', a.titulo, a.mensagem, '/comercial/prospeccao?oportunidade=' || a.alvo, a.alvo
    FROM public.users_with_capability(v_tenant, 'prospeccao:editar') u
    JOIN public.employees e ON e.auth_id = u.user_id AND e.tenant_id = v_tenant
   CROSS JOIN (VALUES
     ('renovacao_aberta', p_prospect_id, 'Renovação aberta — ' || v_projeto,
      coalesce(v_quem, 'O GP') || ' abriu a Oportunidade de renovação de ' || v_empresa || '.'
        || CASE WHEN p_outra_id IS NOT NULL THEN ' A empresa já tem outra Oportunidade em andamento.' ELSE '' END),
     ('renovacao_com_outra_em_andamento', p_outra_id, 'Outra Oportunidade em andamento — ' || v_empresa,
      'A renovação de ' || v_projeto || ' foi aberta, e a empresa já tinha esta Oportunidade em andamento.')
   ) AS a(tipo, alvo, titulo, mensagem)
   WHERE a.alvo IS NOT NULL
     AND e.id IS DISTINCT FROM p_quem;
END;
$$;

REVOKE ALL ON FUNCTION public.avisar_renovacao_aberta(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;

-- Abre (ou reaproveita) a Oportunidade de renovação: empresa do cliente, Oportunidade qualificada,
-- alavanca Expansão, o GP como responsável, sem contato (o comercial completa). Se a decisão foi
-- desfeita e a renovação ainda está em andamento no Pipeline, ela é reaproveitada: não nasce outra.
CREATE OR REPLACE FUNCTION public.abrir_oportunidade_de_renovacao(p_project_id uuid, p_quem uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.projects%ROWTYPE;
  v_empresa uuid;
  v_id uuid;
  v_outra uuid;
  v_encerradas text[] := ARRAY['ganho', 'descartado', 'sem_resposta', 'convertido'];
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id;
  SELECT id INTO v_id FROM public.prospects
   WHERE renovacao_do_projeto_id = p.id AND stage <> ALL (v_encerradas)
   ORDER BY created_at DESC LIMIT 1;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  v_empresa := public.empresa_do_cliente_do_projeto(p.id);
  SELECT id INTO v_outra FROM public.prospects
   WHERE company_id = v_empresa AND stage <> ALL (v_encerradas)
   ORDER BY created_at LIMIT 1;

  INSERT INTO public.prospects (tenant_id, company_id, owner_id, lever, stage, created_by, title, notes, renovacao_do_projeto_id)
  VALUES (p.tenant_id, v_empresa, p.manager_id, 'expansao', 'qualificado', p_quem,
          left('Renovação — ' || p.name, 200), 'Renovação do projeto ' || p.name || ', aberta pelo projeto.', p.id)
  RETURNING id INTO v_id;

  PERFORM public.avisar_renovacao_aberta(v_id, v_outra, p_quem);
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.abrir_oportunidade_de_renovacao(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- A decisão do GP (ou do admin). Devolve a Oportunidade de renovação, ou NULL quando encerra.
CREATE OR REPLACE FUNCTION public.decidir_renovacao(p_project_id uuid, p_decisao text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.projects%ROWTYPE;
  v_quem uuid;
  v_prospect uuid;
BEGIN
  -- Trava o projeto: duas decisões ao mesmo tempo esperam uma pela outra (cenário 6).
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  PERFORM public.exigir_quem_gere_o_projeto(p.tenant_id, p.id);
  IF p_decisao IS NULL OR p_decisao NOT IN ('renovacao', 'encerra') THEN
    RAISE EXCEPTION 'Escolha abrir a Oportunidade de renovação ou confirmar que encerra.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT public.projeto_no_encerramento_com_renovacao(p.id) THEN
    RAISE EXCEPTION 'A renovação vale para projeto de cliente com data de fim, fora de Governo e Fomento.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage IN ('planning', 'completed') THEN
    RAISE EXCEPTION 'A renovação se decide com o projeto em andamento.' USING ERRCODE = 'PU001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.project_renovacoes WHERE project_id = p.id AND desfeita_em IS NULL) THEN
    RAISE EXCEPTION 'A renovação deste projeto já foi decidida. Recarregue a página.' USING ERRCODE = 'PU001';
  END IF;

  v_quem := public.employee_id_for(auth.uid(), p.tenant_id);
  IF p_decisao = 'renovacao' THEN
    v_prospect := public.abrir_oportunidade_de_renovacao(p.id, v_quem);
  END IF;

  INSERT INTO public.project_renovacoes (tenant_id, project_id, decisao, prospect_id, decidida_por)
  VALUES (p.tenant_id, p.id, p_decisao, v_prospect, v_quem);
  RETURN v_prospect;
END;
$$;

REVOKE ALL ON FUNCTION public.decidir_renovacao(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decidir_renovacao(uuid, text) TO authenticated;

-- O admin desfaz a decisão (cenário 6a). A Oportunidade aberta, se houver, continua no Pipeline.
CREATE OR REPLACE FUNCTION public.desfazer_decisao_de_renovacao(p_project_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.projects%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  IF p.id IS NULL THEN
    RAISE EXCEPTION 'Projeto não encontrado.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM public.assert_tenant_access(p.tenant_id);
  IF NOT public.has_capability(auth.uid(), p.tenant_id, 'projeto:reabrir') THEN
    RAISE EXCEPTION 'Só o admin desfaz a decisão de renovação.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage = 'completed' THEN
    RAISE EXCEPTION 'Projeto concluído: reabra o projeto antes de desfazer a decisão.' USING ERRCODE = 'PU001';
  END IF;

  UPDATE public.project_renovacoes
     SET desfeita_em = now(), desfeita_por = public.employee_id_for(auth.uid(), p.tenant_id)
   WHERE project_id = p.id AND desfeita_em IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este projeto não tem decisão de renovação para desfazer.' USING ERRCODE = 'PU001';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.desfazer_decisao_de_renovacao(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.desfazer_decisao_de_renovacao(uuid) TO authenticated;
