-- CONTRAÇÃO da US-0095, passo 1 de 2 (04/12/2026) — ninguém mais lê nem grava `projects.status`.
--
-- POR QUE EM DOIS PASSOS (expandir/contrair, ADR-0026 e ai-review-checklist). A migration roda dentro do
-- build da Vercel, ANTES de o front novo ser publicado: durante o build e em toda aba aberta, o front de
-- produção de hoje conversa com o schema novo. Inventário de 04/12/2026 (main em 67ec2740, produção na
-- 20261204110500):
--   - o front de hoje PEDE `status` em todo select de `projects` (`COLUNAS_DO_PROJETO` e a lista da visão
--     do membro): apagar a coluna daria 42703 em toda tela de projeto durante a janela do deploy;
--   - a Edge Function publicada `empresas-receita` lê `status`, e a `seed-demo-tenant` grava;
--   - no banco, leem ou gravam o status: o gatilho de ponte, `validate_project_completion` (grava
--     'completed'), `_ganho_insere_projeto` (grava 'planning'), `exigir_financeiro_para_concluir_planejamento`,
--     `avisar_parcelas_da_conta`, `internal_products_overview`, `carteira_de_clientes` e as quatro que
--     cortam o cancelado (`get_allocation_employee_detail`, `get_allocation_employee_month_summary_unguarded`,
--     `get_allocation_type_kpis`, `project_hours_by_person_unguarded`), pelas auxiliares
--     `fracao_do_mes_ate_o_cancelamento(status, ...)` e `lancamento_conta_no_cancelado(status, ...)`;
--   - o gatilho `validar_data_do_cancelamento` dispara em `UPDATE OF status`, e o CHECK
--     `projects_status_segue_a_situacao` depende da coluna. Nenhuma view nem policy usa a coluna.
-- Então: ESTE passo tira as leituras e escritas (front, MCP, Edge Functions e as funções do banco) e deixa
-- a coluna, o enum, o CHECK e a ponte; o PASSO 2 (migration seguinte, depois deste no ar e das Edge
-- Functions republicadas) apaga a coluna, o enum, o CHECK, a ponte e as auxiliares antigas.
--
-- O QUE MUDA
--   1. A proteção da marca Cancelado sai da ponte para um gatilho próprio, sem o status:
--      `cancelado_guarda_a_marca` — só quem tem `projeto:reabrir` tira a marca (UPDATE direto inclusive) e
--      quem cancelou é a pessoa logada. A ponte (`status_segue_a_situacao`) fica só calculando o status
--      (e traduzindo o "Marcar como cancelado" do front de antes da US-0095) até o passo 2.
--   2. `fracao_do_mes_ate_o_cancelamento(cancelled_at, ano, mês)` e `lancamento_conta_no_cancelado(cancelled_at,
--      data)`: o corte do cancelado pela marca. As versões com o status ficam, sem chamador, até o passo 2.
--   3. As quatro funções do corte passam a chamar as novas (recriadas da produção; só o corte muda).
--   4. `validate_project_completion` não grava mais 'completed' (a ponte calcula) e olha a marca;
--      `exigir_financeiro_para_concluir_planejamento` e `avisar_parcelas_da_conta` olham a marca;
--      `_ganho_insere_projeto` não grava o status (o padrão e a ponte cuidam até o passo 2).
--   5. `internal_products_overview` e `carteira_de_clientes` deixam de devolver `status`/`projeto_status`
--      (mudar o retorno exige DROP). O front de hoje não lê o primeiro e só cai no segundo quando falta a
--      fase, que a carteira sempre manda (ensaio f2). A carteira ganha `assert_tenant_access`.
--   6. `cancelar_projeto`: só o comentário (a pessoa vem do gatilho novo).
--   Funções definer recriadas: `search_path = ''`, capacidade conferida dentro, sem anon/PUBLIC.
--
-- Rollback: supabase/rollback/20261204120000_situacao_unica_sem_ler_o_status_rollback.sql
-- Ensaio:   supabase/tests/contracao-us-0095.sql
-- Passo 2:  .harness/docs/contracao-us-0095-passo-2/migration.sql (NÃO está em supabase/migrations: entra num PR seguinte)

-- 1. A marca Cancelado ganha gatilho próprio -----------------------------------------------------------

CREATE OR REPLACE FUNCTION public.cancelado_guarda_a_marca()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_entrou boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    -- Só o admin desfaz o cancelamento, também por UPDATE direto.
    IF OLD.cancelled_at IS NOT NULL AND NEW.cancelled_at IS NULL AND auth.uid() IS NOT NULL
       AND NOT public.has_capability(auth.uid(), NEW.tenant_id, 'projeto:reabrir') THEN
      RAISE EXCEPTION 'Só o admin desfaz o cancelamento.' USING ERRCODE = 'PU001';
    END IF;
    v_entrou := NEW.cancelled_at IS NOT NULL AND OLD.cancelled_at IS NULL;
  ELSE
    v_entrou := NEW.cancelled_at IS NOT NULL;
  END IF;

  -- Quem cancelou é a pessoa: a logada; sem login (rotina), a que veio, pelo id ou pelo login.
  IF v_entrou THEN
    NEW.cancelled_by := coalesce(
      public.employee_id_for(auth.uid(), NEW.tenant_id),
      (SELECT e.id FROM public.employees e
        WHERE e.tenant_id = NEW.tenant_id AND NEW.cancelled_by IN (e.id, e.auth_id)
        ORDER BY (e.id = NEW.cancelled_by) DESC
        LIMIT 1));
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.cancelado_guarda_a_marca() IS
  'US-0095: só projeto:reabrir tira a marca Cancelado (cancelled_at), também por UPDATE direto; quem cancelou é a pessoa (employees.id).';

REVOKE ALL ON FUNCTION public.cancelado_guarda_a_marca() FROM PUBLIC, anon, authenticated;

-- BEFORE ROW dispara em ordem alfabética: depois da ponte `a_status_segue_a_situacao` (que, até o passo 2,
-- ainda transforma o cancelamento do front de antes da US-0095 em marca) e antes de todos os outros.
DROP TRIGGER IF EXISTS cancelado_guarda_a_marca ON public.projects;
CREATE TRIGGER cancelado_guarda_a_marca
BEFORE INSERT OR UPDATE ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.cancelado_guarda_a_marca();

-- A ponte fica só calculando o status, até o passo 2 apagar a coluna.
CREATE OR REPLACE FUNCTION public.status_segue_a_situacao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Front de antes da US-0095: "Marcar como cancelado" gravava status `cancelled` e a fase Concluído. Vira a
  -- marca, e a fase em que o projeto estava fica.
  IF TG_OP = 'UPDATE' AND NEW.status = 'cancelled' AND OLD.cancelled_at IS NULL THEN
    NEW.cancelled_at := coalesce(NEW.cancelled_at, now());
    NEW.portfolio_stage := OLD.portfolio_stage;
  ELSIF TG_OP = 'INSERT' AND NEW.status = 'cancelled' THEN
    NEW.cancelled_at := coalesce(NEW.cancelled_at, now());
  END IF;

  NEW.status := (CASE
    WHEN NEW.cancelled_at IS NOT NULL THEN 'cancelled'
    WHEN NEW.portfolio_stage = 'planning' THEN 'planning'
    WHEN NEW.portfolio_stage = 'completed' THEN 'completed'
    ELSE 'active'
  END)::public.project_status;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.status_segue_a_situacao() IS
  'US-0095: o status é calculado da fase e da marca Cancelado; ninguém o lê. Sai no passo 2 da contração, com a coluna.';

