-- US-0094 — ativos do Portfólio de Projetos e a linha de base, provados contra o banco real (ensaio da
-- migration 20261203200000, colada abaixo entre os marcadores "migration: início" e "migration: fim").
--
-- O QUE PROVA (as tentativas rodam pelo papel `authenticated`, como pelo PostgREST, com a pessoa em
-- `request.jwt.claims`; as pessoas são escolhidas por consulta; os projetos P1…P6 são criados aqui e
-- somem no ROLLBACK):
--   t00 escolhas (GP sem gerir qualquer projeto, pessoa sem financeiro:ler, pessoa de outro tenant)
--   Cenário 1 — o Clube de Benefícios
--     t01 Projetos › Dev. de Software, mesmo orçamento (linha do orçamento idêntica), registro no log
--   Cenário 6 — com orçamento não muda
--     t02 nenhum projeto com orçamento ganha linha de base
--     t03 a margem da aba Equipe do projeto com orçamento dá o mesmo resultado de antes
--   Cenário 4 — entrada no ar
--     t04 P2 (sem orçamento, em Entrega de Valor, planejamento completo) ganha a linha de base do dia
--     t05 horas por papel e mês de P2
--     t06 P3 (sem planejamento, como a Injepol), P5 (Fomento) e a Injepol real: sem linha de base
--   Cenário 3 e 7 — concluir o planejamento fixa; depois não muda
--     t07 o GP conclui o planejamento de P1 ......................... linha de base, com quem fixou
--     t08 o GP muda o planejado de P1 (horas e custo novo) ........... linha de base igual
--     t09 o GP muda a linha de base pela API ......................... recusa 42501
--     t10 o GP apaga a linha de base pela API ........................ recusa 42501
--     t11 o GP grava linha de base pela API .......................... recusa 42501
--     t12 o banco tenta mudar a linha de base ........................ recusa PU001
--     t13 a margem de P1 compara com a linha de base ................. tem baseline
--   Cenário 6 — com orçamento, concluir não fixa
--     t14 o GP conclui o planejamento de P4 (com orçamento) .......... sem linha de base
--   Cenário 5 — sem planejado (P3 e a Injepol)
--     t15 margem de P3 sem linha de base ............................. sem baseline
--     t16 fixar com o planejamento incompleto ........................ recusa PU001
--     t17 o GP da Injepol tenta fixar (planejamento incompleto) ...... recusa PU001, fase igual
--     t18 com o planejamento completo, fixar ......................... grava; fase continua
--     t19 fixar de novo .............................................. recusa PU001
--     t20 fixar projeto com orçamento ................................ recusa PU001
--   Acesso
--     t21 sem financeiro:ler lê a linha de base ...................... 0 linhas
--     t22 sem financeiro:ler fixa .................................... recusa PU001
--     t23 outro tenant lê a linha de base ............................ 0 linhas
--     t24 outro tenant fixa .......................................... recusa 42501
--     t25 anon lê a linha de base .................................... recusa 42501
--     t26 auxiliar `_gravar_linha_de_base` pela API .................. recusa 42501
--   Rollback (colado depois das provas, entre os marcadores "rollback: início" e "rollback: fim")
--     t27 sai tudo; a margem volta ao corpo de produção; o Clube volta para Ventures
--
-- COMO RODAR (produção, nada fica gravado): o arquivo abre a transação (BEGIN), aplica a migration
-- dentro dela, faz as provas e termina num único SELECT com o resultado. NÃO há COMMIT.
--   npx supabase db query --linked -f supabase/tests/us-0094-ativos-e-linha-de-base.sql
-- Depois, confira que nada ficou: a última migration continua 20261203190000 e
-- `to_regclass('public.project_linha_de_base')` é nulo.

BEGIN;

CREATE TEMP TABLE us0094_ensaio (ordem serial, prova text, esperado text, resultado text, detalhe text) ON COMMIT DROP;
GRANT ALL ON us0094_ensaio TO authenticated, anon;
GRANT USAGE ON SEQUENCE us0094_ensaio_ordem_seq TO authenticated, anon;
CREATE TEMP TABLE us0094_antes (chave text PRIMARY KEY, valor text) ON COMMIT DROP;
GRANT ALL ON us0094_antes TO authenticated;

-- ---------- escolhas por consulta (como postgres) ----------
SELECT set_config('us0094.clube', 'd3233484-ab68-443c-a447-86e2d1b146d6', true);
SELECT set_config('us0094.injepol', 'f56dbecf-6175-49f0-b086-dab5e5e7a319', true);
SELECT set_config('us0094.tenant', coalesce(
  (SELECT p.tenant_id::text FROM public.projects p WHERE p.id::text = current_setting('us0094.clube')),
  (SELECT t.id::text FROM public.tenants t ORDER BY (SELECT count(*) FROM public.projects p WHERE p.tenant_id = t.id) DESC LIMIT 1)), true);

-- O GP: edita projetos e equipe, lê o financeiro; de preferência sem gerir qualquer projeto.
SELECT set_config('us0094.gp_uid', x.auth_id::text, true), set_config('us0094.gp', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0094.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'financeiro:ler')
           AND public.has_capability(e.auth_id, e.tenant_id, 'financeiro:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'alocacao:editar')
         ORDER BY public.has_capability(e.auth_id, e.tenant_id, 'projeto:gerir-qualquer'), e.nome LIMIT 1) x;

-- Quem gere qualquer projeto, mas perde financeiro:ler (override abaixo).
SELECT set_config('us0094.sf_uid', x.auth_id::text, true)
  FROM (SELECT e.auth_id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0094.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND e.id::text <> current_setting('us0094.gp')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:gerir-qualquer')
         ORDER BY e.nome LIMIT 1) x;
INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
VALUES (current_setting('us0094.sf_uid')::uuid, current_setting('us0094.tenant')::uuid, 'financeiro:ler', false, 'ensaio US-0094')
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = false;

-- Uma pessoa de outro tenant.
SELECT set_config('us0094.out_uid', x.auth_id::text, true)
  FROM (SELECT e.auth_id FROM public.employees e
         WHERE e.tenant_id::text <> current_setting('us0094.tenant') AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND NOT public.user_belongs_to_tenant(e.auth_id, current_setting('us0094.tenant')::uuid)
         ORDER BY public.has_capability(e.auth_id, e.tenant_id, 'financeiro:ler') DESC, e.nome LIMIT 1) x;

-- O GP da Injepol real (se existir).
SELECT set_config('us0094.inj_uid', coalesce((
  SELECT e.auth_id::text FROM public.projects p JOIN public.employees e ON e.id = p.manager_id
   WHERE p.id::text = current_setting('us0094.injepol')), ''), true);

-- Cliente, serviço da linha Projetos, serviço de Fomento e um projeto com orçamento em andamento.
SELECT set_config('us0094.cliente', (SELECT c.id::text FROM public.clients c
   WHERE c.tenant_id::text = current_setting('us0094.tenant') ORDER BY c.created_at LIMIT 1), true);
SELECT set_config('us0094.servico', (SELECT s.id::text FROM public.services s JOIN public.service_lines l ON l.id = s.service_line_id
   WHERE s.tenant_id::text = current_setting('us0094.tenant') AND l.portfolio = 'projetos' AND l.is_active AND s.is_active
   ORDER BY s.name, s.id LIMIT 1), true);
SELECT set_config('us0094.fomento', coalesce((SELECT s.id::text FROM public.services s JOIN public.service_lines l ON l.id = s.service_line_id
   WHERE s.tenant_id::text = current_setting('us0094.tenant') AND l.portfolio = 'fomento' ORDER BY s.name LIMIT 1), ''), true);
SELECT set_config('us0094.orc_proj', x.id::text, true), set_config('us0094.orc_uid', x.auth_id::text, true),
       set_config('us0094.orc', x.budget_id::text, true)
  FROM (SELECT p.id, p.budget_id, e.auth_id FROM public.projects p JOIN public.employees e ON e.id = p.manager_id
         WHERE p.tenant_id::text = current_setting('us0094.tenant') AND p.budget_id IS NOT NULL
           AND p.portfolio_stage = 'value_delivery' AND NOT p.is_internal_product AND e.auth_id IS NOT NULL
           AND coalesce((SELECT f.total_value FROM public.project_financials f WHERE f.project_id = p.id), 0) > 0
         ORDER BY p.name LIMIT 1) x;

SELECT set_config('us0094.m0', date_trunc('month', current_date)::date::text, true);

