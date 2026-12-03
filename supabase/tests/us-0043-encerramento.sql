-- US-0043 — encerramento com renovação, provado contra o banco real (ensaio das três migrations).
--
-- O QUE PROVA (as tentativas rodam pelo papel `authenticated`, como pelo PostgREST; pessoas e
-- projetos escolhidos por consulta, sem id fixo):
--   r00 escolhas: GP sem prospeccao:editar (nem gerir-qualquer) de um projeto da linha Projetos em
--       andamento, um projeto alheio, um admin com projeto:reabrir e prospeccao:editar, e uma
--       Oportunidade em andamento sem BANT aceito
--   r01 GP abre a renovação do próprio projeto ................................ grava
--   r02 segunda decisão (dois cliques) ........................................ recusa (PU001)
--   r03 GP decide no projeto alheio ........................................... recusa (PU001)
--   r04 GP lê o Pipeline ...................................................... 0 Oportunidades
--   r05 GP qualifica outra Oportunidade ....................................... 0 linhas (RLS)
--   r06 GP desfaz a decisão ................................................... recusa (PU001)
--   r07 a Oportunidade: qualificada, Expansão, GP responsável, sem contato, empresa do cliente
--   r08 aviso no sino a cada pessoa com prospeccao:editar (menos quem abriu)
--   r09 uma renovação só no Pipeline
--   r10 quem edita a Prospecção qualifica outra sem BANT ...................... recusa (BANT, PU001)
--   r10b Oportunidade nova nascendo qualificada pela API ...................... recusa (BANT, PU001)
--   r11 admin desfaz a decisão ................................................ grava
--   r12 GP decide de novo: reaproveita a mesma Oportunidade (não abre outra)
--   r12b com a ligada em Perda, decidir de novo cria uma nova
--   r13 concluir sem os três entregáveis (pela função) ........................ recusa (PU001)
--   r14 concluir sem os três pelo UPDATE direto (arrasto do front antigo) ..... recusa (PU001)
--   r15 GP confirma os resultados; r16 registra value book e case ............. grava
--   r17 GP registra entregável no projeto alheio .............................. recusa (PU001)
--   r18 data futura; r19 data antes do início ................................. recusa (PU001)
--   r20 GP conclui com os três ................................................ grava
--   r21 GP reabre ............................................................. recusa (PU001)
--   r22 admin reabre; r23 volta ao Encerramento sem data, com entregáveis e decisão
--   r24 linha antiga ou sem linha segue a linha Projetos; r25 Governo e Fomento ficam fora
--   r26 admin conclui projeto de Governo/Fomento sem entregáveis .............. grava
--   r27 renomear a linha de Fomento não muda a regra; r28 marcas gravadas nas linhas
--
-- COMO RODAR (produção, nada fica gravado): o arquivo abre a transação (BEGIN), aplica as três
-- migrations dentro dela, faz as provas e termina num único SELECT com o resultado. NÃO há COMMIT:
-- encerre com ROLLBACK (ou feche a sessão). Ferramenta que faz autocommit por instrução não serve.
--   npx supabase db query --linked -f supabase/tests/us-0043-encerramento.sql
-- O preparo de r13 (cronograma do projeto marcado como concluído) também é desfeito no ROLLBACK.
-- Depois de aplicadas as migrations, rode só a partir de "PROVAS" (com o BEGIN do topo).

BEGIN;

-- ════════════ migration: 20261203110000_renovacao_do_projeto.sql ════════════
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

-- ════════════ migration: 20261203111000_entregaveis_de_encerramento.sql ════════════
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

-- ════════════ migration: 20261203112000_concluir_e_reabrir_projeto.sql ════════════
-- US-0043 (02/12/2026) — parte 3: concluir no projeto, com os entregáveis, e reabrir.
--
-- 1. `validate_project_completion` (gatilho de `projects`, última versão em 20260922120000) ganha
--    duas regras e passa a falar com a tela (PU001, mensagemParaUsuario):
--    - a data de conclusão fica entre o início do projeto e hoje (a futura já era recusada);
--    - projeto da linha Projetos (`projeto_no_encerramento_com_renovacao`) só entra em Concluído com
--      os três entregáveis de encerramento. Arquivar (status `cancelled`) não é concluir e não pede.
--    O resto continua igual: data obrigatória, cronograma cadastrado e todo concluído, status
--    `completed` e a data apagada ao sair de Concluído.
-- 2. `concluir_projeto(projeto, data)`: o "Concluir projeto" da página do projeto, para o GP do
--    projeto ou o admin. A data de conclusão é outra coisa que a data de fim, que não muda.
-- 3. `reabrir_projeto(projeto)`: só com `projeto:reabrir`. O projeto volta ao Encerramento — grava a
--    fase antiga `results_presentation`, que o quadro e o cabeçalho já mostram como Encerramento,
--    qualquer que seja a data de fim —, sem data de conclusão. Entregáveis e decisão de renovação
--    ficam como estavam.
--
-- Compatibilidade: o front em produção conclui pelo arrasto (UPDATE direto). Com esta migration
-- aplicada antes do merge, o arrasto continua valendo para projeto fora da linha Projetos e é recusado,
-- com a frase do PU001, para o da linha Projetos sem os entregáveis.
--
-- Rollback: supabase/rollback/20261203112000_concluir_e_reabrir_projeto_rollback.sql