REVOKE ALL ON FUNCTION public.status_segue_a_situacao() FROM PUBLIC, anon, authenticated;

-- 2. O corte do cancelado pela marca -----------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fracao_do_mes_ate_o_cancelamento(p_cancelled_at timestamptz, p_ano integer, p_mes integer)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_cancelled_at IS NULL THEN 1::numeric
    WHEN make_date(p_ano, p_mes, 1) > (p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date THEN 0::numeric
    WHEN make_date(p_ano, p_mes, 1) < date_trunc('month', p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date THEN 1::numeric
    ELSE extract(day FROM p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::numeric
       / extract(day FROM date_trunc('month', p_cancelled_at AT TIME ZONE 'America/Sao_Paulo') + interval '1 month - 1 day')::numeric
  END
$$;

COMMENT ON FUNCTION public.fracao_do_mes_ate_o_cancelamento(timestamptz, integer, integer) IS
  'US-0088/US-0095: quanto do mês conta no projeto cancelado (a marca): 1 sem a marca; o mês do cancelamento na proporção dos dias; depois, 0.';

REVOKE ALL ON FUNCTION public.fracao_do_mes_ate_o_cancelamento(timestamptz, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fracao_do_mes_ate_o_cancelamento(timestamptz, integer, integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.lancamento_conta_no_cancelado(p_cancelled_at timestamptz, p_data date)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT p_cancelled_at IS NULL
      OR p_data IS NULL
      OR p_data <= (p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date
$$;

COMMENT ON FUNCTION public.lancamento_conta_no_cancelado(timestamptz, date) IS
  'US-0088/US-0095: a hora lançada conta no projeto cancelado (a marca) só até o dia do cancelamento, em São Paulo.';

REVOKE ALL ON FUNCTION public.lancamento_conta_no_cancelado(timestamptz, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lancamento_conta_no_cancelado(timestamptz, date) TO authenticated, service_role;

-- 3. As funções do corte chamam as novas (recriadas de pg_get_functiondef de 04/12/2026) ---------------------

CREATE OR REPLACE FUNCTION public.get_allocation_employee_detail(p_tenant_id uuid, p_year integer, p_employee_id uuid, p_manager_id uuid DEFAULT NULL::uuid, p_project_id uuid DEFAULT NULL::uuid, p_team_key text DEFAULT NULL::text)
 RETURNS TABLE(item_type text, item_id uuid, project_id uuid, project_member_id uuid, allocation_id uuid, title text, subtitle text, client_name text, manager_id uuid, manager_name text, team_key text, team_label text, project_start_date date, project_end_date date, duration_months integer, is_continuous boolean, month integer, planned_hours numeric, actual_hours numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH project_scope AS (
  SELECT
    p.id,
    p.name,
    p.start_date,
    p.end_date,
    p.duration_months,
    p.is_continuous,
    p.manager_id,
    manager.nome AS manager_name,
    COALESCE(c.company_name, 'Sem cliente') AS client_name,
    COALESCE(p.service_line, '__sem_time__') AS team_key,
    COALESCE(s.name, p.service_line, 'Sem linha de serviço') AS team_label,
    -- US-0088/US-0095: a marca (data do cancelamento), para o corte.
    p.cancelled_at
  FROM public.projects p
  LEFT JOIN public.employees manager ON manager.id = p.manager_id
  LEFT JOIN public.clients c ON c.id = p.client_id
  LEFT JOIN public.services s
    ON p.service_line ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   AND s.id::text = p.service_line
  WHERE p.tenant_id = p_tenant_id
    AND (p_manager_id IS NULL OR p.manager_id = p_manager_id)
    AND (p_project_id IS NULL OR p.id = p_project_id)
    AND (p_team_key IS NULL OR COALESCE(p.service_line, '__sem_time__') = p_team_key)
),
legacy_project_members_for_employee AS (
  SELECT DISTINCT ON (pm.project_id)
    pm.id AS project_member_id,
    pm.project_id
  FROM public.project_members pm
  JOIN project_scope ps ON ps.id = pm.project_id
  WHERE pm.employee_id = p_employee_id
  ORDER BY pm.project_id, pm.id
),
project_role_planned AS (
  SELECT
    'project'::text AS item_type,
    pra.project_id AS item_id,
    pra.project_id,
    lpm.project_member_id,
    pra.id AS allocation_id,
    ps.name AS title,
    CONCAT(COALESCE(ps.manager_name, 'Sem gerente'), ' · ', ps.team_label) AS subtitle,
    ps.client_name,
    ps.manager_id,
    ps.manager_name,
    ps.team_key,
    ps.team_label,
    ps.start_date AS project_start_date,
    ps.end_date AS project_end_date,
    ps.duration_months,
    ps.is_continuous,
    pra.month::integer AS month,
    -- US-0088: do cancelado, o mês do cancelamento na proporção dos dias e os seguintes, nada.
    (COALESCE(pra.planned_hours, 0)
      * public.fracao_do_mes_ate_o_cancelamento(ps.cancelled_at, pra.year, pra.month))::numeric AS planned_hours,
    0::numeric AS actual_hours
  FROM public.project_role_allocations pra
  JOIN project_scope ps ON ps.id = pra.project_id
  LEFT JOIN legacy_project_members_for_employee lpm ON lpm.project_id = pra.project_id
  WHERE pra.employee_id = p_employee_id
    AND pra.year = p_year
),
project_actual AS (
  SELECT
    'project'::text AS item_type,
    ps.id AS item_id,
    ps.id AS project_id,
    pm.id AS project_member_id,
    pra.id AS allocation_id,
    ps.name AS title,
    CONCAT(COALESCE(ps.manager_name, 'Sem gerente'), ' · ', ps.team_label) AS subtitle,
    ps.client_name,
    ps.manager_id,
    ps.manager_name,
    ps.team_key,
    ps.team_label,
    ps.start_date AS project_start_date,
    ps.end_date AS project_end_date,
    ps.duration_months,
    ps.is_continuous,
    EXTRACT(MONTH FROM pt.work_date)::integer AS month,
    0::numeric AS planned_hours,
    SUM(COALESCE(pt.hours, 0))::numeric AS actual_hours
  FROM public.project_timesheets pt
  JOIN public.project_members pm ON pm.id = pt.project_member_id
  JOIN project_scope ps ON ps.id = pm.project_id
  LEFT JOIN public.project_role_allocations pra
    ON pra.project_id = pm.project_id
   AND pra.employee_id = pm.employee_id
   AND pra.year = p_year
   AND pra.month = EXTRACT(MONTH FROM pt.work_date)::integer
  WHERE pm.employee_id = p_employee_id
    AND pt.work_date >= make_date(p_year, 1, 1)
    AND pt.work_date < make_date(p_year + 1, 1, 1)
    -- US-0088: do cancelado, só a hora lançada até o cancelamento.
    AND public.lancamento_conta_no_cancelado(ps.cancelled_at, pt.work_date)
  GROUP BY ps.id, pm.id, pra.id, ps.name, ps.manager_name, ps.team_label,
    ps.client_name, ps.manager_id, ps.team_key, ps.start_date, ps.end_date, ps.duration_months,
    ps.is_continuous, EXTRACT(MONTH FROM pt.work_date)::integer
),
activity_planned AS (
  SELECT
    'internal_activity'::text AS item_type,
    aem.activity_type_id AS item_id,
    NULL::uuid AS project_id,
    NULL::uuid AS project_member_id,
    NULL::uuid AS allocation_id,
    at.name AS title,
    'Atividade interna'::text AS subtitle,
    NULL::text AS client_name,
    NULL::uuid AS manager_id,
    NULL::text AS manager_name,
    'internal_activity'::text AS team_key,
    'Atividade interna'::text AS team_label,
    NULL::date AS project_start_date,
    NULL::date AS project_end_date,
    NULL::integer AS duration_months,
    NULL::boolean AS is_continuous,
    aem.month::integer AS month,
    SUM(COALESCE(aem.hours, 0))::numeric AS planned_hours,
    0::numeric AS actual_hours
  FROM public.activity_employee_months aem
  JOIN public.activity_types at ON at.id = aem.activity_type_id
  WHERE aem.tenant_id = p_tenant_id
    AND aem.employee_id = p_employee_id
    AND aem.year = p_year
  GROUP BY aem.activity_type_id, at.name, aem.month
),
activity_actual AS (
  SELECT
    'internal_activity'::text AS item_type,
    ats.activity_type_id AS item_id,
    NULL::uuid AS project_id,
    NULL::uuid AS project_member_id,
    NULL::uuid AS allocation_id,
    at.name AS title,
    'Atividade interna'::text AS subtitle,
    NULL::text AS client_name,
    NULL::uuid AS manager_id,
    NULL::text AS manager_name,
    'internal_activity'::text AS team_key,
    'Atividade interna'::text AS team_label,
    NULL::date AS project_start_date,
    NULL::date AS project_end_date,
    NULL::integer AS duration_months,
    NULL::boolean AS is_continuous,
    EXTRACT(MONTH FROM ats.work_date)::integer AS month,
    0::numeric AS planned_hours,
    SUM(COALESCE(ats.hours, 0))::numeric AS actual_hours
  FROM public.activity_timesheets ats
  JOIN public.activity_types at ON at.id = ats.activity_type_id
  WHERE ats.tenant_id = p_tenant_id
    AND ats.employee_id = p_employee_id
    AND ats.work_date >= make_date(p_year, 1, 1)
    AND ats.work_date < make_date(p_year + 1, 1, 1)
  GROUP BY ats.activity_type_id, at.name, EXTRACT(MONTH FROM ats.work_date)::integer
),
combined AS (
  SELECT * FROM project_role_planned
  UNION ALL SELECT * FROM project_actual
  UNION ALL SELECT * FROM activity_planned
  UNION ALL SELECT * FROM activity_actual
)
SELECT
  c.item_type,
  c.item_id,
  c.project_id,
  (array_agg(c.project_member_id) FILTER (WHERE c.project_member_id IS NOT NULL))[1] AS project_member_id,
  (array_agg(c.allocation_id) FILTER (WHERE c.allocation_id IS NOT NULL))[1] AS allocation_id,
  c.title,
  c.subtitle,
  c.client_name,
  c.manager_id,
  c.manager_name,
  c.team_key,
  c.team_label,
  c.project_start_date,
  c.project_end_date,
  c.duration_months,
  c.is_continuous,
  c.month,
  SUM(c.planned_hours)::numeric AS planned_hours,
  SUM(c.actual_hours)::numeric AS actual_hours
FROM combined c
WHERE c.month BETWEEN 1 AND 12
GROUP BY c.item_type, c.item_id, c.project_id, c.title, c.subtitle, c.client_name,
  c.manager_id, c.manager_name, c.team_key, c.team_label, c.project_start_date,
  c.project_end_date, c.duration_months, c.is_continuous, c.month
ORDER BY c.item_type DESC, c.title, c.month;
$function$;

REVOKE ALL ON FUNCTION public.get_allocation_employee_detail(uuid, integer, uuid, uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_allocation_employee_detail(uuid, integer, uuid, uuid, uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_allocation_employee_month_summary_unguarded(p_tenant_id uuid, p_year integer, p_manager_id uuid DEFAULT NULL::uuid, p_project_id uuid DEFAULT NULL::uuid, p_team_key text DEFAULT NULL::text)
 RETURNS TABLE(employee_id uuid, employee_name text, cargo text, jornada_diaria numeric, status text, hire_date date, termination_date date, month integer, planned_hours numeric, actual_hours numeric, capacity_hours numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH months AS (
  SELECT generate_series(1, 12)::integer AS month
),
project_scope AS (
  -- US-0088/US-0095: a marca (data do cancelamento), para o corte.
  SELECT p.id, p.cancelled_at
  FROM public.projects p
  WHERE p.tenant_id = p_tenant_id
    AND (p_manager_id IS NULL OR p.manager_id = p_manager_id)
    AND (p_project_id IS NULL OR p.id = p_project_id)
    AND (p_team_key IS NULL OR COALESCE(p.service_line, '__sem_time__') = p_team_key)
),
scoped_project_employees AS (
  SELECT DISTINCT pra.employee_id
  FROM public.project_role_allocations pra
  JOIN project_scope ps ON ps.id = pra.project_id
  UNION
  SELECT DISTINCT pm.employee_id
  FROM public.project_members pm
  JOIN project_scope ps ON ps.id = pm.project_id
  WHERE pm.employee_id IS NOT NULL
),
employee_scope AS (
  SELECT e.id
  FROM public.employees e
  WHERE e.tenant_id = p_tenant_id
    AND e.aloca_em_projetos = true
    AND (
      (p_manager_id IS NULL AND p_project_id IS NULL AND p_team_key IS NULL)
      OR EXISTS (
        SELECT 1 FROM scoped_project_employees spe WHERE spe.employee_id = e.id
      )
    )
),
project_planned AS (
  SELECT
    pra.employee_id,
    pra.month::integer AS month,
    -- US-0088: do cancelado, o mês do cancelamento na proporção dos dias e os seguintes, nada.
    SUM(COALESCE(pra.planned_hours, 0)
      * public.fracao_do_mes_ate_o_cancelamento(ps.cancelled_at, pra.year, pra.month))::numeric AS planned_hours,
    0::numeric AS actual_hours
  FROM public.project_role_allocations pra
  JOIN project_scope ps ON ps.id = pra.project_id
  WHERE pra.year = p_year
  GROUP BY pra.employee_id, pra.month
),
project_actual AS (
  SELECT
    pm.employee_id,
    EXTRACT(MONTH FROM pt.work_date)::integer AS month,
    0::numeric AS planned_hours,
    SUM(COALESCE(pt.hours, 0))::numeric AS actual_hours
  FROM public.project_timesheets pt
  JOIN public.project_members pm ON pm.id = pt.project_member_id
  JOIN public.projects p ON p.id = pm.project_id
  JOIN project_scope ps ON ps.id = p.id
  WHERE pm.employee_id IS NOT NULL
    AND pt.work_date >= make_date(p_year, 1, 1)
    AND pt.work_date < make_date(p_year + 1, 1, 1)
    -- US-0088: do cancelado, só a hora lançada até o cancelamento.
    AND public.lancamento_conta_no_cancelado(ps.cancelled_at, pt.work_date)
  GROUP BY pm.employee_id, EXTRACT(MONTH FROM pt.work_date)::integer
),
activity_planned AS (
  SELECT
    aem.employee_id,
    aem.month::integer AS month,
    SUM(COALESCE(aem.hours, 0))::numeric AS planned_hours,
    0::numeric AS actual_hours
  FROM public.activity_employee_months aem
  WHERE aem.tenant_id = p_tenant_id
    AND aem.year = p_year
    AND (
      (p_manager_id IS NULL AND p_project_id IS NULL AND p_team_key IS NULL)
      OR EXISTS (
        SELECT 1 FROM scoped_project_employees spe WHERE spe.employee_id = aem.employee_id
      )
    )
  GROUP BY aem.employee_id, aem.month
),
activity_actual AS (
  SELECT
    ats.employee_id,
    EXTRACT(MONTH FROM ats.work_date)::integer AS month,
    0::numeric AS planned_hours,
    SUM(COALESCE(ats.hours, 0))::numeric AS actual_hours
  FROM public.activity_timesheets ats
  WHERE ats.tenant_id = p_tenant_id
    AND ats.work_date >= make_date(p_year, 1, 1)
    AND ats.work_date < make_date(p_year + 1, 1, 1)
    AND (
      (p_manager_id IS NULL AND p_project_id IS NULL AND p_team_key IS NULL)
      OR EXISTS (
        SELECT 1 FROM scoped_project_employees spe WHERE spe.employee_id = ats.employee_id
      )
    )
  GROUP BY ats.employee_id, EXTRACT(MONTH FROM ats.work_date)::integer
),
combined AS (
  SELECT * FROM project_planned
  UNION ALL SELECT * FROM project_actual
  UNION ALL SELECT * FROM activity_planned
  UNION ALL SELECT * FROM activity_actual
),
combined_by_employee_month AS (
  SELECT
    c.employee_id,
    c.month,
    SUM(c.planned_hours)::numeric AS planned_hours,
    SUM(c.actual_hours)::numeric AS actual_hours
  FROM combined c
  GROUP BY c.employee_id, c.month
)
SELECT
  e.id AS employee_id,
  e.nome AS employee_name,
  e.cargo,
  COALESCE(
    (
      SELECT ev.jornada_diaria
      FROM public.employee_versions ev
      WHERE ev.employee_id = e.id
        AND ev.effective_from <= make_date(p_year, m.month, 1)
        AND (ev.effective_until IS NULL OR ev.effective_until > make_date(p_year, m.month, 1))
      ORDER BY ev.effective_from DESC
      LIMIT 1
    ),
    (
      SELECT ev.jornada_diaria
      FROM public.employee_versions ev
      WHERE ev.employee_id = e.id
      ORDER BY ev.effective_from ASC
      LIMIT 1
    ),
    e.jornada_diaria
  )::numeric AS jornada_diaria,
  e.status,
  e.data_admissao AS hire_date,
  et.termination_date,
  m.month,
  COALESCE(cbem.planned_hours, 0)::numeric AS planned_hours,
  COALESCE(cbem.actual_hours, 0)::numeric AS actual_hours,
  public.calculate_employee_capacity_hours(
    p_tenant_id,
    e.id,
    make_date(p_year, m.month, 1),
    (make_date(p_year, m.month, 1) + interval '1 month - 1 day')::date
  )::numeric AS capacity_hours
FROM employee_scope es
JOIN public.employees e ON e.id = es.id
CROSS JOIN months m
LEFT JOIN public.employee_terminations et ON et.id = e.termination_id
LEFT JOIN combined_by_employee_month cbem ON cbem.employee_id = e.id AND cbem.month = m.month
WHERE e.tenant_id = p_tenant_id
  -- Quem saiu não ocupa capacidade depois de sair. A pessoa continua nos meses em que
  -- trabalhou (o histórico é real) e some do mês seguinte ao desligamento em diante.
  -- Sem isto, quem foi desligado aparecia com capacidade 0 e planejado cheio, exibido
  -- como "estourou" — quando o certo é ela nem estar na lista daquele mês.
  AND (et.termination_date IS NULL OR et.termination_date >= make_date(p_year, m.month, 1))
  -- Desligado sem data registrada é lacuna de cadastro: fora da lista, não em todo mês.
  AND NOT (e.status = 'desligado' AND et.termination_date IS NULL)
ORDER BY e.nome, m.month;
$function$;

REVOKE ALL ON FUNCTION public.get_allocation_employee_month_summary_unguarded(uuid, integer, uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_allocation_employee_month_summary_unguarded(uuid, integer, uuid, uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_allocation_type_kpis(p_tenant_id uuid, p_year integer, p_current_month integer, p_week_cutoff_date date, p_ytd_cutoff_date date, p_manager_id uuid DEFAULT NULL::uuid, p_project_id uuid DEFAULT NULL::uuid, p_team_key text DEFAULT NULL::text)
 RETURNS TABLE(project_planned_annual numeric, project_actual_annual numeric, activity_planned_annual numeric, activity_actual_annual numeric, project_planned_ytd numeric, project_actual_ytd numeric, activity_planned_ytd numeric, activity_actual_ytd numeric, project_planned_month numeric, project_actual_month numeric, activity_planned_month numeric, activity_actual_month numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH project_scope AS (
  SELECT p.id
  FROM public.projects p
  WHERE p.tenant_id = p_tenant_id
    AND (p_manager_id IS NULL OR p.manager_id = p_manager_id)
    AND (p_project_id IS NULL OR p.id = p_project_id)
    AND (p_team_key IS NULL OR COALESCE(p.service_line, '__sem_time__') = p_team_key)
),
-- US-0088: o planejado por mês do calendário, já na fração que conta do cancelado.
proj_planned_by_month AS (
  SELECT
    EXTRACT(YEAR FROM m.mes)::integer AS ano,
    EXTRACT(MONTH FROM m.mes)::integer AS mes,
    pmm.hours * public.fracao_do_mes_ate_o_cancelamento(
      p.cancelled_at, EXTRACT(YEAR FROM m.mes)::integer, EXTRACT(MONTH FROM m.mes)::integer
    ) AS hours
  FROM public.project_member_months pmm
  JOIN public.project_members pm ON pm.id = pmm.project_member_id
  JOIN public.projects p ON p.id = pm.project_id
  JOIN project_scope ps ON ps.id = p.id
  CROSS JOIN LATERAL (
    SELECT (date_trunc('month', p.start_date)::date + ((pmm.month_number - 1) * interval '1 month')) AS mes
  ) m
  WHERE pm.employee_id IS NOT NULL
),
-- US-0088: do cancelado, só a hora lançada até o cancelamento.
proj_actual_rows AS (
  SELECT pt.work_date, pt.hours
  FROM public.project_timesheets pt
  JOIN public.project_members pm ON pm.id = pt.project_member_id
  JOIN public.projects p ON p.id = pm.project_id
  JOIN project_scope ps ON ps.id = p.id
  WHERE pm.employee_id IS NOT NULL
    AND public.lancamento_conta_no_cancelado(p.cancelled_at, pt.work_date)
),
proj_planned_annual AS (
  SELECT COALESCE(SUM(pp.hours), 0)::numeric AS hours
  FROM proj_planned_by_month pp
  WHERE pp.ano = p_year
),
proj_actual_annual AS (
  SELECT COALESCE(SUM(pa.hours), 0)::numeric AS hours
  FROM proj_actual_rows pa
  WHERE pa.work_date >= make_date(p_year, 1, 1)
    AND pa.work_date < make_date(p_year + 1, 1, 1)
),
act_planned_annual AS (
  SELECT COALESCE(SUM(aem.hours), 0)::numeric AS hours
  FROM public.activity_employee_months aem
  WHERE aem.tenant_id = p_tenant_id
    AND aem.year = p_year
    AND (
      p_manager_id IS NULL AND p_project_id IS NULL AND p_team_key IS NULL
      OR EXISTS (
        SELECT 1 FROM public.project_members pm2 JOIN project_scope ps2 ON ps2.id = pm2.project_id
        WHERE pm2.employee_id = aem.employee_id
      )
    )
),
act_actual_annual AS (
  SELECT COALESCE(SUM(ats.hours), 0)::numeric AS hours
  FROM public.activity_timesheets ats
  WHERE ats.tenant_id = p_tenant_id
    AND ats.work_date >= make_date(p_year, 1, 1)
    AND ats.work_date < make_date(p_year + 1, 1, 1)
    AND (
      p_manager_id IS NULL AND p_project_id IS NULL AND p_team_key IS NULL
      OR EXISTS (
        SELECT 1 FROM public.project_members pm2 JOIN project_scope ps2 ON ps2.id = pm2.project_id
        WHERE pm2.employee_id = ats.employee_id
      )
    )
),
proj_planned_ytd AS (
  SELECT COALESCE(SUM(pp.hours), 0)::numeric AS hours
  FROM proj_planned_by_month pp
  WHERE pp.ano = p_year
    AND pp.mes <= EXTRACT(MONTH FROM p_ytd_cutoff_date)::integer
),
proj_actual_ytd AS (
  SELECT COALESCE(SUM(pa.hours), 0)::numeric AS hours
  FROM proj_actual_rows pa
  WHERE pa.work_date >= make_date(p_year, 1, 1)
    AND pa.work_date <= p_ytd_cutoff_date
),
act_planned_ytd AS (
  SELECT COALESCE(SUM(aem.hours), 0)::numeric AS hours
  FROM public.activity_employee_months aem
  WHERE aem.tenant_id = p_tenant_id
    AND aem.year = p_year
    AND aem.month <= EXTRACT(MONTH FROM p_ytd_cutoff_date)::integer
    AND (
      p_manager_id IS NULL AND p_project_id IS NULL AND p_team_key IS NULL
      OR EXISTS (
        SELECT 1 FROM public.project_members pm2 JOIN project_scope ps2 ON ps2.id = pm2.project_id
        WHERE pm2.employee_id = aem.employee_id
      )
    )
),
act_actual_ytd AS (
  SELECT COALESCE(SUM(ats.hours), 0)::numeric AS hours
  FROM public.activity_timesheets ats
  WHERE ats.tenant_id = p_tenant_id
    AND ats.work_date >= make_date(p_year, 1, 1)
    AND ats.work_date <= p_ytd_cutoff_date
    AND (
      p_manager_id IS NULL AND p_project_id IS NULL AND p_team_key IS NULL
      OR EXISTS (
        SELECT 1 FROM public.project_members pm2 JOIN project_scope ps2 ON ps2.id = pm2.project_id
        WHERE pm2.employee_id = ats.employee_id
      )
    )
),
proj_planned_month AS (
  SELECT COALESCE(SUM(pp.hours), 0)::numeric AS hours
  FROM proj_planned_by_month pp
  WHERE pp.ano = p_year
    AND pp.mes = p_current_month
),
proj_actual_month AS (
  SELECT COALESCE(SUM(pa.hours), 0)::numeric AS hours
  FROM proj_actual_rows pa
  WHERE pa.work_date >= make_date(p_year, p_current_month, 1)
    AND pa.work_date < make_date(p_year, p_current_month, 1) + interval '1 month'
    AND pa.work_date <= p_week_cutoff_date
),
act_planned_month AS (
  SELECT COALESCE(SUM(aem.hours), 0)::numeric AS hours
  FROM public.activity_employee_months aem
  WHERE aem.tenant_id = p_tenant_id
    AND aem.year = p_year
    AND aem.month = p_current_month
    AND (
      p_manager_id IS NULL AND p_project_id IS NULL AND p_team_key IS NULL
      OR EXISTS (
        SELECT 1 FROM public.project_members pm2 JOIN project_scope ps2 ON ps2.id = pm2.project_id
        WHERE pm2.employee_id = aem.employee_id
      )
    )
),
act_actual_month AS (
  SELECT COALESCE(SUM(ats.hours), 0)::numeric AS hours
  FROM public.activity_timesheets ats
  WHERE ats.tenant_id = p_tenant_id
    AND ats.work_date >= make_date(p_year, p_current_month, 1)
    AND ats.work_date < make_date(p_year, p_current_month, 1) + interval '1 month'
    AND ats.work_date <= p_week_cutoff_date
    AND (
      p_manager_id IS NULL AND p_project_id IS NULL AND p_team_key IS NULL
      OR EXISTS (
        SELECT 1 FROM public.project_members pm2 JOIN project_scope ps2 ON ps2.id = pm2.project_id
        WHERE pm2.employee_id = ats.employee_id
      )
    )
)
SELECT
  (SELECT hours FROM proj_planned_annual) AS project_planned_annual,
  (SELECT hours FROM proj_actual_annual)  AS project_actual_annual,
  (SELECT hours FROM act_planned_annual)  AS activity_planned_annual,
  (SELECT hours FROM act_actual_annual)   AS activity_actual_annual,
  (SELECT hours FROM proj_planned_ytd)    AS project_planned_ytd,
  (SELECT hours FROM proj_actual_ytd)     AS project_actual_ytd,
  (SELECT hours FROM act_planned_ytd)     AS activity_planned_ytd,
  (SELECT hours FROM act_actual_ytd)      AS activity_actual_ytd,
  (SELECT hours FROM proj_planned_month)  AS project_planned_month,
  (SELECT hours FROM proj_actual_month)   AS project_actual_month,
  (SELECT hours FROM act_planned_month)   AS activity_planned_month,
  (SELECT hours FROM act_actual_month)    AS activity_actual_month
$function$;

REVOKE ALL ON FUNCTION public.get_allocation_type_kpis(uuid, integer, integer, date, date, uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_allocation_type_kpis(uuid, integer, integer, date, date, uuid, uuid, text) TO authenticated, service_role;

-- Definer sem tenant guard próprio: só o service_role e o wrapper `project_hours_by_person` (que confere).
CREATE OR REPLACE FUNCTION public.project_hours_by_person_unguarded(p_tenant_id uuid, p_from date, p_to date)
 RETURNS TABLE(project_id uuid, project_name text, client_name text, employee_id uuid, employee_name text, planned_hours numeric, logged_hours numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  -- Parte da US-0086 (20261203120000): o membro vê só a própria linha. Parte da US-0088: o corte
  -- do cancelado. Recriar a partir de uma versão sem a da US-0086 desfaria a regra dela.
  WITH eu AS (
    SELECT e.id FROM public.employees e WHERE e.auth_id = auth.uid()
  ), projetos AS (
    -- US-0088/US-0095: a marca (data do cancelamento), para o corte.
    SELECT p.id, p.name, cl.company_name, public.can_read_project_hours(p.id) AS le_a_equipe,
           p.cancelled_at
      FROM public.projects p
      LEFT JOIN public.clients cl ON cl.id = p.client_id
     WHERE p.tenant_id = p_tenant_id
       AND (public.can_read_project_hours(p.id) OR public.is_project_team_member(auth.uid(), p.id))
  ), lancado AS (
    SELECT ts.project_id, pm.employee_id, sum(ts.hours) AS horas
      FROM public.project_timesheets ts
      JOIN projetos pr ON pr.id = ts.project_id
      LEFT JOIN public.project_members pm ON pm.id = ts.project_member_id
     WHERE ts.work_date BETWEEN p_from AND p_to
       -- US-0088: do cancelado, só a hora lançada até o cancelamento.
       AND public.lancamento_conta_no_cancelado(pr.cancelled_at, ts.work_date)
     GROUP BY ts.project_id, pm.employee_id
  ), planejado AS (
    -- US-0088: do cancelado, o mês do cancelamento na proporção dos dias e os seguintes, nada.
    SELECT a.project_id, a.employee_id,
           sum(a.planned_hours * public.fracao_do_mes_ate_o_cancelamento(pr.cancelled_at, a.year, a.month)) AS horas
      FROM public.project_role_allocations a
      JOIN projetos pr ON pr.id = a.project_id
     WHERE make_date(a.year, a.month, 1) BETWEEN date_trunc('month', p_from)::date AND p_to
     GROUP BY a.project_id, a.employee_id
  ), chaves AS (
    SELECT l.project_id, l.employee_id FROM lancado l
    UNION
    SELECT pl.project_id, pl.employee_id FROM planejado pl
  )
  SELECT k.project_id, pr.name, pr.company_name, k.employee_id, e.nome,
         coalesce(pl.horas, 0), coalesce(la.horas, 0)
    FROM chaves k
    JOIN projetos pr ON pr.id = k.project_id
    LEFT JOIN public.employees e ON e.id = k.employee_id
    LEFT JOIN planejado pl ON pl.project_id = k.project_id AND pl.employee_id IS NOT DISTINCT FROM k.employee_id
    LEFT JOIN lancado la ON la.project_id = k.project_id AND la.employee_id IS NOT DISTINCT FROM k.employee_id
   WHERE (coalesce(pl.horas, 0) > 0 OR coalesce(la.horas, 0) > 0)
     AND (pr.le_a_equipe OR k.employee_id IN (SELECT eu.id FROM eu))
$function$;

REVOKE ALL ON FUNCTION public.project_hours_by_person_unguarded(uuid, date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.project_hours_by_person_unguarded(uuid, date, date) TO service_role;

-- 4. Os gatilhos e as rotinas olham a marca, e ninguém grava o status ------------------------------------

CREATE OR REPLACE FUNCTION public.validate_project_completion()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

    -- US-0095: o cancelado é a marca (o gatilho nem dispara com ela; fica por garantia).
    IF v_entrando AND NEW.cancelled_at IS NULL AND public.projeto_no_encerramento_com_renovacao(NEW.id) THEN
      v_faltam := public.entregaveis_que_faltam(NEW.id);
      IF v_faltam <> '' THEN
        RAISE EXCEPTION 'Para concluir, faltam os entregáveis de encerramento: %. Conclua pelo projeto.', v_faltam
          USING ERRCODE = 'PU001';
      END IF;
    END IF;

  ELSIF TG_OP = 'UPDATE'
    AND OLD.portfolio_stage = 'completed'
    AND NEW.portfolio_stage IS DISTINCT FROM 'completed' THEN
    NEW.completed_date = NULL;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.validate_project_completion() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.exigir_financeiro_para_concluir_planejamento()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF OLD.portfolio_stage = 'planning'
     AND NEW.portfolio_stage IS DISTINCT FROM 'planning'
     -- US-0095: o cancelado é a marca.
     AND NEW.cancelled_at IS NULL
     AND auth.uid() IS NOT NULL
     AND NOT public.has_capability(auth.uid(), OLD.tenant_id, 'financeiro:ler') THEN
    RAISE EXCEPTION 'Só quem lê o financeiro do projeto conclui o planejamento. Peça a quem tem essa permissão.'
      USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.exigir_financeiro_para_concluir_planejamento() FROM PUBLIC, anon, authenticated;

-- Rotina dos avisos (cron, service_role): sem tenant guard, que exige login.
CREATE OR REPLACE FUNCTION public.avisar_parcelas_da_conta(_tenant_id uuid, _aviso text, _hoje date, _fuso text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  _p record;
  _n integer;
  _total integer := 0;
BEGIN
  FOR _p IN
    SELECT i.id, i.installment_number AS num, i.value, i.invoice_date, pr.id AS projeto, pr.name AS nome, pr.manager_id,
           CASE
             WHEN _aviso = 'pagamento_previsto' THEN 'installment_payment_alert'
             WHEN i.invoice_date = _hoje THEN 'installment_nf_alert'
             ELSE 'installment_nf_alert_3d'
           END AS tipo
    FROM public.project_installments i
    JOIN public.projects pr ON pr.id = i.project_id
    WHERE pr.tenant_id = _tenant_id
      AND i.status <> 'received'
      -- US-0090: do projeto cancelado, só a parcela emitida (NF emitida, enviada ou recebida) avisa;
      -- a data da NF é a prevista e não prova emissão (a mesma regra de `parcelaConta`).
      -- US-0095: o cancelado é a marca.
      AND (pr.cancelled_at IS NULL OR i.status IN ('invoiced', 'sent', 'received'))
      AND ((_aviso = 'nf_a_emitir' AND i.invoice_date IN (_hoje, _hoje + 3))
        OR (_aviso = 'pagamento_previsto' AND i.payment_date = _hoje))
  LOOP
    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, priority, title, message,
                                      reference_id, action_type, action_url, metadata)
    SELECT _tenant_id, d, _p.tipo, 'projeto', 'high',
           CASE _p.tipo
             WHEN 'installment_nf_alert_3d' THEN 'Emissão de NF em 3 dias — ' || _p.nome
             WHEN 'installment_nf_alert' THEN 'Emissão de NF hoje — ' || _p.nome
             ELSE 'Pagamento de NF previsto hoje — ' || _p.nome
           END,
           CASE _p.tipo
             WHEN 'installment_nf_alert_3d' THEN format('Parcela %s (%s) está prevista para emissão de NF em %s.',
               _p.num, public.reais(_p.value), to_char(_p.invoice_date, 'DD/MM/YYYY'))
             WHEN 'installment_nf_alert' THEN format('Parcela %s (%s) está prevista para emissão de NF hoje.',
               _p.num, public.reais(_p.value))
             ELSE format('Parcela %s (%s) tem pagamento previsto para hoje.', _p.num, public.reais(_p.value))
           END,
           _p.id, 'navigate', '/projects/' || _p.projeto,
           jsonb_build_object('installment_number', _p.num, 'value', _p.value, 'project_name', _p.nome)
             || CASE WHEN _p.tipo = 'installment_nf_alert_3d' THEN jsonb_build_object('invoice_date', _p.invoice_date) ELSE '{}'::jsonb END
    FROM public.destinatarios_do_alerta(_tenant_id, _aviso, _p.manager_id) AS d
    WHERE NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.recipient_id = d AND n.type = _p.tipo AND n.reference_id = _p.id
        AND (n.created_at AT TIME ZONE _fuso)::date = _hoje
    );
    GET DIAGNOSTICS _n = ROW_COUNT;
    _total := _total + _n;
  END LOOP;
  RETURN _total;
END;
$function$;

REVOKE ALL ON FUNCTION public.avisar_parcelas_da_conta(uuid, text, date, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.avisar_parcelas_da_conta(uuid, text, date, text) TO service_role;

-- Auxiliar de `registrar_ganho_com_projeto`/`criar_projeto_do_ganho` (definer, que conferem).
CREATE OR REPLACE FUNCTION public._ganho_insere_projeto(p_prospect prospects, p_orcamento budgets, p_cliente uuid, p_gp uuid, p_cnpj text, p_confirmado boolean, p_parcelas jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_inicio date := coalesce(p_orcamento.project_start_date, p_orcamento.start_date);
  v_duracao integer := greatest(coalesce(p_orcamento.duration_months, 1), 1);
  v_fim date := (v_inicio + make_interval(months => v_duracao))::date;
  v_servico uuid := coalesce(p_orcamento.service_id, p_prospect.service_id);
  v_modelo uuid;
  v_primeira jsonb := coalesce(p_parcelas, '[]'::jsonb)->0;
  v_projeto uuid;
BEGIN
  -- O modelo só vai se for do serviço (senão o gatilho do projeto recusaria o Ganho inteiro).
  SELECT m.id INTO v_modelo FROM public.service_revenue_models m
   WHERE m.id = p_orcamento.revenue_model_id AND m.service_id = v_servico AND m.tenant_id = p_prospect.tenant_id;

  INSERT INTO public.projects (
    tenant_id, client_id, manager_id, budget_id, name, start_date, end_date, payment_method, installments_count,
    first_invoice_date, due_day, duration_months, is_continuous, renewal_date, service_line,
    service_revenue_model_id, success_fee_percent, is_billable, prospect_id, nasceu_do_ganho, forma_de_receita,
    cnpj_de_faturamento, cnpj_de_faturamento_confirmado_em, cnpj_de_faturamento_confirmado_por)
  VALUES (
    p_prospect.tenant_id, p_cliente, p_gp, p_orcamento.id, p_orcamento.title, v_inicio, v_fim, 'mensal',
    greatest(jsonb_array_length(coalesce(p_parcelas, '[]'::jsonb)), 1),
    coalesce((v_primeira->>'emissao')::date, v_inicio),
    coalesce(extract(day FROM (v_primeira->>'vencimento')::date)::integer, 10),
    v_duracao, coalesce(p_orcamento.billing_type = 'recurring', false),
    CASE WHEN p_orcamento.billing_type = 'recurring' THEN v_fim END,
    v_servico::text, v_modelo, p_orcamento.success_fee_percent, true, p_prospect.id, true, p_orcamento.billing_type,
    p_cnpj, CASE WHEN p_confirmado THEN now() END,
    CASE WHEN p_confirmado THEN public.prospect_employee_da_sessao(p_prospect.tenant_id) END)
  RETURNING id INTO v_projeto;

  INSERT INTO public.project_financials (project_id, total_value)
  VALUES (v_projeto, p_orcamento.final_total)
  ON CONFLICT (project_id) DO UPDATE SET total_value = EXCLUDED.total_value;

  INSERT INTO public.project_contrato (project_id, tenant_id, budget_id, forma_de_receita, ao_bater_o_teto,
                                       empresa_atendida_id, valor_do_pleito, percentual_do_parceiro, percentual_da_origami)
  VALUES (v_projeto, p_prospect.tenant_id, p_orcamento.id, p_orcamento.billing_type, p_orcamento.ao_bater_o_teto,
          p_orcamento.empresa_atendida_id, p_orcamento.valor_do_pleito, p_orcamento.percentual_do_parceiro,
          p_orcamento.percentual_da_origami);
  RETURN v_projeto;
END;
$function$;

REVOKE ALL ON FUNCTION public._ganho_insere_projeto(public.prospects, public.budgets, uuid, uuid, text, boolean, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._ganho_insere_projeto(public.prospects, public.budgets, uuid, uuid, text, boolean, jsonb) TO service_role;

-- 5. Os retornos sem o status (mudar o retorno exige DROP) --------------------------------------------

-- O tenant é o da própria pessoa (employees.auth_id = auth.uid()); `produto:ler` e `financeiro:ler` dentro.
DROP FUNCTION IF EXISTS public.internal_products_overview();
CREATE FUNCTION public.internal_products_overview()
 RETURNS TABLE(project_id uuid, name text, portfolio_stage text, manager_id uuid, manager_name text, team_size integer, hours_total numeric, hours_month numeric, cost_total numeric, cost_month numeric, first_hour_on date, next_milestone_title text, next_milestone_on date, last_release_name text, last_release_on date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  WITH me AS (
    SELECT e.tenant_id,
           public.has_capability(auth.uid(), e.tenant_id, 'financeiro:ler') AS sees_cost
    FROM public.employees e
    WHERE e.auth_id = auth.uid()
      AND public.has_capability(auth.uid(), e.tenant_id, 'produto:ler')
  ),
  products AS (
    SELECT p.id, p.name, p.portfolio_stage, p.manager_id, me.sees_cost
    FROM me
    JOIN public.projects p ON p.tenant_id = me.tenant_id
    WHERE p.is_internal_product
  ),
  hours AS (
    SELECT t.project_id,
           sum(t.hours) AS hours_total,
           sum(t.hours) FILTER (
             WHERE date_trunc('month', t.work_date) = date_trunc('month', current_date)
           ) AS hours_month,
           sum(t.hours * t.cost_per_hour) AS cost_total,
           sum(t.hours * t.cost_per_hour) FILTER (
             WHERE date_trunc('month', t.work_date) = date_trunc('month', current_date)
           ) AS cost_month,
           min(t.work_date) AS first_hour_on
    FROM public.project_timesheets t
    WHERE t.project_id IN (SELECT id FROM products)
    GROUP BY t.project_id
  ),
  -- Equipe de agora: quem tem alocação do mês corrente em diante.
  team AS (
    SELECT pra.project_id, count(DISTINCT pra.employee_id)::integer AS team_size
    FROM public.project_role_allocations pra
    WHERE pra.project_id IN (SELECT id FROM products)
      AND pra.employee_id IS NOT NULL
      AND (pra.year * 100 + pra.month) >= (
        extract(year FROM current_date)::integer * 100 + extract(month FROM current_date)::integer
      )
    GROUP BY pra.project_id
  )
  SELECT p.id,
         p.name,
         p.portfolio_stage,
         p.manager_id,
         m.nome,
         coalesce(team.team_size, 0),
         coalesce(h.hours_total, 0),
         coalesce(h.hours_month, 0),
         CASE WHEN p.sees_cost THEN coalesce(h.cost_total, 0) END,
         CASE WHEN p.sees_cost THEN coalesce(h.cost_month, 0) END,
         h.first_hour_on,
         nm.title,
         nm.due_on,
         lr.name,
         lr.released_at
  FROM products p
  LEFT JOIN public.employees m ON m.id = p.manager_id
  LEFT JOIN hours h ON h.project_id = p.id
  LEFT JOIN team ON team.project_id = p.id
  LEFT JOIN LATERAL (
    SELECT ms.title, coalesce(ms.end_date, ms.start_date) AS due_on
    FROM public.project_milestones ms
    WHERE ms.project_id = p.id
      AND ms.status <> 'completed'
    ORDER BY coalesce(ms.end_date, ms.start_date) NULLS LAST
    LIMIT 1
  ) nm ON true
  LEFT JOIN LATERAL (
    SELECT r.name, r.released_at
    FROM public.project_activity_releases r
    WHERE r.project_id = p.id
      AND r.status = 'released'
    ORDER BY r.released_at DESC NULLS LAST
    LIMIT 1
  ) lr ON true
  ORDER BY p.name;
$function$;

REVOKE ALL ON FUNCTION public.internal_products_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.internal_products_overview() TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.carteira_de_clientes(uuid);
CREATE FUNCTION public.carteira_de_clientes(p_tenant uuid)
 RETURNS TABLE(client_id uuid, empresa_id uuid, nome text, razao_social text, cnpj text, cidade text, estado text, relacao text, projetos_ativos integer, projetos integer, projeto_id uuid, projeto_nome text, projeto_data date, ganho_id uuid, ganho_titulo text, ganho_responsavel uuid, ganho_em date, parceiro boolean, antes_do_pulse smallint, projeto_fase text, projeto_cancelado boolean, projeto_fim date, projeto_continuo boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
BEGIN
  PERFORM public.assert_tenant_access(p_tenant);
  IF NOT (
    public.has_capability(auth.uid(), p_tenant, 'cliente:ler')
    OR public.has_capability(auth.uid(), p_tenant, 'prospeccao:ler')
  ) THEN
    RAISE EXCEPTION 'Sem acesso à carteira de clientes.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH marcas AS (
    SELECT m.cnpj_raiz, m.cnpj, m.empresa_nome, m.cidade, m.estado, m.parceiro, m.cliente_antes_do_pulse
      FROM public.prospect_marcas_da_empresa m
     WHERE m.tenant_id = p_tenant
       AND (m.parceiro OR m.cliente_antes_do_pulse IS NOT NULL)
  ),
  clientes AS (
    SELECT
      c.id AS client_id,
      emp.id AS empresa_id,
      coalesce(nullif(btrim(c.trading_name), ''), c.company_name) AS nome,
      c.company_name AS razao_social,
      c.cnpj,
      c.cidade,
      c.estado,
      CASE WHEN coalesce(pr.ativos, 0) > 0 THEN 'cliente_ativo'
           WHEN coalesce(pr.total, 0) > 0 OR gan.id IS NOT NULL OR mc.cliente_antes_do_pulse IS NOT NULL THEN 'ja_foi_cliente'
      END AS relacao,
      coalesce(pr.ativos, 0) AS projetos_ativos,
      coalesce(pr.total, 0) AS projetos,
      ult.id AS projeto_id,
      ult.name AS projeto_nome,
      ult.data AS projeto_data,
      gan.id AS ganho_id,
      gan.title AS ganho_titulo,
      gan.owner_id AS ganho_responsavel,
      gan.won_on AS ganho_em,
      coalesce(mc.parceiro, false) AS parceiro,
      mc.cliente_antes_do_pulse AS antes_do_pulse,
      left(nullif(regexp_replace(coalesce(c.cnpj, ''), '\D', '', 'g'), ''), 8) AS raiz,
      (coalesce(pr.total, 0) > 0 OR gan.id IS NOT NULL OR mc.cnpj_raiz IS NOT NULL) AS entra,
      ult.portfolio_stage AS projeto_fase,
      (ult.cancelled_at IS NOT NULL) AS projeto_cancelado,
      ult.end_date AS projeto_fim,
      ult.is_continuous AS projeto_continuo
    FROM public.clients c
    LEFT JOIN marcas mc
      ON mc.cnpj_raiz = left(nullif(regexp_replace(coalesce(c.cnpj, ''), '\D', '', 'g'), ''), 8)
    LEFT JOIN LATERAL (
      SELECT pc.id
        FROM public.prospect_companies pc
       WHERE pc.client_id = c.id
       ORDER BY (pc.cnpj IS NULL), pc.created_at
       LIMIT 1
    ) emp ON true
    LEFT JOIN LATERAL (
      -- US-0095: a regra única de projeto em andamento.
      SELECT count(*) FILTER (WHERE public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at))::integer AS ativos,
             count(*)::integer AS total
        FROM public.projects p
       WHERE p.client_id = c.id
    ) pr ON true
    LEFT JOIN LATERAL (
      SELECT p.id, p.name, p.portfolio_stage, p.cancelled_at, p.end_date, p.is_continuous,
             CASE WHEN public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) THEN p.start_date
                  ELSE coalesce(p.completed_date, (p.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date, p.end_date, p.start_date) END AS data
        FROM public.projects p
       WHERE p.client_id = c.id
       ORDER BY public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) DESC,
                coalesce(p.completed_date, (p.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date, p.end_date, p.start_date) DESC NULLS LAST
       LIMIT 1
    ) ult ON true
    LEFT JOIN LATERAL (
      SELECT o.id, o.title, o.owner_id, o.won_on
        FROM public.prospects o
        JOIN public.prospect_companies pc ON pc.id = o.company_id
       WHERE pc.client_id = c.id
         AND o.stage = 'ganho'
       ORDER BY o.won_on DESC NULLS LAST
       LIMIT 1
    ) gan ON true
    WHERE c.tenant_id = p_tenant
  )
  SELECT cl.client_id, cl.empresa_id, cl.nome, cl.razao_social, cl.cnpj, cl.cidade, cl.estado, cl.relacao,
         cl.projetos_ativos, cl.projetos, cl.projeto_id, cl.projeto_nome, cl.projeto_data,
         cl.ganho_id, cl.ganho_titulo, cl.ganho_responsavel, cl.ganho_em, cl.parceiro, cl.antes_do_pulse,
         cl.projeto_fase, cl.projeto_cancelado, cl.projeto_fim, cl.projeto_continuo
    FROM clientes cl
   WHERE cl.entra
  UNION ALL
  SELECT NULL::uuid,
         (SELECT pc.id FROM public.prospect_companies pc
           WHERE pc.tenant_id = p_tenant AND left(pc.cnpj, 8) = m.cnpj_raiz
           ORDER BY pc.created_at LIMIT 1),
         m.empresa_nome, m.empresa_nome, m.cnpj, m.cidade, m.estado,
         CASE WHEN m.cliente_antes_do_pulse IS NOT NULL THEN 'ja_foi_cliente' END,
         0, 0, NULL::uuid, NULL::text, NULL::date, NULL::uuid, NULL::text, NULL::uuid, NULL::date,
         m.parceiro, m.cliente_antes_do_pulse,
         NULL::text, NULL::boolean, NULL::date, NULL::boolean
    FROM marcas m
   WHERE NOT EXISTS (SELECT 1 FROM clientes cl WHERE cl.raiz = m.cnpj_raiz)
   ORDER BY 3;
END;
$function$;

REVOKE ALL ON FUNCTION public.carteira_de_clientes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.carteira_de_clientes(uuid) TO authenticated, service_role;

-- 6. Cancelar: a pessoa vem do gatilho novo (só o comentário muda) ------------------------------------

CREATE OR REPLACE FUNCTION public.cancelar_projeto(p_project_id uuid, p_data date, p_motivo text, p_observacao text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  p public.projects%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  -- Projeto inexistente, outro tenant (42501), sem projeto:editar ou GP de outro projeto: recusa.
  PERFORM public.exigir_quem_gere_o_projeto(p.tenant_id, p.id);
  IF p.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'Este projeto já está cancelado.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) THEN
    RAISE EXCEPTION 'Projeto concluído não é cancelado.' USING ERRCODE = 'PU001';
  END IF;
  IF p_motivo IS NULL OR p_motivo NOT IN ('client_cancellation', 'scope_change', 'budget_constraint', 'strategic_decision', 'other') THEN
    RAISE EXCEPTION 'Escolha o motivo do cancelamento.' USING ERRCODE = 'PU001';
  END IF;
  IF p_data IS NULL THEN
    RAISE EXCEPTION 'Escolha a data do cancelamento.' USING ERRCODE = 'PU001';
  END IF;

  -- Meio-dia UTC do dia escolhido: o mesmo dia em São Paulo (como a tela gravava, US-0088). O
  -- gatilho `validar_data_do_cancelamento` recusa data futura, anterior ao início ou projeto que
  -- ainda não começou; o `cancelado_guarda_a_marca` grava a pessoa.
  UPDATE public.projects
     SET cancelled_at = (p_data::timestamp + interval '12 hours') AT TIME ZONE 'UTC',
         cancellation_reason = p_motivo,
         cancellation_notes = nullif(btrim(coalesce(p_observacao, '')), '')
   WHERE id = p.id;
END;
$function$;

REVOKE ALL ON FUNCTION public.cancelar_projeto(uuid, date, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancelar_projeto(uuid, date, text, text) TO authenticated;

-- O PostgREST relê o schema (retornos e assinaturas novas).
NOTIFY pgrst, 'reload schema';