-- ---------- o antes ----------
INSERT INTO us0094_antes VALUES
  ('clube_servico', (SELECT service_line FROM public.projects WHERE id::text = current_setting('us0094.clube'))),
  ('clube_orcamento', (SELECT budget_id::text FROM public.projects WHERE id::text = current_setting('us0094.clube'))),
  ('clube_orcamento_md5', (SELECT md5(b::text) FROM public.budgets b JOIN public.projects p ON p.budget_id = b.id
                             WHERE p.id::text = current_setting('us0094.clube'))),
  ('margem_def', pg_get_functiondef('public.simulate_allocation_margin_impact(uuid, uuid, jsonb)'::regprocedure)),
  ('injepol_fase', (SELECT portfolio_stage FROM public.projects WHERE id::text = current_setting('us0094.injepol')));

-- A margem do projeto com orçamento, antes (como o GP dele).
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0094.orc_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
INSERT INTO us0094_antes
SELECT 'margem_orcado', r::text
  FROM public.simulate_allocation_margin_impact(current_setting('us0094.orc_proj')::uuid, current_setting('us0094.gp')::uuid,
         jsonb_build_array(jsonb_build_object('year', extract(year FROM current_setting('us0094.m0')::date)::int,
                                              'month', extract(month FROM current_setting('us0094.m0')::date)::int, 'hours', 10))) r;
RESET ROLE;
-- Sem pessoa na sessão, como no deploy (a migration roda sem usuário).
SELECT set_config('request.jwt.claims', '', true);

-- ---------- os projetos do ensaio (como postgres) ----------
-- P1: sem orçamento, em Planejamento, completo.     P2: sem orçamento, em Entrega de Valor, completo.
-- P3: sem orçamento, em Entrega de Valor, só a equipe (a Injepol).   P4: com orçamento, em Planejamento, completo.
-- P5: Fomento, sem orçamento, em Entrega de Valor, completo.
CREATE OR REPLACE FUNCTION pg_temp.us0094_projeto(p_nome text, p_fase text, p_servico text, p_orcamento uuid, p_completo boolean)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  v_tenant uuid := current_setting('us0094.tenant')::uuid;
  v_gp uuid := current_setting('us0094.gp')::uuid;
  v_m0 date := current_setting('us0094.m0')::date;
  v_id uuid;
  v_okr uuid;
BEGIN
  INSERT INTO public.projects (tenant_id, name, manager_id, start_date, end_date, client_id, is_billable, service_line,
                               budget_id, portfolio_stage, status)
  VALUES (v_tenant, p_nome, v_gp, v_m0, (v_m0 + interval '6 months' - interval '1 day')::date,
          current_setting('us0094.cliente')::uuid, true, nullif(p_servico, ''), p_orcamento, p_fase,
          CASE WHEN p_fase = 'planning' THEN 'planning' ELSE 'active' END::public.project_status)
  RETURNING id INTO v_id;
  UPDATE public.project_financials SET total_value = 30000 WHERE project_id = v_id;
  INSERT INTO public.project_role_allocations (project_id, tenant_id, employee_id, custom_role_name, year, month, planned_hours)
  SELECT v_id, v_tenant, v_gp, 'Dev ensaio', extract(year FROM d)::int, extract(month FROM d)::int, 20
    FROM generate_series(v_m0, v_m0 + interval '2 months', interval '1 month') d;
  INSERT INTO public.project_costs (project_id, category, description, cost_date, planned_amount, planned_amount_brl)
  VALUES (v_id, 'supplier', 'Fornecedor ensaio', v_m0 + 5, 1000, 1000);
  IF p_completo THEN
    PERFORM pg_temp.us0094_completa(v_id);
  END IF;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.us0094_completa(p_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_okr uuid;
  v_m0 date := current_setting('us0094.m0')::date;
BEGIN
  INSERT INTO public.project_okrs (project_id, objective, status) VALUES (p_id, 'Objetivo ensaio', 'pending') RETURNING id INTO v_okr;
  INSERT INTO public.project_key_results (okr_id, description, baseline_value, current_value, target_value)
  VALUES (v_okr, 'Resultado ensaio', 0, 0, 10);
  INSERT INTO public.project_milestones (project_id, title, start_date, end_date) VALUES (p_id, 'Marco ensaio', v_m0 + 10, v_m0 + 10);
  INSERT INTO public.project_stakeholders (project_id, name, role) VALUES (p_id, 'Stakeholder ensaio', 'Diretora');
END $$;

SELECT set_config('us0094.p1', pg_temp.us0094_projeto('Ensaio US-0094 P1', 'planning', current_setting('us0094.servico'), NULL, true)::text, true);
SELECT set_config('us0094.p2', pg_temp.us0094_projeto('Ensaio US-0094 P2', 'value_delivery', current_setting('us0094.servico'), NULL, true)::text, true);
SELECT set_config('us0094.p3', pg_temp.us0094_projeto('Ensaio US-0094 P3', 'value_delivery', current_setting('us0094.servico'), NULL, false)::text, true);
SELECT set_config('us0094.p4', pg_temp.us0094_projeto('Ensaio US-0094 P4', 'planning', current_setting('us0094.servico'),
                                                   current_setting('us0094.orc')::uuid, true)::text, true);
SELECT set_config('us0094.p5', pg_temp.us0094_projeto('Ensaio US-0094 P5', 'value_delivery', current_setting('us0094.fomento'), NULL, true)::text, true);

-- O custo da equipe esperado de um projeto, pela conta do banco (antes de qualquer mudança).
CREATE OR REPLACE FUNCTION pg_temp.us0094_equipe(p_id uuid)
RETURNS numeric LANGUAGE sql AS $$
  SELECT coalesce(sum(a.planned_hours * coalesce(a.cost_per_hour,
           public.calculate_employee_hourly_cost_for_month(a.tenant_id, a.employee_id, make_date(a.year, a.month, 1)), 0)), 0)
    FROM public.project_role_allocations a WHERE a.project_id = p_id
$$;
INSERT INTO us0094_antes VALUES
  ('p1_equipe', pg_temp.us0094_equipe(current_setting('us0094.p1')::uuid)::text),
  ('p2_equipe', pg_temp.us0094_equipe(current_setting('us0094.p2')::uuid)::text);

-- ════════════ migration: início — 20261203200000_ativos_e_linha_de_base.sql ════════════
-- US-0094 (03/12/2026) — ativos do Portfólio de Projetos regularizados, com a linha de base de quem
-- não tem orçamento.
--
-- Decisões do Victor Couto: o projeto sem orçamento não ganha orçamento; o planejado vira a linha de
-- base, e vale o planejado × realizado (24/11/2026). A 5.2 regulariza só o Portfólio de Projetos:
-- Fomento, Governo e o Origami Pulse ficam de fora. O Clube de Benefícios vai para Projetos › Dev. de
-- Software com o mesmo orçamento. A linha de base é fixada quando o GP conclui o Planejamento; quem já
-- está em Entrega de Valor fica com o planejado do dia em que a história entra no ar; sem planejamento,
-- fica a pendência no sino, e o GP fixa a linha de base ao concluir o planejamento, sem a fase voltar.
-- A linha de base nunca muda: mudança de escopo aparece como desvio (03/12/2026).
--
-- O QUE MUDA (só expande: nada do que o front em produção lê ou grava sai)
--   1. De-para do Clube de Benefícios, por id: o serviço Ventures (linha Serviços Gerais, desativada)
--      vira Projetos › Dev. de Software. O orçamento não muda. Fica registrado em
--      `project_service_link_log`, de onde o rollback devolve o valor antigo.
--   2. `project_linha_de_base` (receita prevista, custo da equipe, custos, horas, custos por
--      categoria, origem, quando e quem fixou) e `project_linha_de_base_horas` (horas e custo por papel
--      e mês). Leitura com `financeiro:ler`, o predicado do orçado; escrita só pelo banco (sem policy
--      de escrita, sem INSERT/UPDATE/DELETE para `authenticated`); gatilho recusa qualquer UPDATE com
--      PU001 — inclusive das funções do banco. Sai só com o projeto (cascata).
--   3. `projeto_sem_orcamento(projeto)`: a regra de quem tem linha de base — sem orçamento, de cliente
--      (faturável, não produto interno) e da linha Projetos (portfólio `projetos`, ou sem linha), a
--      mesma linha de `projeto_no_encerramento_com_renovacao`. Espelho na tela: `semOrcamento`
--      (src/lib/linhaDeBase.ts).
--   4. `planejamento_completo(projeto)`: os obrigatórios do checklist do planejamento (US-0039) — um
--      resultado-chave, um marco no período, horas da equipe no período e, com cliente, um
--      stakeholder. Espelho na tela: `planningChecklist` (src/lib/projectPlanning.ts).
--   5. `_gravar_linha_de_base(projeto, origem)` (definer, só do banco): fotografa o planejado do
--      momento. Não regrava: a primeira linha de base fica.
--   6. Concluir o Planejamento fixa a linha de base: gatilho AFTER UPDATE OF portfolio_stage em
--      `projects`, ao sair de 'planning' (menos cancelar), no projeto sem orçamento. Vale para
--      `concludePlanning` e para qualquer outro caminho que conclua o planejamento.
--   7. `fixar_linha_de_base(projeto)` (definer, ADR-0021): o "Concluir planejamento" de quem já está
--      em Entrega de Valor sem linha de base (a Injepol). Fixa a linha de base e não mexe na fase.
--      Pede o que concluir o planejamento pede: `projeto:editar` + `can_manage_project` +
--      `financeiro:ler` (US-0087), e os obrigatórios do planejamento.
--   8. Entrada no ar: quem é sem orçamento, já está em Entrega de Valor (ou Encerramento) e tem o
--      planejamento completo ganha a linha de base com o planejado do dia (origem 'entrada_no_ar').
--   9. `simulate_allocation_margin_impact` (recriada da versão de PRODUÇÃO, pg_get_functiondef de
--      03/12/2026, invoker como era): sem orçamento, a baseline da margem é o custo da equipe da linha
--      de base. Com orçamento, nada muda.
--
-- Compatibilidade com o front em produção na janela do deploy (ADR-0026): o front de hoje conclui o
-- planejamento pelo mesmo UPDATE (o gatilho só acrescenta a linha de base) e não lê nada que sai.
--
-- Rollback: supabase/rollback/20261203200000_ativos_e_linha_de_base_rollback.sql
-- Ensaio:   supabase/tests/us-0094-ativos-e-linha-de-base.sql

-- 1. De-para do Clube de Benefícios --------------------------------------------------------------------

-- Por id (Victor Couto, 03/12/2026): d3233484… é o Clube de Benefícios da Origami; 0135c470… o serviço
-- Ventures (linha Serviços Gerais, desativada); 441110d5… o serviço Dev. de Software da linha Projetos.
-- Em outra base (sem esses ids) não faz nada. O modelo de receita fica como está (nulo): o orçamento do
-- Clube é "sem receita", que nenhum modelo do Dev. de Software tem.
INSERT INTO public.project_service_link_log (tenant_id, project_id, project_name, old_value, new_service_id, new_service_name, resolved, reason)
SELECT p.tenant_id, p.id, p.name, p.service_line, s.id, s.name, true,
       'US-0094: de-para da linha Ventures (desativada) para Projetos › Dev. de Software, por id; orçamento sem mudança'
  FROM public.projects p
  JOIN public.services s ON s.id = '441110d5-3823-4627-b56d-ed3cb189db0a' AND s.tenant_id = p.tenant_id
 WHERE p.id = 'd3233484-ab68-443c-a447-86e2d1b146d6'
   AND p.service_line = '0135c470-a8a0-4125-9c1d-e8d387256362';

UPDATE public.projects p
   SET service_line = '441110d5-3823-4627-b56d-ed3cb189db0a'
 WHERE p.id = 'd3233484-ab68-443c-a447-86e2d1b146d6'
   AND p.service_line = '0135c470-a8a0-4125-9c1d-e8d387256362'
   AND EXISTS (SELECT 1 FROM public.services s
                WHERE s.id = '441110d5-3823-4627-b56d-ed3cb189db0a' AND s.tenant_id = p.tenant_id);

-- 2. A linha de base ---------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.project_linha_de_base (
  project_id uuid PRIMARY KEY REFERENCES public.projects(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  receita_prevista numeric NOT NULL DEFAULT 0,
  custo_da_equipe numeric NOT NULL DEFAULT 0,
  custos numeric NOT NULL DEFAULT 0,
  horas numeric NOT NULL DEFAULT 0,
  custos_por_categoria jsonb NOT NULL DEFAULT '{}'::jsonb,
  origem text NOT NULL CHECK (origem IN ('concluir_planejamento', 'fixar_linha_de_base', 'entrada_no_ar')),
  fixada_em timestamptz NOT NULL DEFAULT now(),
  -- Sem FK de propósito: a linha de base não muda nem quando a pessoa sai (o ON DELETE SET NULL seria
  -- um UPDATE). O nome fica gravado para a tela.
  fixada_por uuid,
  fixada_por_nome text
);

CREATE TABLE IF NOT EXISTS public.project_linha_de_base_horas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.project_linha_de_base(project_id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  papel text NOT NULL,
  ano integer NOT NULL,
  mes integer NOT NULL CHECK (mes BETWEEN 1 AND 12),
  horas numeric NOT NULL,
  custo numeric NOT NULL,
  UNIQUE (project_id, papel, ano, mes)
);

COMMENT ON TABLE public.project_linha_de_base IS
  'US-0094: o planejado fixado do projeto sem orçamento (projeto_sem_orcamento). Nunca muda: mudança de escopo aparece como desvio.';
COMMENT ON TABLE public.project_linha_de_base_horas IS
  'US-0094: horas e custo por papel e mês da linha de base. Nunca muda.';

ALTER TABLE public.project_linha_de_base ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_linha_de_base_horas ENABLE ROW LEVEL SECURITY;

-- Leitura com financeiro:ler (a mesma do orçado e do contrato herdado). Escrita: nenhuma policy.
DROP POLICY IF EXISTS "Ler a linha de base" ON public.project_linha_de_base;
CREATE POLICY "Ler a linha de base" ON public.project_linha_de_base
  FOR SELECT TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'financeiro:ler'));