-- Os entregáveis que faltam, por extenso, na ordem da tela. Vazio = nada falta.
CREATE OR REPLACE FUNCTION public.entregaveis_que_faltam(p_project_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(string_agg(t.nome, ', ' ORDER BY t.ordem), '')
    FROM (VALUES (1, 'resultados', 'apresentação dos resultados'), (2, 'value_book', 'value book'), (3, 'case', 'case interno'))
         AS t(ordem, tipo, nome)
   WHERE NOT EXISTS (
     SELECT 1 FROM public.project_entregaveis_encerramento e
      WHERE e.project_id = p_project_id AND e.tipo = t.tipo);
$$;

REVOKE ALL ON FUNCTION public.entregaveis_que_faltam(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.entregaveis_que_faltam(uuid) TO authenticated;

-- Cronograma: cadastrado e todo concluído (regra de 20260518000000, mantida).
CREATE OR REPLACE FUNCTION public.exigir_cronograma_concluido(p_project_id uuid)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  total_milestones integer;
  pending_milestones integer;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE status IS DISTINCT FROM 'completed')
    INTO total_milestones, pending_milestones
    FROM public.project_milestones
   WHERE project_id = p_project_id;

  IF total_milestones = 0 THEN
    RAISE EXCEPTION 'Projeto não pode ser concluído: cronograma não cadastrado.' USING ERRCODE = 'PU001';
  END IF;
  IF pending_milestones > 0 THEN
    RAISE EXCEPTION 'Projeto não pode ser concluído: existem etapas do cronograma pendentes.' USING ERRCODE = 'PU001';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.exigir_cronograma_concluido(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.validate_project_completion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- Entrando em Concluído, ou trocando a data de conclusão. IF, e não expressão: em INSERT não há OLD.
  v_entrando boolean := true;
  v_data_nova boolean := true;
  v_faltam text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_entrando := OLD.portfolio_stage IS DISTINCT FROM 'completed';
    v_data_nova := v_entrando OR NEW.completed_date IS DISTINCT FROM OLD.completed_date;
  END IF;

  IF NEW.portfolio_stage = 'completed' THEN
    IF NEW.completed_date IS NULL THEN
      RAISE EXCEPTION 'Informe a data real de conclusão para concluir o projeto.' USING ERRCODE = 'PU001';
    END IF;
    IF NEW.completed_date > CURRENT_DATE THEN
      RAISE EXCEPTION 'A data real de conclusão não pode ser futura.' USING ERRCODE = 'PU001';
    END IF;
    -- Só para a data nova: projeto concluído antes desta regra não trava ao ser editado.
    IF v_data_nova AND NEW.completed_date < NEW.start_date THEN
      RAISE EXCEPTION 'A data de conclusão não pode ser anterior ao início do projeto.' USING ERRCODE = 'PU001';
    END IF;

    PERFORM public.exigir_cronograma_concluido(NEW.id);

    IF v_entrando AND NEW.status IS DISTINCT FROM 'cancelled' AND public.projeto_no_encerramento_com_renovacao(NEW.id) THEN
      v_faltam := public.entregaveis_que_faltam(NEW.id);
      IF v_faltam <> '' THEN
        RAISE EXCEPTION 'Para concluir, faltam os entregáveis de encerramento: %. Conclua pelo projeto.', v_faltam
          USING ERRCODE = 'PU001';
      END IF;
    END IF;

    NEW.status = 'completed';
  ELSIF TG_OP = 'UPDATE'
    AND OLD.portfolio_stage = 'completed'
    AND NEW.portfolio_stage IS DISTINCT FROM 'completed' THEN
    NEW.completed_date = NULL;
  END IF;

  RETURN NEW;
END;
$$;

-- O gatilho continua o mesmo (BEFORE INSERT OR UPDATE OF portfolio_stage, completed_date).

CREATE OR REPLACE FUNCTION public.concluir_projeto(p_project_id uuid, p_data date)
RETURNS void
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
    RAISE EXCEPTION 'Este projeto já está concluído.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage = 'planning' THEN
    RAISE EXCEPTION 'Conclua o planejamento antes de concluir o projeto.' USING ERRCODE = 'PU001';
  END IF;
  IF p_data IS NULL OR p_data > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'A data de conclusão não pode ser futura.' USING ERRCODE = 'PU001';
  END IF;

  -- O gatilho confere a data, o cronograma e os entregáveis.
  UPDATE public.projects
     SET portfolio_stage = 'completed', status = 'completed', completed_date = p_data
   WHERE id = p.id;
END;
$$;

REVOKE ALL ON FUNCTION public.concluir_projeto(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.concluir_projeto(uuid, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.reabrir_projeto(p_project_id uuid)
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
    RAISE EXCEPTION 'Só o admin reabre o projeto.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage IS DISTINCT FROM 'completed' OR p.status = 'cancelled' THEN
    RAISE EXCEPTION 'Só projeto concluído pode ser reaberto.' USING ERRCODE = 'PU001';
  END IF;

  -- `results_presentation` é mostrada como Encerramento; o gatilho apaga a data de conclusão.
  UPDATE public.projects
     SET portfolio_stage = 'results_presentation', status = 'active'
   WHERE id = p.id;
END;
$$;

REVOKE ALL ON FUNCTION public.reabrir_projeto(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reabrir_projeto(uuid) TO authenticated;

-- ════════════════════════════════════════════════════════════════════════════════════════════
-- PROVAS (depois das três migrations)
-- ════════════════════════════════════════════════════════════════════════════════════════════

CREATE TEMP TABLE us0043_ensaio (ordem serial, prova text, resultado text, detalhe text) ON COMMIT DROP;
GRANT ALL ON us0043_ensaio TO authenticated;
GRANT USAGE ON SEQUENCE us0043_ensaio_ordem_seq TO authenticated;

-- Hoje no fuso da empresa: a data de conclusão é conferida nele (perto da meia-noite, o UTC já virou).
SELECT set_config('us0043.hoje', ((now() AT TIME ZONE 'America/Sao_Paulo')::date)::text, true);

-- ---------- preparo: um GP sem a Prospecção (como postgres, desfeito no ROLLBACK) ----------
-- O perfil Gerente nasce com a Prospecção; o GP sem ela vem de exceção individual (o caso que a
-- história protege). Se nenhum projeto da linha Projetos em andamento tem GP assim (em produção, em
-- 02/12/2026, nenhum tem), um Gerente que edita projeto sem gerir qualquer um ganha a exceção que
-- nega prospeccao:ler e prospeccao:editar e passa a gerir um desses projetos, só nesta transação.
DO $prep$
DECLARE
  v_projeto uuid; v_tenant uuid; v_gerente uuid; v_auth uuid;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.projects p JOIN public.employees e ON e.id = p.manager_id
     WHERE public.projeto_no_encerramento_com_renovacao(p.id)
       AND p.portfolio_stage NOT IN ('planning', 'completed')
       AND e.auth_id IS NOT NULL
       AND public.has_capability(e.auth_id, p.tenant_id, 'projeto:editar')
       AND NOT public.has_capability(e.auth_id, p.tenant_id, 'prospeccao:editar')
       AND NOT public.has_capability(e.auth_id, p.tenant_id, 'projeto:gerir-qualquer')) THEN
    RETURN;
  END IF;

  SELECT p.id, p.tenant_id INTO v_projeto, v_tenant
    FROM public.projects p
   WHERE public.projeto_no_encerramento_com_renovacao(p.id)
     AND p.portfolio_stage NOT IN ('planning', 'completed')
   ORDER BY ((p.created_at AT TIME ZONE 'America/Sao_Paulo')::date < DATE '2026-11-24'
             OR EXISTS (SELECT 1 FROM public.project_key_results kr JOIN public.project_okrs o ON o.id = kr.okr_id
                         WHERE o.project_id = p.id)) DESC,
            p.end_date, p.id
   LIMIT 1;

  SELECT e.id, e.auth_id INTO v_gerente, v_auth
    FROM public.employees e
   WHERE e.tenant_id = v_tenant AND e.auth_id IS NOT NULL
     AND e.status IS DISTINCT FROM 'desligado'
     AND public.has_capability(e.auth_id, v_tenant, 'projeto:editar')
     AND NOT public.has_capability(e.auth_id, v_tenant, 'projeto:gerir-qualquer')
   ORDER BY e.id LIMIT 1;

  IF v_projeto IS NULL OR v_gerente IS NULL THEN
    RETURN; -- r00 acusa FALTA DADO
  END IF;

  INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
  SELECT v_auth, v_tenant, c, false, 'ensaio US-0043 (desfeito no ROLLBACK)'
    FROM unnest(ARRAY['prospeccao:ler', 'prospeccao:editar']) AS c
  ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = false, reason = EXCLUDED.reason;

  UPDATE public.projects SET manager_id = v_gerente WHERE id = v_projeto;
END
$prep$;

-- ---------- escolhas por consulta (como postgres) ----------
-- GP: gere um projeto da linha Projetos em andamento, tem projeto:editar e NÃO tem
-- prospeccao:editar nem projeto:gerir-qualquer (só alcança o próprio projeto).
SELECT set_config('us0043.projeto', x.id::text, true),
       set_config('us0043.tenant', x.tenant_id::text, true),
       set_config('us0043.gp', x.auth_id::text, true),
       set_config('us0043.gp_emp', x.manager_id::text, true)
  FROM (
    SELECT p.id, p.tenant_id, p.manager_id, e.auth_id
      FROM public.projects p
      JOIN public.employees e ON e.id = p.manager_id
     WHERE public.projeto_no_encerramento_com_renovacao(p.id)
       AND p.portfolio_stage NOT IN ('planning', 'completed')
       AND e.auth_id IS NOT NULL
       AND public.has_capability(e.auth_id, p.tenant_id, 'projeto:editar')
       AND NOT public.has_capability(e.auth_id, p.tenant_id, 'prospeccao:editar')
       AND NOT public.has_capability(e.auth_id, p.tenant_id, 'projeto:gerir-qualquer')
     -- De preferência um que confirme os resultados (anterior a 24/11/2026 ou com resultado-chave).
     ORDER BY ((p.created_at AT TIME ZONE 'America/Sao_Paulo')::date < DATE '2026-11-24'
               OR EXISTS (SELECT 1 FROM public.project_key_results kr JOIN public.project_okrs o ON o.id = kr.okr_id
                           WHERE o.project_id = p.id)) DESC,
              p.end_date, p.id
     LIMIT 1
  ) x;

-- Projeto alheio: outro projeto da mesma conta, de outro GP (da linha Projetos, se houver).
SELECT set_config('us0043.alheio', (
  SELECT p.id::text FROM public.projects p
   WHERE p.tenant_id::text = current_setting('us0043.tenant', true)
     AND p.manager_id::text IS DISTINCT FROM current_setting('us0043.gp_emp', true)
     AND p.portfolio_stage NOT IN ('planning', 'completed')
   ORDER BY public.projeto_no_encerramento_com_renovacao(p.id) DESC, p.id
   LIMIT 1), true);

-- Admin: tem projeto:reabrir e prospeccao:editar (para provar o BANT intacto).
SELECT set_config('us0043.admin', (
  SELECT u.user_id::text FROM public.user_tenant_roles u
   WHERE u.tenant_id::text = current_setting('us0043.tenant', true)
     AND public.has_capability(u.user_id, u.tenant_id, 'projeto:reabrir')
     AND public.has_capability(u.user_id, u.tenant_id, 'prospeccao:editar')
   ORDER BY u.user_id LIMIT 1), true);

-- Outra Oportunidade em andamento, antes da qualificada e sem nenhuma evidência de BANT aceita.
SELECT set_config('us0043.outra', (
  SELECT pr.id::text FROM public.prospects pr
   WHERE pr.tenant_id::text = current_setting('us0043.tenant', true)
     AND pr.stage IN ('a_abordar', 'em_cadencia', 'respondeu', 'reuniao_agendada', 'reuniao_feita')
     AND NOT EXISTS (SELECT 1 FROM public.prospect_bant_evidencias b WHERE b.prospect_id = pr.id AND b.situacao = 'aceita')
   ORDER BY pr.created_at LIMIT 1), true);

INSERT INTO us0043_ensaio (prova, resultado, detalhe)
SELECT 'r00 escolhas',
       CASE WHEN current_setting('us0043.projeto', true) > '' AND current_setting('us0043.admin', true) > '' THEN 'ok' ELSE 'FALTA DADO' END,
       json_build_object(
         'projeto', (SELECT name FROM public.projects WHERE id::text = current_setting('us0043.projeto', true)),
         'gp', (SELECT nome FROM public.employees WHERE id::text = current_setting('us0043.gp_emp', true)),
         'alheio', (SELECT name FROM public.projects WHERE id::text = current_setting('us0043.alheio', true)),
         'admin', (SELECT nome FROM public.employees WHERE auth_id::text = current_setting('us0043.admin', true)
                     AND tenant_id::text = current_setting('us0043.tenant', true)),
         'outra_oportunidade', current_setting('us0043.outra', true))::text;

-- Pessoa da vez: as tentativas rodam pelo papel `authenticated`, como pelo PostgREST.
CREATE OR REPLACE FUNCTION pg_temp.us0043_como(p_uid text) RETURNS void LANGUAGE sql AS $f$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$f$;

-- ---------- renovação (20261203110000) ----------
SELECT pg_temp.us0043_como(current_setting('us0043.gp', true));
SET LOCAL ROLE authenticated;

DO $$ DECLARE v uuid; BEGIN
  v := public.decidir_renovacao(current_setting('us0043.projeto')::uuid, 'renovacao');
  PERFORM set_config('us0043.renovacao', v::text, true);
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r01 GP sem prospeccao:editar abre a renovação do próprio projeto', 'ok', v::text);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r01 GP sem prospeccao:editar abre a renovação do próprio projeto', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.decidir_renovacao(current_setting('us0043.projeto')::uuid, 'renovacao');
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r02 segunda decisão (dois cliques) — esperado recusar', 'GRAVOU (erro)');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r02 segunda decisão (dois cliques) — esperado recusar', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.decidir_renovacao(current_setting('us0043.alheio')::uuid, 'encerra');
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r03 GP decide no projeto alheio — esperado recusar', 'GRAVOU (erro)');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r03 GP decide no projeto alheio — esperado recusar', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ DECLARE n bigint; BEGIN
  SELECT count(*) INTO n FROM public.prospects;
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r04 GP lê o Pipeline — esperado 0', n::text, 'Oportunidades visíveis ao GP');
END $$;

DO $$ DECLARE n bigint; BEGIN
  UPDATE public.prospects SET stage = 'qualificado' WHERE id::text = current_setting('us0043.outra', true);
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r05 GP qualifica outra Oportunidade — esperado 0 linhas', n::text, 'linhas alteradas');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r05 GP qualifica outra Oportunidade — esperado 0 linhas', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.desfazer_decisao_de_renovacao(current_setting('us0043.projeto')::uuid);
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r06 GP desfaz a decisão — esperado recusar', 'GRAVOU (erro)');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r06 GP desfaz a decisão — esperado recusar', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

RESET ROLE;

-- A Oportunidade criada, o aviso e o atalho (como postgres).
INSERT INTO us0043_ensaio (prova, resultado, detalhe)
SELECT 'r07 a Oportunidade de renovação',
       CASE WHEN pr.stage = 'qualificado' AND pr.lever = 'expansao' AND pr.owner_id::text = current_setting('us0043.gp_emp')
                 AND pr.contact_id IS NULL AND pr.renovacao_do_projeto_id::text = current_setting('us0043.projeto')
                 AND co.client_id = p.client_id THEN 'ok' ELSE 'DIVERGE' END,
       json_build_object('etapa', pr.stage, 'alavanca', pr.lever, 'responsavel_e_o_gp', pr.owner_id::text = current_setting('us0043.gp_emp'),
                         'contato', pr.contact_id, 'empresa', co.name, 'empresa_do_cliente', co.client_id = p.client_id, 'titulo', pr.title)::text
  FROM public.prospects pr
  JOIN public.prospect_companies co ON co.id = pr.company_id
  JOIN public.projects p ON p.id = pr.renovacao_do_projeto_id
 WHERE pr.id::text = current_setting('us0043.renovacao', true);

INSERT INTO us0043_ensaio (prova, resultado, detalhe)
SELECT 'r08 aviso no sino a quem edita a Prospecção',
       CASE WHEN count(*) FILTER (WHERE n.type = 'renovacao_aberta') = (
              SELECT count(*) FROM public.users_with_capability(current_setting('us0043.tenant')::uuid, 'prospeccao:editar') u
                JOIN public.employees e ON e.auth_id = u.user_id AND e.tenant_id::text = current_setting('us0043.tenant')
               WHERE e.id::text <> current_setting('us0043.gp_emp')) THEN 'ok' ELSE 'DIVERGE' END,
       json_build_object('avisos', count(*) FILTER (WHERE n.type = 'renovacao_aberta'),
                         'avisos_de_outra_em_andamento', count(*) FILTER (WHERE n.type = 'renovacao_com_outra_em_andamento'),
                         'exemplo', min(n.title || ' | ' || n.message || ' | ' || n.action_url))::text
  FROM public.notifications n
 WHERE n.type IN ('renovacao_aberta', 'renovacao_com_outra_em_andamento')
   AND n.tenant_id::text = current_setting('us0043.tenant')
   AND n.created_at >= now() - interval '1 minute';

INSERT INTO us0043_ensaio (prova, resultado, detalhe)
SELECT 'r09 uma renovação só no Pipeline', count(*)::text, 'Oportunidades ligadas ao projeto'
  FROM public.prospects WHERE renovacao_do_projeto_id::text = current_setting('us0043.projeto');

-- BANT intacto: quem edita a Prospecção não qualifica a outra Oportunidade sem BANT.
SELECT pg_temp.us0043_como(current_setting('us0043.admin', true));
SET LOCAL ROLE authenticated;

DO $$ DECLARE n bigint; BEGIN
  UPDATE public.prospects SET stage = 'qualificado' WHERE id::text = current_setting('us0043.outra', true);
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r10 BANT continua exigido para qualificar outra — esperado recusar', 'GRAVOU ' || n || ' (erro se > 0)', NULL);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r10 BANT continua exigido para qualificar outra — esperado recusar', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

-- r10b: nem nascer qualificada pela API (INSERT direto em "Oportunidade qualificada").
DO $$ BEGIN
  INSERT INTO public.prospects (tenant_id, company_id, stage, title)
  SELECT pr.tenant_id, pr.company_id, 'qualificado', 'Ensaio US-0043'
    FROM public.prospects pr WHERE pr.id::text = current_setting('us0043.outra', true);
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r10b nascer qualificada pela API sem BANT — esperado recusar', 'GRAVOU (erro)');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r10b nascer qualificada pela API sem BANT — esperado recusar', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.desfazer_decisao_de_renovacao(current_setting('us0043.projeto')::uuid);
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r11 admin desfaz a decisão', 'ok');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r11 admin desfaz a decisão', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

RESET ROLE;

-- Depois de desfazer, a renovação continua no Pipeline; decidir de novo reaproveita a mesma.
SELECT pg_temp.us0043_como(current_setting('us0043.gp', true));
SET LOCAL ROLE authenticated;

DO $$ DECLARE v uuid; BEGIN
  v := public.decidir_renovacao(current_setting('us0043.projeto')::uuid, 'renovacao');
  INSERT INTO us0043_ensaio (prova, resultado, detalhe)
  VALUES ('r12 GP decide de novo depois de desfeita: reaproveita a mesma Oportunidade',
          CASE WHEN v::text = current_setting('us0043.renovacao', true) THEN 'ok' ELSE 'OUTRA (erro)' END, v::text);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r12 GP decide de novo depois de desfeita', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

-- r12b: com a renovação ligada já encerrada (Perda), decidir de novo cria uma nova.
RESET ROLE;
UPDATE public.prospects
   SET stage = 'descartado', discard_reason = 'momento_errado', discarded_at = now(), closed_at = now(), next_activity_on = NULL
 WHERE id::text = current_setting('us0043.renovacao', true);

SELECT pg_temp.us0043_como(current_setting('us0043.admin', true));
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  PERFORM public.desfazer_decisao_de_renovacao(current_setting('us0043.projeto')::uuid);
END $$;
RESET ROLE;

SELECT pg_temp.us0043_como(current_setting('us0043.gp', true));
SET LOCAL ROLE authenticated;
DO $$ DECLARE v uuid; BEGIN
  v := public.decidir_renovacao(current_setting('us0043.projeto')::uuid, 'renovacao');
  INSERT INTO us0043_ensaio (prova, resultado, detalhe)
  VALUES ('r12b com a renovação ligada em Perda, decidir de novo cria uma nova',
          CASE WHEN v IS NOT NULL AND v::text <> current_setting('us0043.renovacao', true) THEN 'ok' ELSE 'MESMA (erro)' END, v::text);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r12b com a renovação ligada em Perda, decidir de novo cria uma nova', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

-- ---------- concluir sem os três (20261203112000) ----------
RESET ROLE;
-- Preparo (como postgres, desfeito no fim): cronograma concluído, para a recusa ser a dos entregáveis.
UPDATE public.project_milestones SET status = 'completed', completed_date = coalesce(completed_date, current_setting('us0043.hoje')::date)
 WHERE project_id::text = current_setting('us0043.projeto') AND status IS DISTINCT FROM 'completed';
INSERT INTO public.project_milestones (project_id, title, start_date, end_date, status, completed_date)
SELECT p.id, 'Ensaio US-0043', p.start_date, greatest(p.start_date, current_setting('us0043.hoje')::date), 'completed', current_setting('us0043.hoje')::date
  FROM public.projects p
 WHERE p.id::text = current_setting('us0043.projeto')
   AND NOT EXISTS (SELECT 1 FROM public.project_milestones m WHERE m.project_id = p.id);

SELECT pg_temp.us0043_como(current_setting('us0043.gp', true));
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  PERFORM public.concluir_projeto(current_setting('us0043.projeto')::uuid, current_setting('us0043.hoje')::date);
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r13 concluir sem os três entregáveis — esperado recusar', 'GRAVOU (erro)');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r13 concluir sem os três entregáveis — esperado recusar', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ DECLARE n bigint; BEGIN
  UPDATE public.projects SET portfolio_stage = 'completed', completed_date = current_setting('us0043.hoje')::date WHERE id::text = current_setting('us0043.projeto');
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r14 arrasto do front antigo (UPDATE direto) sem os três — esperado recusar', 'GRAVOU ' || n || ' (erro)', NULL);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r14 arrasto do front antigo (UPDATE direto) sem os três — esperado recusar', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

-- ---------- entregáveis (20261203111000) ----------
DO $$ BEGIN
  PERFORM public.confirmar_resultados_do_projeto(current_setting('us0043.projeto')::uuid);
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r15 GP confirma os resultados', 'ok');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r15 GP confirma os resultados (recusa só se criado desde 24/11 sem resultado-chave)', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.registrar_entregavel_de_arquivo(current_setting('us0043.projeto')::uuid, 'value_book', 'Value book (ensaio).pdf', 'onedrive', NULL, 'drive-ensaio', 'item-ensaio-vb', NULL);
  PERFORM public.registrar_entregavel_de_arquivo(current_setting('us0043.projeto')::uuid, 'case', 'Case (ensaio).docx', 'onedrive', NULL, 'drive-ensaio', 'item-ensaio-case', NULL);
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r16 GP registra value book e case', 'ok');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r16 GP registra value book e case', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.registrar_entregavel_de_arquivo(current_setting('us0043.alheio')::uuid, 'case', 'x.pdf', 'onedrive', NULL, 'd', 'i', NULL);
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r17 GP registra entregável no projeto alheio — esperado recusar', 'GRAVOU (erro)');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r17 GP registra entregável no projeto alheio — esperado recusar', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

-- ---------- concluir e reabrir (20261203112000) ----------
DO $$ BEGIN
  PERFORM public.concluir_projeto(current_setting('us0043.projeto')::uuid, current_setting('us0043.hoje')::date + 1);
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r18 concluir com data futura — esperado recusar', 'GRAVOU (erro)');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r18 concluir com data futura — esperado recusar', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.concluir_projeto(current_setting('us0043.projeto')::uuid,
    (SELECT start_date - 1 FROM public.projects WHERE id::text = current_setting('us0043.projeto')));
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r19 concluir antes do início — esperado recusar', 'GRAVOU (erro)');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r19 concluir antes do início — esperado recusar', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.concluir_projeto(current_setting('us0043.projeto')::uuid, current_setting('us0043.hoje')::date);
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r20 GP conclui com os três', 'ok');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r20 GP conclui com os três', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.reabrir_projeto(current_setting('us0043.projeto')::uuid);
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r21 GP reabre — esperado recusar', 'GRAVOU (erro)');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r21 GP reabre — esperado recusar', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

RESET ROLE;
SELECT pg_temp.us0043_como(current_setting('us0043.admin', true));
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  PERFORM public.reabrir_projeto(current_setting('us0043.projeto')::uuid);
  INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r22 admin reabre', 'ok');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r22 admin reabre', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

RESET ROLE;

INSERT INTO us0043_ensaio (prova, resultado, detalhe)
SELECT 'r23 reaberto: Encerramento, sem data de conclusão, entregáveis e decisão mantidos',
       CASE WHEN p.portfolio_stage = 'results_presentation' AND p.completed_date IS NULL AND p.status::text = 'active'
                 AND (SELECT count(*) FROM public.project_entregaveis_encerramento e WHERE e.project_id = p.id) = 3
                 AND (SELECT count(*) FROM public.project_renovacoes r WHERE r.project_id = p.id AND r.desfeita_em IS NULL) = 1
            THEN 'ok' ELSE 'DIVERGE' END,
       json_build_object('fase', p.portfolio_stage, 'status', p.status, 'conclusao', p.completed_date,
                         'entregaveis', (SELECT count(*) FROM public.project_entregaveis_encerramento e WHERE e.project_id = p.id))::text
  FROM public.projects p WHERE p.id::text = current_setting('us0043.projeto');

-- ---------- linha do projeto (decisão de 02/12/2026): só Governo e Fomento ficam fora ----------
-- Projetos de cliente faturáveis, não contínuos e com data de fim, de cada grupo de linha.
INSERT INTO us0043_ensaio (prova, resultado, detalhe)
SELECT 'r24 linha antiga ou sem linha segue a linha Projetos (função = true)',
       CASE WHEN count(*) = 0 THEN 'sem caso' WHEN bool_and(public.projeto_no_encerramento_com_renovacao(p.id)) THEN 'ok' ELSE 'DIVERGE' END,
       json_build_object('projetos', count(*), 'linhas', array_agg(DISTINCT coalesce(l.name, '(sem linha)')))::text
  FROM public.projects p
  LEFT JOIN public.services s ON s.id::text = p.service_line AND s.tenant_id = p.tenant_id
  LEFT JOIN public.service_lines l ON l.id = s.service_line_id
 WHERE p.is_billable AND NOT p.is_internal_product AND p.client_id IS NOT NULL AND NOT p.is_continuous
   AND p.end_date IS NOT NULL AND coalesce(lower(btrim(l.name)), '') NOT IN ('projetos', 'governo', 'fomento')
   AND coalesce(l.portfolio, 'projetos') = 'projetos';

INSERT INTO us0043_ensaio (prova, resultado, detalhe)
SELECT 'r25 Governo e Fomento ficam fora (função = false)',
       CASE WHEN count(*) = 0 THEN 'sem caso' WHEN NOT bool_or(public.projeto_no_encerramento_com_renovacao(p.id)) THEN 'ok' ELSE 'DIVERGE' END,
       json_build_object('projetos', count(*), 'linhas', array_agg(DISTINCT l.name))::text
  FROM public.projects p
  JOIN public.services s ON s.id::text = p.service_line AND s.tenant_id = p.tenant_id
  JOIN public.service_lines l ON l.id = s.service_line_id
 WHERE p.is_billable AND NOT p.is_internal_product AND p.client_id IS NOT NULL AND NOT p.is_continuous
   AND p.end_date IS NOT NULL AND l.portfolio IN ('governo', 'fomento');

-- r26: o admin conclui um projeto de Governo ou Fomento em andamento sem nenhum entregável (cenário 12a).
-- Projeto e admin do mesmo tenant (o tenant das provas acima pode não ter Governo nem Fomento).
DO $$
DECLARE v_id uuid; v_admin uuid;
BEGIN
  SELECT p.id, u.user_id INTO v_id, v_admin
    FROM public.projects p
    JOIN public.services s ON s.id::text = p.service_line AND s.tenant_id = p.tenant_id
    JOIN public.service_lines l ON l.id = s.service_line_id
    JOIN LATERAL (SELECT r.user_id FROM public.user_tenant_roles r
                   WHERE r.tenant_id = p.tenant_id
                     AND public.has_capability(r.user_id, r.tenant_id, 'projeto:reabrir')
                   ORDER BY r.user_id LIMIT 1) u ON true
   WHERE l.portfolio IN ('governo', 'fomento') AND p.status::text NOT IN ('completed', 'cancelled')
     AND coalesce(p.start_date, current_date) <= current_setting('us0043.hoje')::date
     AND NOT EXISTS (SELECT 1 FROM public.project_entregaveis_encerramento e WHERE e.project_id = p.id)
   ORDER BY p.name LIMIT 1;
  PERFORM set_config('us0043.projeto_fomento', coalesce(v_id::text, ''), true);
  PERFORM set_config('us0043.admin_fomento', coalesce(v_admin::text, ''), true);
END $$;

-- Preparo (como postgres, desfeito no fim): cronograma concluído, para a prova ser a dos entregáveis.
UPDATE public.project_milestones SET status = 'completed', completed_date = coalesce(completed_date, current_setting('us0043.hoje')::date)
 WHERE project_id::text = current_setting('us0043.projeto_fomento') AND status IS DISTINCT FROM 'completed';
INSERT INTO public.project_milestones (project_id, title, start_date, end_date, status, completed_date)
SELECT p.id, 'Ensaio US-0043', p.start_date, greatest(p.start_date, current_setting('us0043.hoje')::date), 'completed', current_setting('us0043.hoje')::date
  FROM public.projects p
 WHERE p.id::text = current_setting('us0043.projeto_fomento')
   AND NOT EXISTS (SELECT 1 FROM public.project_milestones m WHERE m.project_id = p.id);

SELECT pg_temp.us0043_como(current_setting('us0043.admin_fomento', true));
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  IF current_setting('us0043.projeto_fomento') = '' THEN
    INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r26 admin conclui projeto de Governo/Fomento sem entregáveis', 'sem caso');
  ELSE
    PERFORM public.concluir_projeto(current_setting('us0043.projeto_fomento')::uuid, current_setting('us0043.hoje')::date);
    INSERT INTO us0043_ensaio (prova, resultado, detalhe)
    SELECT 'r26 admin conclui projeto de Governo/Fomento sem entregáveis',
           CASE WHEN p.portfolio_stage = 'completed' AND p.completed_date IS NOT NULL THEN 'ok' ELSE 'DIVERGE' END,
           json_build_object('fase', p.portfolio_stage, 'conclusao', p.completed_date)::text
      FROM public.projects p WHERE p.id::text = current_setting('us0043.projeto_fomento');
  END IF;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0043_ensaio (prova, resultado, detalhe) VALUES ('r26 admin conclui projeto de Governo/Fomento sem entregáveis', 'recusou', SQLSTATE || ' ' || SQLERRM);
END $$;

RESET ROLE;

-- r27: a marca não depende do nome. Renomear a linha de Fomento não a põe na renovação.
DO $$
DECLARE v_linha uuid; v_proj uuid; v_antes boolean; v_depois boolean;
BEGIN
  SELECT l.id, p.id INTO v_linha, v_proj
    FROM public.projects p
    JOIN public.services s ON s.id::text = p.service_line AND s.tenant_id = p.tenant_id
    JOIN public.service_lines l ON l.id = s.service_line_id
   WHERE l.portfolio = 'fomento' AND p.is_billable AND NOT p.is_internal_product AND p.client_id IS NOT NULL
     AND NOT p.is_continuous AND p.end_date IS NOT NULL
   LIMIT 1;
  IF v_linha IS NULL THEN
    INSERT INTO us0043_ensaio (prova, resultado) VALUES ('r27 renomear a linha de Fomento não muda a regra', 'sem caso');
    RETURN;
  END IF;
  v_antes := public.projeto_no_encerramento_com_renovacao(v_proj);
  UPDATE public.service_lines SET name = 'Fomento e Inovação (ensaio)' WHERE id = v_linha;
  v_depois := public.projeto_no_encerramento_com_renovacao(v_proj);
  INSERT INTO us0043_ensaio (prova, resultado, detalhe)
  VALUES ('r27 renomear a linha de Fomento não muda a regra',
          CASE WHEN NOT v_antes AND NOT v_depois THEN 'ok' ELSE 'DIVERGE' END,
          json_build_object('antes', v_antes, 'depois', v_depois)::text);
END $$;

-- r28: as marcas gravadas pela migration (por linha de cada conta).
INSERT INTO us0043_ensaio (prova, resultado, detalhe)
SELECT 'r28 marcas de portfólio nas linhas',
       CASE WHEN count(*) FILTER (WHERE lower(btrim(name)) IN ('governo', 'fomento') AND portfolio = 'projetos') = 0 THEN 'ok' ELSE 'DIVERGE' END,
       json_build_object('projetos', count(*) FILTER (WHERE portfolio = 'projetos'),
                         'governo', count(*) FILTER (WHERE portfolio = 'governo'),
                         'fomento', count(*) FILTER (WHERE portfolio = 'fomento'))::text
  FROM public.service_lines;

-- ---------- resultado (único SELECT final) ----------
SELECT ordem, prova, resultado, detalhe FROM us0043_ensaio ORDER BY ordem;
