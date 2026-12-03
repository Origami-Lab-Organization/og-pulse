-- US-0086 (cenário 4, parte 1 de 2: EXPANDIR) — o custo/hora ganha uma porta própria, só para quem
-- já o lê hoje. Nada é removido aqui: o front de hoje continua lendo as tabelas como sempre.
--
-- POR QUÊ. A decisão de 02/12/2026 (Victor) é que o membro não lê custo/hora de ninguém, nem o
-- próprio (revê a PUL-164, 20260817250000, que deixava a própria linha legível). A RLS é por linha:
-- o membro PRECISA ler e gravar as próprias linhas de `project_timesheets` (o upsert do timesheet
-- confere a policy de SELECT na linha existente), então a linha não pode sair do alcance dele. O que
-- sai é a COLUNA: na migration seguinte (20261203122000) o SELECT das colunas de custo é revogado
-- de `authenticated`. Antes disso, quem lê custo hoje precisa de outro caminho — estas views.
-- Decisão e alternativas: ADR-0059.
--
-- AS VIEWS. Espelham a tabela inteira (mesmas colunas, custo incluído), com o dono da migration
-- como dono (`security_invoker` desligado: lê a coluna que `authenticated` deixará de ler) e o
-- filtro de quem pode no próprio WHERE, com o MESMO predicado da policy de hoje, menos o ramo
-- "a própria linha":
--   project_timesheets_com_custo        → financeiro:ler no tenant do projeto
--   project_member_months_com_custo     → financeiro:ler no tenant do projeto
--   project_role_allocations_com_custo  → alocacao:ler no tenant
--   project_members_com_custo           → financeiro:ler no tenant do projeto ou can_manage_project
--                                         (hourly_rate é o custo/hora do papel, copiado do orçamento;
--                                         hoje a tabela inteira é legível pela empresa)
-- O predicado de capacidade é avaliado por projeto/tenant (subconsulta em conjunto), não por linha
-- (ADR-0046). `security_barrier` impede que filtro do cliente rode antes do da view.
--
-- simulate_allocation_margin_impact (INVOKER) lia `pra.cost_per_hour` direto da tabela; depois da
-- revogação isso falharia para todo mundo. Passa a ler da view — mesmo conjunto de linhas para
-- quem tem alocacao:ler, que é quem simula (GP).
--
-- COMPATÍVEL COM O FRONT EM PRODUÇÃO: só acrescenta (4 views) e troca a fonte de uma função sem
-- mudar o resultado para quem a usa.
--
-- Rollback: supabase/rollback/20261203121000_custo_hora_por_views_rollback.sql

CREATE OR REPLACE VIEW public.project_timesheets_com_custo
WITH (security_barrier = true) AS
SELECT t.*
  FROM public.project_timesheets t
 WHERE t.project_id IN (
   SELECT p.id FROM public.projects p
    WHERE public.has_capability(auth.uid(), p.tenant_id, 'financeiro:ler')
 );

CREATE OR REPLACE VIEW public.project_member_months_com_custo
WITH (security_barrier = true) AS
SELECT mm.*
  FROM public.project_member_months mm
 WHERE mm.project_member_id IN (
   SELECT pm.id
     FROM public.project_members pm
     JOIN public.projects p ON p.id = pm.project_id
    WHERE public.has_capability(auth.uid(), p.tenant_id, 'financeiro:ler')
 );

CREATE OR REPLACE VIEW public.project_role_allocations_com_custo
WITH (security_barrier = true) AS
SELECT a.*
  FROM public.project_role_allocations a
 WHERE a.tenant_id IN (
   SELECT t.id FROM public.tenants t
    WHERE public.has_capability(auth.uid(), t.id, 'alocacao:ler')
 );

CREATE OR REPLACE VIEW public.project_members_com_custo
WITH (security_barrier = true) AS
SELECT pm.*
  FROM public.project_members pm
 WHERE pm.project_id IN (
   SELECT p.id FROM public.projects p
    WHERE public.has_capability(auth.uid(), p.tenant_id, 'financeiro:ler')
       OR public.can_manage_project(auth.uid(), p.id)
 );

COMMENT ON VIEW public.project_timesheets_com_custo IS
  'Lançamentos com cost_per_hour, só para financeiro:ler (US-0086, ADR-0059). A tabela não entrega o custo a authenticated.';
COMMENT ON VIEW public.project_member_months_com_custo IS
  'Planejado legado com cost_per_hour, só para financeiro:ler (US-0086, ADR-0059).';
COMMENT ON VIEW public.project_role_allocations_com_custo IS
  'Alocações com cost_per_hour, só para alocacao:ler (o predicado de leitura do tenant de hoje; US-0086, ADR-0059).';
COMMENT ON VIEW public.project_members_com_custo IS
  'Vínculos com hourly_rate (custo/hora do papel), só para financeiro:ler ou quem gere o projeto (US-0086, ADR-0059).';

REVOKE ALL ON public.project_timesheets_com_custo, public.project_member_months_com_custo,
  public.project_role_allocations_com_custo, public.project_members_com_custo FROM PUBLIC, anon;
GRANT SELECT ON public.project_timesheets_com_custo, public.project_member_months_com_custo,
  public.project_role_allocations_com_custo, public.project_members_com_custo TO authenticated;

-- simulate_allocation_margin_impact: o corpo é o de 20260917140000, byte a byte, menos a fonte do
-- custo da mão de obra atual (tabela → view).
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

-- O PostgREST relê o schema (views novas e privilégios por coluna).
NOTIFY pgrst, 'reload schema';