DROP POLICY IF EXISTS "Ler as horas da linha de base" ON public.project_linha_de_base_horas;
CREATE POLICY "Ler as horas da linha de base" ON public.project_linha_de_base_horas
  FOR SELECT TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'financeiro:ler'));

REVOKE ALL ON public.project_linha_de_base, public.project_linha_de_base_horas FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.project_linha_de_base, public.project_linha_de_base_horas FROM authenticated;
GRANT SELECT ON public.project_linha_de_base, public.project_linha_de_base_horas TO authenticated;

-- A linha de base nunca muda (decisão 6): nem pela API, nem pelas funções do banco.
CREATE OR REPLACE FUNCTION public.linha_de_base_nao_muda()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'A linha de base não muda: a mudança de escopo aparece como desvio.' USING ERRCODE = 'PU001';
END;
$$;
REVOKE ALL ON FUNCTION public.linha_de_base_nao_muda() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_project_linha_de_base_nao_muda ON public.project_linha_de_base;
CREATE TRIGGER trg_project_linha_de_base_nao_muda
  BEFORE UPDATE ON public.project_linha_de_base
  FOR EACH ROW EXECUTE FUNCTION public.linha_de_base_nao_muda();
DROP TRIGGER IF EXISTS trg_project_linha_de_base_horas_nao_muda ON public.project_linha_de_base_horas;
CREATE TRIGGER trg_project_linha_de_base_horas_nao_muda
  BEFORE UPDATE ON public.project_linha_de_base_horas
  FOR EACH ROW EXECUTE FUNCTION public.linha_de_base_nao_muda();

-- 3. Quem tem linha de base ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.projeto_sem_orcamento(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.projects p
      LEFT JOIN public.services s ON s.id::text = p.service_line AND s.tenant_id = p.tenant_id
      LEFT JOIN public.service_lines l ON l.id = s.service_line_id
     WHERE p.id = p_project_id
       AND p.budget_id IS NULL
       AND p.is_billable
       AND NOT p.is_internal_product
       AND coalesce(l.portfolio, 'projetos') = 'projetos'
  );
$$;
COMMENT ON FUNCTION public.projeto_sem_orcamento(uuid) IS
  'US-0094: projeto de cliente da linha Projetos sem orçamento — o que tem linha de base. Espelho: semOrcamento (src/lib/linhaDeBase.ts).';
REVOKE ALL ON FUNCTION public.projeto_sem_orcamento(uuid) FROM PUBLIC, anon, authenticated;

