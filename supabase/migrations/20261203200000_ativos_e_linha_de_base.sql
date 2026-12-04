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