-- 4. Planejamento completo ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.planejamento_completo(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.projects p
     WHERE p.id = p_project_id
       AND EXISTS (SELECT 1 FROM public.project_okrs o JOIN public.project_key_results k ON k.okr_id = o.id
                    WHERE o.project_id = p.id)
       AND EXISTS (SELECT 1 FROM public.project_milestones m
                    WHERE m.project_id = p.id
                      AND coalesce(m.end_date, m.start_date) >= p.start_date
                      AND (p.is_continuous OR p.end_date IS NULL OR coalesce(m.end_date, m.start_date) <= p.end_date))
       AND EXISTS (SELECT 1 FROM public.project_role_allocations a
                    WHERE a.project_id = p.id AND a.planned_hours > 0
                      AND make_date(a.year, a.month, 1) >= date_trunc('month', p.start_date)::date
                      AND (p.is_continuous OR p.end_date IS NULL
                           OR make_date(a.year, a.month, 1) <= date_trunc('month', p.end_date)::date))
       AND (p.client_id IS NULL OR EXISTS (SELECT 1 FROM public.project_stakeholders st WHERE st.project_id = p.id))
  );
$$;
COMMENT ON FUNCTION public.planejamento_completo(uuid) IS
  'US-0094: os obrigatórios do checklist do planejamento (US-0039). Espelho: planningChecklist (src/lib/projectPlanning.ts).';
REVOKE ALL ON FUNCTION public.planejamento_completo(uuid) FROM PUBLIC, anon, authenticated;

-- 5. Fotografar o planejado ----------------------------------------------------------------------------

-- O planejado do momento, com as contas do banco para o custo (as de `simulate_allocation_margin_impact`):
-- equipe = horas × custo/hora gravado na alocação (sem ele, o do mês da pessoa); custos = planejado em
-- BRL dos custos não excluídos; receita prevista = valor do contrato. Não regrava (ON CONFLICT).
CREATE OR REPLACE FUNCTION public._gravar_linha_de_base(p_project_id uuid, p_origem text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid := (SELECT p.tenant_id FROM public.projects p WHERE p.id = p_project_id);
  v_pessoa uuid;
BEGIN
  IF v_tenant IS NULL THEN
    RETURN false;
  END IF;
  v_pessoa := CASE WHEN auth.uid() IS NULL THEN NULL ELSE public.prospect_employee_da_sessao(v_tenant) END;

  INSERT INTO public.project_linha_de_base (project_id, tenant_id, receita_prevista, custo_da_equipe, custos, horas,
                                            custos_por_categoria, origem, fixada_por, fixada_por_nome)
  SELECT p_project_id, v_tenant,
         coalesce((SELECT f.total_value FROM public.project_financials f WHERE f.project_id = p_project_id), 0),
         coalesce((SELECT sum(a.planned_hours * coalesce(a.cost_per_hour,
                            public.calculate_employee_hourly_cost_for_month(a.tenant_id, a.employee_id, make_date(a.year, a.month, 1)), 0))
                     FROM public.project_role_allocations a WHERE a.project_id = p_project_id), 0),
         coalesce((SELECT sum(c.planned_amount_brl) FROM public.project_costs c
                    WHERE c.project_id = p_project_id AND c.deleted_at IS NULL), 0),
         coalesce((SELECT sum(a.planned_hours) FROM public.project_role_allocations a WHERE a.project_id = p_project_id), 0),
         coalesce((SELECT jsonb_object_agg(x.category, x.total)
                     FROM (SELECT coalesce(c.category, 'other') AS category, sum(c.planned_amount_brl) AS total
                             FROM public.project_costs c
                            WHERE c.project_id = p_project_id AND c.deleted_at IS NULL
                            GROUP BY 1) x), '{}'::jsonb),
         p_origem, v_pessoa,
         (SELECT e.nome FROM public.employees e WHERE e.id = v_pessoa)
  ON CONFLICT (project_id) DO NOTHING;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.project_linha_de_base_horas (project_id, tenant_id, papel, ano, mes, horas, custo)
  SELECT p_project_id, v_tenant,
         coalesce(nullif(btrim(a.custom_role_name), ''), nullif(btrim(concat_ws(' ', br.role_name, br.seniority)), ''), 'Sem papel'),
         a.year, a.month,
         sum(a.planned_hours),
         sum(a.planned_hours * coalesce(a.cost_per_hour,
               public.calculate_employee_hourly_cost_for_month(a.tenant_id, a.employee_id, make_date(a.year, a.month, 1)), 0))
    FROM public.project_role_allocations a
    LEFT JOIN public.budget_roles br ON br.id = a.budget_role_id
   WHERE a.project_id = p_project_id
   GROUP BY 3, 4, 5;
  RETURN true;
END;
$$;
COMMENT ON FUNCTION public._gravar_linha_de_base(uuid, text) IS
  'US-0094: fotografa o planejado como linha de base. Só do banco (gatilho, fixar_linha_de_base, migration).';
REVOKE ALL ON FUNCTION public._gravar_linha_de_base(uuid, text) FROM PUBLIC, anon, authenticated;

-- 6. Concluir o Planejamento fixa a linha de base ------------------------------------------------------

CREATE OR REPLACE FUNCTION public.linha_de_base_ao_concluir_planejamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF public.projeto_sem_orcamento(NEW.id) THEN
    PERFORM public._gravar_linha_de_base(NEW.id, 'concluir_planejamento');
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.linha_de_base_ao_concluir_planejamento() FROM PUBLIC, anon, authenticated;

-- AFTER e com nome antes de `zerar_planejado_ao_concluir_projeto` (ordem alfabética): fotografa o
-- planejado antes de qualquer outro gatilho mexer nele.
DROP TRIGGER IF EXISTS trg_projects_linha_de_base_ao_concluir_planejamento ON public.projects;
CREATE TRIGGER trg_projects_linha_de_base_ao_concluir_planejamento
  AFTER UPDATE OF portfolio_stage ON public.projects
  FOR EACH ROW
  WHEN (OLD.portfolio_stage = 'planning'
        AND NEW.portfolio_stage IS DISTINCT FROM 'planning'
        AND NEW.status IS DISTINCT FROM 'cancelled')
  EXECUTE FUNCTION public.linha_de_base_ao_concluir_planejamento();

-- 7. Fixar a linha de base sem voltar a fase (a Injepol) ----------------------------------------------

CREATE OR REPLACE FUNCTION public.fixar_linha_de_base(p_project_id uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_projeto record;
BEGIN
  SELECT p.id, p.tenant_id, p.portfolio_stage, p.status INTO v_projeto FROM public.projects p WHERE p.id = p_project_id;
  IF v_projeto.id IS NULL THEN
    RAISE EXCEPTION 'Projeto não encontrado.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM public.assert_tenant_access(v_projeto.tenant_id);

  -- O que concluir o planejamento pede: editar o projeto que gere e ler o financeiro (US-0087).
  IF NOT (public.has_capability(auth.uid(), v_projeto.tenant_id, 'projeto:editar')
          AND public.can_manage_project(auth.uid(), p_project_id)) THEN
    RAISE EXCEPTION 'Só quem gere o projeto conclui o planejamento.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT public.has_capability(auth.uid(), v_projeto.tenant_id, 'financeiro:ler') THEN
    RAISE EXCEPTION 'Só quem lê o financeiro do projeto conclui o planejamento. Peça a quem tem essa permissão.'
      USING ERRCODE = 'PU001';
  END IF;

  IF NOT public.projeto_sem_orcamento(p_project_id) THEN
    RAISE EXCEPTION 'Este projeto compara com o orçamento: não tem linha de base.' USING ERRCODE = 'PU001';
  END IF;
  IF v_projeto.status = 'cancelled' OR v_projeto.portfolio_stage IN ('planning', 'completed') THEN
    RAISE EXCEPTION 'A linha de base se fixa assim só com o projeto em andamento.' USING ERRCODE = 'PU001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.project_linha_de_base lb WHERE lb.project_id = p_project_id) THEN
    RAISE EXCEPTION 'A linha de base deste projeto já foi fixada e não muda.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT public.planejamento_completo(p_project_id) THEN
    RAISE EXCEPTION 'Faltam obrigatórios do planejamento: objetivos, roadmap, equipe e stakeholders.' USING ERRCODE = 'PU001';
  END IF;

  PERFORM public._gravar_linha_de_base(p_project_id, 'fixar_linha_de_base');
  RETURN (SELECT lb.fixada_em FROM public.project_linha_de_base lb WHERE lb.project_id = p_project_id);
END;
$$;
COMMENT ON FUNCTION public.fixar_linha_de_base(uuid) IS
  'US-0094: "Concluir planejamento" do projeto sem orçamento já em andamento e sem linha de base. Fixa a linha de base; a fase não volta.';
REVOKE ALL ON FUNCTION public.fixar_linha_de_base(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fixar_linha_de_base(uuid) TO authenticated;

-- 8. Entrada no ar: quem já está em andamento com o planejamento completo ------------------------------

SELECT public._gravar_linha_de_base(p.id, 'entrada_no_ar')
  FROM public.projects p
 WHERE p.portfolio_stage IN ('value_delivery', 'results_presentation', 'learning_case')
   AND p.status IS DISTINCT FROM 'cancelled'
   AND public.projeto_sem_orcamento(p.id)
   AND public.planejamento_completo(p.id);

-- 9. A margem compara com a linha de base --------------------------------------------------------------

-- Recriada da versão de PRODUÇÃO (pg_get_functiondef, 03/12/2026), invoker como era: só o ramo sem
-- orçamento é novo — com linha de base, a baseline é o custo da equipe dela (o resto da conta é o mesmo
-- do orçado). A leitura da linha de base segue a RLS (financeiro:ler).
CREATE OR REPLACE FUNCTION public.simulate_allocation_margin_impact(p_project_id uuid, p_employee_id uuid, p_months jsonb)
 RETURNS TABLE(custo_estimado numeric, horas_total numeric, custo_hora_medio numeric, margem_atual numeric, margem_simulada numeric, margem_baseline numeric, delta_pp numeric, tol_pp numeric, verdict text, has_baseline boolean, is_non_revenue boolean)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant_id uuid; v_revenue numeric; v_budget_id uuid;
  v_taxes_pct numeric; v_commission_pct numeric; v_tol numeric;
  v_taxes numeric; v_commissions numeric; v_other numeric := 0;
  v_current_labor numeric := 0; v_baseline_labor numeric := 0;
  v_est numeric := 0; v_hours numeric := 0;
  v_has_baseline boolean := false; v_is_non_revenue boolean := false;
  v_margem_atual numeric; v_margem_simulada numeric; v_margem_baseline numeric;
  v_delta numeric; v_verdict text;
BEGIN
  SELECT p.tenant_id, COALESCE(pf.total_value, 0), p.budget_id
  INTO v_tenant_id, v_revenue, v_budget_id
  FROM public.projects p
  LEFT JOIN public.project_financials pf ON pf.project_id = p.id
  WHERE p.id = p_project_id;

  IF v_tenant_id IS NULL THEN RAISE EXCEPTION 'Projeto não encontrado'; END IF;
  IF NOT (public.can_manage_project(auth.uid(), p_project_id)) THEN
    RAISE EXCEPTION 'Sem permissão para simular impacto na margem deste projeto';
  END IF;

  -- Simulação é sobre decidir HOJE se cabe alocar, então lê a versão vigente hoje (PUL-260).
  SELECT fs.taxes_percent, fs.commission_percent, fs.margin_tolerance_pp
  INTO v_taxes_pct, v_commission_pct, v_tol
  FROM public.financial_settings_at(v_tenant_id, CURRENT_DATE) fs;

  v_taxes_pct := COALESCE(v_taxes_pct, 0);
  v_commission_pct := COALESCE(v_commission_pct, 0);
  v_tol := COALESCE(v_tol, 3);

  SELECT
    COALESCE(SUM((m->>'hours')::numeric
      * COALESCE(public.calculate_employee_hourly_cost_for_month(
          v_tenant_id, p_employee_id,
          make_date((m->>'year')::int, (m->>'month')::int, 1)), 0)), 0),
    COALESCE(SUM((m->>'hours')::numeric), 0)
  INTO v_est, v_hours
  FROM jsonb_array_elements(COALESCE(p_months, '[]'::jsonb)) AS m;

  v_is_non_revenue := (v_revenue <= 0);

  IF v_is_non_revenue THEN
    RETURN QUERY SELECT round(v_est, 2), v_hours,
      CASE WHEN v_hours > 0 THEN round(v_est / v_hours, 2) ELSE 0 END,
      NULL::numeric, NULL::numeric, NULL::numeric, NULL::numeric, v_tol,
      NULL::text, false, v_is_non_revenue;
    RETURN;
  END IF;

  SELECT COALESCE(SUM(pc.planned_amount_brl), 0) INTO v_other
  FROM public.project_costs pc
  WHERE pc.project_id = p_project_id AND pc.deleted_at IS NULL;

  SELECT COALESCE(SUM(pra.planned_hours * COALESCE(pra.cost_per_hour,
    public.calculate_employee_hourly_cost_for_month(pra.tenant_id, pra.employee_id, make_date(pra.year, pra.month, 1)), 0)), 0)
  INTO v_current_labor
  FROM public.project_role_allocations_com_custo pra WHERE pra.project_id = p_project_id;

  IF v_budget_id IS NOT NULL THEN
    SELECT COALESCE(SUM(brm.hours * br.hourly_rate), 0) INTO v_baseline_labor
    FROM public.budget_roles br
    JOIN public.budget_role_months brm ON brm.budget_role_id = br.id
    WHERE br.budget_id = v_budget_id;
    v_has_baseline := EXISTS (SELECT 1 FROM public.budget_roles br WHERE br.budget_id = v_budget_id);
  ELSE
    -- US-0094: sem orçamento, a linha de base fixada (se houver) é a baseline.
    SELECT lb.custo_da_equipe INTO v_baseline_labor
    FROM public.project_linha_de_base lb WHERE lb.project_id = p_project_id;
    v_has_baseline := FOUND;
  END IF;

  v_taxes := (v_taxes_pct / 100.0) * v_revenue;
  v_commissions := (v_commission_pct / 100.0) * v_revenue;
  v_margem_atual := ((v_revenue - v_taxes - v_commissions - (v_current_labor + v_other)) / v_revenue) * 100;
  v_margem_simulada := ((v_revenue - v_taxes - v_commissions - (v_current_labor + v_other + v_est)) / v_revenue) * 100;

  IF v_has_baseline THEN
    v_margem_baseline := ((v_revenue - v_taxes - v_commissions - (v_baseline_labor + v_other)) / v_revenue) * 100;
    v_delta := v_margem_simulada - v_margem_baseline;
    v_verdict := CASE
      WHEN v_margem_simulada >= v_margem_baseline - v_tol THEN 'fits'
      WHEN v_margem_simulada >= v_margem_baseline - (2 * v_tol) THEN 'tightens'
      ELSE 'breaks' END;
  END IF;

  RETURN QUERY SELECT round(v_est, 2), v_hours,
    CASE WHEN v_hours > 0 THEN round(v_est / v_hours, 2) ELSE 0 END,
    round(v_margem_atual, 2), round(v_margem_simulada, 2),
    round(v_margem_baseline, 2), round(v_delta, 2), v_tol,
    v_verdict, v_has_baseline, v_is_non_revenue;
END;
$function$;
-- ════════════ migration: fim ════════════

-- ════════════════════════════════════════════════════════════════════════════════════════════
-- PROVAS (depois da migration)
-- ════════════════════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION pg_temp.us0094_antes(p_chave text) RETURNS text LANGUAGE sql AS $$
  SELECT valor FROM us0094_antes WHERE chave = p_chave
$$;
-- O resumo da linha de base de um projeto (ou 'sem').
CREATE OR REPLACE FUNCTION pg_temp.us0094_lb(p_id text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT lb.origem || ' · receita ' || round(lb.receita_prevista) || ' · horas ' || round(lb.horas)
                          || ' · custos ' || round(lb.custos)
                     FROM public.project_linha_de_base lb WHERE lb.project_id::text = p_id), 'sem')
$$;
CREATE OR REPLACE FUNCTION pg_temp.us0094_margem(p_id text) RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN r.has_baseline THEN 'com baseline' ELSE 'sem baseline' END
    FROM public.simulate_allocation_margin_impact(p_id::uuid, current_setting('us0094.gp')::uuid,
           jsonb_build_array(jsonb_build_object('year', extract(year FROM current_setting('us0094.m0')::date)::int,
                                                'month', extract(month FROM current_setting('us0094.m0')::date)::int, 'hours', 10))) r
$$;
GRANT EXECUTE ON FUNCTION pg_temp.us0094_antes(text), pg_temp.us0094_lb(text), pg_temp.us0094_margem(text) TO authenticated, anon;

INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe)
SELECT 't00 escolhas', 'ok',
       CASE WHEN current_setting('us0094.gp', true) > '' AND current_setting('us0094.sf_uid', true) > ''
                 AND current_setting('us0094.out_uid', true) > '' AND current_setting('us0094.servico', true) > ''
                 AND current_setting('us0094.orc_proj', true) > '' AND current_setting('us0094.cliente', true) > ''
            THEN 'ok' ELSE 'FALTA DADO' END,
       json_build_object('gp', (SELECT nome FROM public.employees WHERE id::text = current_setting('us0094.gp', true)),
                         'com_orcamento', (SELECT name FROM public.projects WHERE id::text = current_setting('us0094.orc_proj', true)),
                         'fomento', current_setting('us0094.fomento', true) > '')::text;

-- ════════════ Cenário 1, 4 e 6 (como postgres) ════════════
INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe)
SELECT 't01 Clube: Projetos › Dev. de Software, mesmo orçamento, registrado', 'Dev. de Software · orçamento igual · registrado',
       CASE WHEN p.id IS NULL THEN 'Dev. de Software · orçamento igual · registrado' -- base sem o Clube
            ELSE coalesce(s.name, '?') || ' · '
                 || CASE WHEN p.budget_id::text IS NOT DISTINCT FROM pg_temp.us0094_antes('clube_orcamento')
                          AND (SELECT md5(b::text) FROM public.budgets b WHERE b.id = p.budget_id) IS NOT DISTINCT FROM pg_temp.us0094_antes('clube_orcamento_md5')
                         THEN 'orçamento igual' ELSE 'ORÇAMENTO MUDOU' END || ' · '
                 || CASE WHEN EXISTS (SELECT 1 FROM public.project_service_link_log g WHERE g.project_id = p.id AND g.reason LIKE 'US-0094:%'
                                        AND g.old_value = pg_temp.us0094_antes('clube_servico'))
                         THEN 'registrado' ELSE 'SEM REGISTRO' END END,
       json_build_object('antes', pg_temp.us0094_antes('clube_servico'), 'depois', p.service_line,
                         'linha', (SELECT l.name FROM public.service_lines l WHERE l.id = s.service_line_id))::text
  FROM (SELECT 1) um
  LEFT JOIN public.projects p ON p.id::text = current_setting('us0094.clube')
  LEFT JOIN public.services s ON s.id::text = p.service_line;

INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe)
SELECT 't02 nenhum projeto com orçamento tem linha de base', '0', count(*)::text, string_agg(p.name, ', ')
  FROM public.project_linha_de_base lb JOIN public.projects p ON p.id = lb.project_id WHERE p.budget_id IS NOT NULL;

INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe)
SELECT 't04 entrada no ar: P2 com a linha de base do dia', 'entrada_no_ar · receita 30000 · horas 60 · custos 1000 · equipe igual · hoje',
       pg_temp.us0094_lb(current_setting('us0094.p2'))
       || CASE WHEN round(lb.custo_da_equipe, 2) = round(pg_temp.us0094_antes('p2_equipe')::numeric, 2) THEN ' · equipe igual' ELSE ' · EQUIPE DIFERENTE' END
       || CASE WHEN lb.fixada_em::date = current_date AND lb.fixada_por IS NULL THEN ' · hoje' ELSE ' · DATA/PESSOA' END,
       json_build_object('equipe', lb.custo_da_equipe, 'esperado', pg_temp.us0094_antes('p2_equipe'), 'categorias', lb.custos_por_categoria)::text
  FROM public.project_linha_de_base lb WHERE lb.project_id::text = current_setting('us0094.p2')
UNION ALL
SELECT 't04 entrada no ar: P2 com a linha de base do dia', 'entrada_no_ar · receita 30000 · horas 60 · custos 1000 · equipe igual · hoje', 'sem', NULL
 WHERE NOT EXISTS (SELECT 1 FROM public.project_linha_de_base lb WHERE lb.project_id::text = current_setting('us0094.p2'));

INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe)
SELECT 't05 horas por papel e mês de P2', '3 meses · Dev ensaio · 60 h · custo = equipe',
       count(*) || ' meses · ' || string_agg(DISTINCT h.papel, ',') || ' · ' || round(sum(h.horas)) || ' h · '
       || CASE WHEN round(sum(h.custo), 2) = (SELECT round(lb.custo_da_equipe, 2) FROM public.project_linha_de_base lb WHERE lb.project_id = h.project_id)
               THEN 'custo = equipe' ELSE 'CUSTO DIFERENTE' END,
       json_agg(json_build_object('ano', h.ano, 'mes', h.mes, 'horas', h.horas, 'custo', h.custo))::text
  FROM public.project_linha_de_base_horas h WHERE h.project_id::text = current_setting('us0094.p2')
 GROUP BY h.project_id;

INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe)
SELECT 't06 sem linha de base: P3 (sem planejamento), P5 (Fomento) e a Injepol', 'sem · sem · sem',
       pg_temp.us0094_lb(current_setting('us0094.p3')) || ' · '
       || CASE WHEN current_setting('us0094.fomento') = '' THEN 'sem' ELSE pg_temp.us0094_lb(current_setting('us0094.p5')) END || ' · '
       || pg_temp.us0094_lb(current_setting('us0094.injepol')),
       (SELECT string_agg(p.name || ' (' || lb.origem || ')', ', ') FROM public.project_linha_de_base lb
          JOIN public.projects p ON p.id = lb.project_id WHERE p.name NOT LIKE 'Ensaio US-0094%');

-- ════════════ o GP (authenticated) ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0094.gp_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  UPDATE public.projects SET portfolio_stage = 'value_delivery', status = 'active' WHERE id::text = current_setting('us0094.p1');
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe)
  SELECT 't07 o GP conclui o planejamento de P1', 'concluir_planejamento · receita 30000 · horas 60 · custos 1000 · pelo GP',
         pg_temp.us0094_lb(current_setting('us0094.p1'))
         || CASE WHEN lb.fixada_por::text = current_setting('us0094.gp') AND lb.fixada_por_nome IS NOT NULL THEN ' · pelo GP' ELSE ' · OUTRA PESSOA' END,
         json_build_object('equipe', lb.custo_da_equipe, 'esperado', pg_temp.us0094_antes('p1_equipe'), 'por', lb.fixada_por_nome)::text
    FROM public.project_linha_de_base lb WHERE lb.project_id::text = current_setting('us0094.p1');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t07 o GP conclui o planejamento de P1', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.project_role_allocations SET planned_hours = 80
   WHERE project_id::text = current_setting('us0094.p1')
     AND make_date(year, month, 1) = (current_setting('us0094.m0')::date + interval '2 months')::date;
  INSERT INTO public.project_costs (project_id, category, description, cost_date, planned_amount, planned_amount_brl)
  VALUES (current_setting('us0094.p1')::uuid, 'travel', 'Viagem nova', current_setting('us0094.m0')::date + 6, 500, 500);
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe)
  SELECT 't08 o GP muda o planejado de P1: a linha de base fica', 'concluir_planejamento · receita 30000 · horas 60 · custos 1000 · planejado 120 h',
         pg_temp.us0094_lb(current_setting('us0094.p1')) || ' · planejado '
         || (SELECT round(sum(planned_hours)) FROM public.project_role_allocations WHERE project_id::text = current_setting('us0094.p1')) || ' h',
         NULL;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t08 o GP muda o planejado de P1', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.project_linha_de_base SET custos = 0 WHERE project_id::text = current_setting('us0094.p1');
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t09 o GP muda a linha de base pela API', 'recusa 42501', 'gravou');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t09 o GP muda a linha de base pela API', 'recusa 42501', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  DELETE FROM public.project_linha_de_base WHERE project_id::text = current_setting('us0094.p1');
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t10 o GP apaga a linha de base pela API', 'recusa 42501', 'apagou');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t10 o GP apaga a linha de base pela API', 'recusa 42501', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  INSERT INTO public.project_linha_de_base (project_id, tenant_id, origem)
  VALUES (current_setting('us0094.p3')::uuid, current_setting('us0094.tenant')::uuid, 'fixar_linha_de_base');
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t11 o GP grava linha de base pela API', 'recusa 42501', 'gravou');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t11 o GP grava linha de base pela API', 'recusa 42501', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t13 a margem de P1 compara com a linha de base', 'com baseline', pg_temp.us0094_margem(current_setting('us0094.p1')));
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t13 a margem de P1 compara com a linha de base', 'com baseline', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.projects SET portfolio_stage = 'value_delivery', status = 'active' WHERE id::text = current_setting('us0094.p4');
  INSERT INTO us0094_ensaio (prova, esperado, resultado)
  SELECT 't14 com orçamento, concluir o planejamento não fixa linha de base', 'value_delivery · sem',
         (SELECT portfolio_stage FROM public.projects WHERE id::text = current_setting('us0094.p4')) || ' · ' || pg_temp.us0094_lb(current_setting('us0094.p4'));
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t14 com orçamento, concluir não fixa', 'value_delivery · sem', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t15 margem de P3 sem linha de base', 'sem baseline', pg_temp.us0094_margem(current_setting('us0094.p3')));
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t15 margem de P3 sem linha de base', 'sem baseline', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.fixar_linha_de_base(current_setting('us0094.p3')::uuid);
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t16 fixar com o planejamento incompleto (P3)', 'recusa PU001', 'gravou');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t16 fixar com o planejamento incompleto (P3)', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;
-- ════════════ o GP da Injepol (authenticated) ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', coalesce(nullif(current_setting('us0094.inj_uid'), ''), current_setting('us0094.gp_uid')), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF current_setting('us0094.inj_uid') = '' THEN
    INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t17 o GP da Injepol tenta fixar', 'recusa PU001 · fase igual', 'recusa PU001 · fase igual', 'base sem a Injepol');
    RETURN;
  END IF;
  PERFORM public.fixar_linha_de_base(current_setting('us0094.injepol')::uuid);
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t17 o GP da Injepol tenta fixar', 'recusa PU001 · fase igual', 'gravou');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe)
  VALUES ('t17 o GP da Injepol tenta fixar', 'recusa PU001 · fase igual',
          'recusa ' || SQLSTATE || CASE WHEN (SELECT portfolio_stage FROM public.projects WHERE id::text = current_setting('us0094.injepol'))
                                              = pg_temp.us0094_antes('injepol_fase') THEN ' · fase igual' ELSE ' · FASE MUDOU' END,
          SQLERRM);
END $$;
RESET ROLE;

-- O GP completa o planejamento de P3 (objetivo, marco, stakeholder), como postgres para encurtar.
SELECT pg_temp.us0094_completa(current_setting('us0094.p3')::uuid);

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0094.gp_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  PERFORM public.fixar_linha_de_base(current_setting('us0094.p3')::uuid);
  INSERT INTO us0094_ensaio (prova, esperado, resultado)
  SELECT 't18 com o planejamento completo, fixar (P3): a fase continua', 'fixar_linha_de_base · receita 30000 · horas 60 · custos 1000 · value_delivery',
         pg_temp.us0094_lb(current_setting('us0094.p3')) || ' · '
         || (SELECT portfolio_stage FROM public.projects WHERE id::text = current_setting('us0094.p3'));
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t18 com o planejamento completo, fixar (P3)', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.fixar_linha_de_base(current_setting('us0094.p3')::uuid);
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t19 fixar de novo (P3)', 'recusa PU001', 'gravou');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t19 fixar de novo (P3)', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.fixar_linha_de_base(current_setting('us0094.p4')::uuid);
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t20 fixar projeto com orçamento (P4)', 'recusa PU001', 'gravou');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t20 fixar projeto com orçamento (P4)', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;

-- t03 roda como o GP do projeto com orçamento, como no antes.
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0094.orc_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  INSERT INTO us0094_ensaio (prova, esperado, resultado)
  SELECT 't03 a margem do projeto com orçamento é a mesma de antes', 'igual',
         CASE WHEN r::text = pg_temp.us0094_antes('margem_orcado') THEN 'igual' ELSE 'DIFERENTE: ' || r::text END
    FROM public.simulate_allocation_margin_impact(current_setting('us0094.orc_proj')::uuid, current_setting('us0094.gp')::uuid,
           jsonb_build_array(jsonb_build_object('year', extract(year FROM current_setting('us0094.m0')::date)::int,
                                                'month', extract(month FROM current_setting('us0094.m0')::date)::int, 'hours', 10))) r;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t03 a margem do projeto com orçamento é a mesma de antes', 'igual', 'recusa ' || SQLSTATE, SQLERRM);
END $$;
RESET ROLE;

-- ════════════ o banco tenta mudar a linha de base (postgres) ════════════
DO $$ BEGIN
  UPDATE public.project_linha_de_base SET custos = 0 WHERE project_id::text = current_setting('us0094.p1');
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t12 o banco tenta mudar a linha de base', 'recusa PU001', 'gravou');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t12 o banco tenta mudar a linha de base', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- P6: sem orçamento, em andamento, completo, criado depois da entrada no ar (sem linha de base).
SELECT set_config('us0094.p6', pg_temp.us0094_projeto('Ensaio US-0094 P6', 'value_delivery', current_setting('us0094.servico'), NULL, true)::text, true);

-- ════════════ sem financeiro:ler (authenticated, gere qualquer projeto) ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0094.sf_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  INSERT INTO us0094_ensaio (prova, esperado, resultado)
  SELECT 't21 sem financeiro:ler lê a linha de base', '0', (SELECT count(*) FROM public.project_linha_de_base)::text
         || CASE WHEN (SELECT count(*) FROM public.project_linha_de_base_horas) > 0 THEN ' (HORAS VISÍVEIS)' ELSE '' END;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t21 sem financeiro:ler lê a linha de base', '0', 'recusa ' || SQLSTATE, SQLERRM);
END $$;
DO $$ BEGIN
  PERFORM public.fixar_linha_de_base(current_setting('us0094.p6')::uuid);
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t22 sem financeiro:ler fixa (P6)', 'recusa PU001', 'gravou');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t22 sem financeiro:ler fixa (P6)', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;
RESET ROLE;

-- ════════════ outro tenant ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0094.out_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  INSERT INTO us0094_ensaio (prova, esperado, resultado)
  SELECT 't23 outro tenant lê a linha de base do tenant do ensaio', '0',
         (SELECT count(*) FROM public.project_linha_de_base WHERE tenant_id::text = current_setting('us0094.tenant'))::text;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t23 outro tenant lê a linha de base', '0', 'recusa ' || SQLSTATE, SQLERRM);
END $$;
DO $$ BEGIN
  PERFORM public.fixar_linha_de_base(current_setting('us0094.p6')::uuid);
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t24 outro tenant fixa (P6)', 'recusa 42501', 'gravou');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t24 outro tenant fixa (P6)', 'recusa 42501', 'recusa ' || SQLSTATE, SQLERRM);
END $$;
DO $$ BEGIN
  PERFORM public._gravar_linha_de_base(current_setting('us0094.p6')::uuid, 'fixar_linha_de_base');
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t26 auxiliar _gravar_linha_de_base pela API', 'recusa 42501', 'gravou');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t26 auxiliar _gravar_linha_de_base pela API', 'recusa 42501', 'recusa ' || SQLSTATE, SQLERRM);
END $$;
RESET ROLE;

-- ════════════ anon ════════════
SELECT set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
SET LOCAL ROLE anon;
DO $$ BEGIN
  PERFORM count(*) FROM public.project_linha_de_base;
  INSERT INTO us0094_ensaio (prova, esperado, resultado) VALUES ('t25 anon lê a linha de base', 'recusa 42501', 'leu');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0094_ensaio (prova, esperado, resultado, detalhe) VALUES ('t25 anon lê a linha de base', 'recusa 42501', 'recusa ' || SQLSTATE, SQLERRM);
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

-- ════════════ rollback: início — supabase/rollback/20261203200000_ativos_e_linha_de_base_rollback.sql ════════════
-- Rollback de 20261203200000: sai a linha de base do projeto sem orçamento (US-0094).
-- A linha de base gravada (pelo concluir planejamento, pelo "Concluir planejamento" de quem já estava em
-- andamento e pela entrada no ar) se perde com as tabelas. A margem da aba Equipe volta a ter baseline
-- só com orçamento: `simulate_allocation_margin_impact` volta ao corpo de produção conferido em
-- 03/12/2026 (pg_get_functiondef), recriada antes de tirar a tabela que ela lê.
-- O Clube de Benefícios volta ao serviço antigo (Ventures) pelo registro em `project_service_link_log`,
-- só se ninguém o mudou depois; o orçamento não mudou na ida e não muda na volta.
-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

CREATE OR REPLACE FUNCTION public.simulate_allocation_margin_impact(p_project_id uuid, p_employee_id uuid, p_months jsonb)
 RETURNS TABLE(custo_estimado numeric, horas_total numeric, custo_hora_medio numeric, margem_atual numeric, margem_simulada numeric, margem_baseline numeric, delta_pp numeric, tol_pp numeric, verdict text, has_baseline boolean, is_non_revenue boolean)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant_id uuid; v_revenue numeric; v_budget_id uuid;
  v_taxes_pct numeric; v_commission_pct numeric; v_tol numeric;
  v_taxes numeric; v_commissions numeric; v_other numeric := 0;
  v_current_labor numeric := 0; v_baseline_labor numeric := 0;
  v_est numeric := 0; v_hours numeric := 0;
  v_has_baseline boolean := false; v_is_non_revenue boolean := false;
  v_margem_atual numeric; v_margem_simulada numeric; v_margem_baseline numeric;
  v_delta numeric; v_verdict text;
BEGIN
  SELECT p.tenant_id, COALESCE(pf.total_value, 0), p.budget_id
  INTO v_tenant_id, v_revenue, v_budget_id
  FROM public.projects p
  LEFT JOIN public.project_financials pf ON pf.project_id = p.id
  WHERE p.id = p_project_id;

  IF v_tenant_id IS NULL THEN RAISE EXCEPTION 'Projeto não encontrado'; END IF;
  IF NOT (public.can_manage_project(auth.uid(), p_project_id)) THEN
    RAISE EXCEPTION 'Sem permissão para simular impacto na margem deste projeto';
  END IF;

  -- Simulação é sobre decidir HOJE se cabe alocar, então lê a versão vigente hoje (PUL-260).
  SELECT fs.taxes_percent, fs.commission_percent, fs.margin_tolerance_pp
  INTO v_taxes_pct, v_commission_pct, v_tol
  FROM public.financial_settings_at(v_tenant_id, CURRENT_DATE) fs;

  v_taxes_pct := COALESCE(v_taxes_pct, 0);
  v_commission_pct := COALESCE(v_commission_pct, 0);
  v_tol := COALESCE(v_tol, 3);

  SELECT
    COALESCE(SUM((m->>'hours')::numeric
      * COALESCE(public.calculate_employee_hourly_cost_for_month(
          v_tenant_id, p_employee_id,
          make_date((m->>'year')::int, (m->>'month')::int, 1)), 0)), 0),
    COALESCE(SUM((m->>'hours')::numeric), 0)
  INTO v_est, v_hours
  FROM jsonb_array_elements(COALESCE(p_months, '[]'::jsonb)) AS m;

  v_is_non_revenue := (v_revenue <= 0);

  IF v_is_non_revenue THEN
    RETURN QUERY SELECT round(v_est, 2), v_hours,
      CASE WHEN v_hours > 0 THEN round(v_est / v_hours, 2) ELSE 0 END,
      NULL::numeric, NULL::numeric, NULL::numeric, NULL::numeric, v_tol,
      NULL::text, false, v_is_non_revenue;
    RETURN;
  END IF;

  SELECT COALESCE(SUM(pc.planned_amount_brl), 0) INTO v_other
  FROM public.project_costs pc
  WHERE pc.project_id = p_project_id AND pc.deleted_at IS NULL;

  SELECT COALESCE(SUM(pra.planned_hours * COALESCE(pra.cost_per_hour,
    public.calculate_employee_hourly_cost_for_month(pra.tenant_id, pra.employee_id, make_date(pra.year, pra.month, 1)), 0)), 0)
  INTO v_current_labor
  FROM public.project_role_allocations_com_custo pra WHERE pra.project_id = p_project_id;

  IF v_budget_id IS NOT NULL THEN
    SELECT COALESCE(SUM(brm.hours * br.hourly_rate), 0) INTO v_baseline_labor
    FROM public.budget_roles br
    JOIN public.budget_role_months brm ON brm.budget_role_id = br.id
    WHERE br.budget_id = v_budget_id;
    v_has_baseline := EXISTS (SELECT 1 FROM public.budget_roles br WHERE br.budget_id = v_budget_id);
  END IF;

  v_taxes := (v_taxes_pct / 100.0) * v_revenue;
  v_commissions := (v_commission_pct / 100.0) * v_revenue;
  v_margem_atual := ((v_revenue - v_taxes - v_commissions - (v_current_labor + v_other)) / v_revenue) * 100;
  v_margem_simulada := ((v_revenue - v_taxes - v_commissions - (v_current_labor + v_other + v_est)) / v_revenue) * 100;

  IF v_has_baseline THEN
    v_margem_baseline := ((v_revenue - v_taxes - v_commissions - (v_baseline_labor + v_other)) / v_revenue) * 100;
    v_delta := v_margem_simulada - v_margem_baseline;
    v_verdict := CASE
      WHEN v_margem_simulada >= v_margem_baseline - v_tol THEN 'fits'
      WHEN v_margem_simulada >= v_margem_baseline - (2 * v_tol) THEN 'tightens'
      ELSE 'breaks' END;
  END IF;

  RETURN QUERY SELECT round(v_est, 2), v_hours,
    CASE WHEN v_hours > 0 THEN round(v_est / v_hours, 2) ELSE 0 END,
    round(v_margem_atual, 2), round(v_margem_simulada, 2),
    round(v_margem_baseline, 2), round(v_delta, 2), v_tol,
    v_verdict, v_has_baseline, v_is_non_revenue;
END;
$function$;

DROP TRIGGER IF EXISTS trg_projects_linha_de_base_ao_concluir_planejamento ON public.projects;
DROP FUNCTION IF EXISTS public.linha_de_base_ao_concluir_planejamento();
DROP FUNCTION IF EXISTS public.fixar_linha_de_base(uuid);
DROP FUNCTION IF EXISTS public._gravar_linha_de_base(uuid, text);
DROP FUNCTION IF EXISTS public.planejamento_completo(uuid);
DROP FUNCTION IF EXISTS public.projeto_sem_orcamento(uuid);

DROP TABLE IF EXISTS public.project_linha_de_base_horas;
DROP TABLE IF EXISTS public.project_linha_de_base;
DROP FUNCTION IF EXISTS public.linha_de_base_nao_muda();

UPDATE public.projects p
   SET service_line = l.old_value
  FROM public.project_service_link_log l
 WHERE l.project_id = p.id
   AND l.reason LIKE 'US-0094:%'
   AND p.id = 'd3233484-ab68-443c-a447-86e2d1b146d6'
   AND p.service_line = '441110d5-3823-4627-b56d-ed3cb189db0a';
DELETE FROM public.project_service_link_log
 WHERE project_id = 'd3233484-ab68-443c-a447-86e2d1b146d6' AND reason LIKE 'US-0094:%';
-- ════════════ rollback: fim ════════════

INSERT INTO us0094_ensaio (prova, esperado, resultado)
SELECT 't27 o rollback tira tudo; a margem volta ao corpo de produção; o Clube volta', 'nada da US-0094',
       CASE WHEN to_regclass('public.project_linha_de_base') IS NULL AND to_regclass('public.project_linha_de_base_horas') IS NULL
                 AND to_regproc('public.fixar_linha_de_base') IS NULL AND to_regproc('public._gravar_linha_de_base') IS NULL
                 AND to_regproc('public.projeto_sem_orcamento') IS NULL AND to_regproc('public.planejamento_completo') IS NULL
                 AND to_regproc('public.linha_de_base_ao_concluir_planejamento') IS NULL AND to_regproc('public.linha_de_base_nao_muda') IS NULL
                 AND pg_get_functiondef('public.simulate_allocation_margin_impact(uuid, uuid, jsonb)'::regprocedure) = pg_temp.us0094_antes('margem_def')
                 AND (SELECT service_line FROM public.projects WHERE id::text = current_setting('us0094.clube')) IS NOT DISTINCT FROM pg_temp.us0094_antes('clube_servico')
                 AND NOT EXISTS (SELECT 1 FROM public.project_service_link_log WHERE reason LIKE 'US-0094:%')
            THEN 'nada da US-0094' ELSE 'SOBROU' END;

-- ---------- resultado (único SELECT final) ----------
SELECT ordem, CASE WHEN resultado = esperado THEN 'ok' ELSE 'FALHOU' END AS situacao,
       prova, esperado, resultado, detalhe
  FROM us0094_ensaio ORDER BY ordem;
