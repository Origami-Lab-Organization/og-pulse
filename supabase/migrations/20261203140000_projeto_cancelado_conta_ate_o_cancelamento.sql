-- US-0088 — projeto cancelado conta nos números até o cancelamento (Victor Couto, 02 e 03/12/2026).
--
-- A REGRA. Cancelado sai do portfólio ativo, mas o realizado até a data do cancelamento
-- (`projects.cancelled_at`) conta: horas lançadas, custos lançados ou pagos, parcelas recebidas. O
-- previsto que não aconteceu, não: parcela não recebida e alocação a partir do cancelamento. No mês
-- do cancelamento a alocação conta na proporção dos dias corridos até a data (80 h × 17/31 ≈ 44 h);
-- nos meses seguintes, nada. `project_role_allocations` e `project_member_months` guardam hora por
-- mês, sem dia: a proporção é calculada na leitura. O front aplica a mesma regra
-- (`src/lib/projetoCancelado.ts`).
--
-- O QUE MUDA
--   1. Duas funções puras com o corte: `fracao_do_mes_ate_o_cancelamento` (quanto do planejado de um
--      mês conta) e `lancamento_conta_no_cancelado` (se um lançamento numa data conta). A data do
--      cancelamento é o dia de `cancelled_at` em America/Sao_Paulo.
--   2. Ocupação e horas (`get_allocation_employee_month_summary_unguarded`,
--      `get_allocation_employee_detail`, `get_allocation_type_kpis`,
--      `project_hours_by_person_unguarded`): o planejado do cancelado multiplicado pela fração do
--      mês, e o lançado depois do cancelamento fora. Para os outros projetos, nada muda. Corpos
--      copiados da produção de 03/12/2026, com só esses termos a mais (marcados "US-0088").
--   3. Marcar como cancelado deixava de funcionar: o "Arquivar" grava status `cancelled` com
--      `portfolio_stage = 'completed'`, e o gatilho de conclusão (`validate_project_completion`)
--      exigia data de conclusão e cronograma todo concluído — e ainda trocaria o status para
--      `completed`. O gatilho passa a não disparar para o cancelado (WHEN no gatilho; a função não
--      muda, e a da US-0043 continua valendo quando entrar).
--   4. A data do cancelamento é informada por quem marca: o gatilho `validar_data_do_cancelamento`
--      recusa, com PU001, data futura ou anterior ao início do projeto (como a de conclusão,
--      US-0043). Sem data, grava agora. Projeto que ainda não começou não é marcado como cancelado
--      (Victor Couto, 03/12/2026): também PU001.
--   5. Ao cancelar, a hora planejada dos meses abertos DEPOIS do mês do cancelamento é zerada a partir
--      da data do cancelamento (era a partir de hoje), como na conclusão (20260917170000).
--
-- COMPATIBILIDADE (expandir). Nada é removido. As RPCs mantêm assinatura e colunas; o front em
-- produção grava `cancelled_at = agora` — passa pela nova guarda e agora consegue cancelar.
--
-- Rollback: supabase/rollback/20261203140000_projeto_cancelado_conta_ate_o_cancelamento_rollback.sql

-- ---------------------------------------------------------------------------------------
-- 1. O corte
-- ---------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fracao_do_mes_ate_o_cancelamento(
  p_status text,
  p_cancelled_at timestamptz,
  p_ano integer,
  p_mes integer
)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_status IS DISTINCT FROM 'cancelled' THEN 1::numeric
    -- Cancelado sem data (legado): nada mais vai acontecer.
    WHEN p_cancelled_at IS NULL THEN 0::numeric
    WHEN make_date(p_ano, p_mes, 1) > (p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date THEN 0::numeric
    WHEN make_date(p_ano, p_mes, 1) < date_trunc('month', p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date THEN 1::numeric
    ELSE extract(day FROM p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::numeric
       / extract(day FROM date_trunc('month', p_cancelled_at AT TIME ZONE 'America/Sao_Paulo') + interval '1 month - 1 day')::numeric
  END
$$;

COMMENT ON FUNCTION public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer) IS
  'US-0088: quanto do planejado de um mês conta. Projeto não cancelado: 1. Cancelado: 1 antes do mês do cancelamento, dias até a data / dias do mês no próprio mês, 0 depois; sem data, 0.';

CREATE OR REPLACE FUNCTION public.lancamento_conta_no_cancelado(
  p_status text,
  p_cancelled_at timestamptz,
  p_data date
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT p_status IS DISTINCT FROM 'cancelled'
      OR p_cancelled_at IS NULL
      OR p_data IS NULL
      OR p_data <= (p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date
$$;

COMMENT ON FUNCTION public.lancamento_conta_no_cancelado(text, timestamptz, date) IS
  'US-0088: lançamento numa data conta se o projeto não está cancelado ou se é até o dia do cancelamento. Cancelado sem data mantém todo o realizado.';

REVOKE ALL ON FUNCTION public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lancamento_conta_no_cancelado(text, timestamptz, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.lancamento_conta_no_cancelado(text, timestamptz, date) TO authenticated, service_role;

-- ---------------------------------------------------------------------------------------
-- 2. Ocupação e horas
-- ---------------------------------------------------------------------------------------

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
  -- US-0088: status e data do cancelamento, para o corte.
  SELECT p.id, p.status::text AS status, p.cancelled_at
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
      * public.fracao_do_mes_ate_o_cancelamento(ps.status, ps.cancelled_at, pra.year, pra.month))::numeric AS planned_hours,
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
    AND public.lancamento_conta_no_cancelado(ps.status, ps.cancelled_at, pt.work_date)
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
    -- US-0088: status e data do cancelamento, para o corte.
    p.status::text AS status,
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
      * public.fracao_do_mes_ate_o_cancelamento(ps.status, ps.cancelled_at, pra.year, pra.month))::numeric AS planned_hours,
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
    AND public.lancamento_conta_no_cancelado(ps.status, ps.cancelled_at, pt.work_date)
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
      p.status::text, p.cancelled_at, EXTRACT(YEAR FROM m.mes)::integer, EXTRACT(MONTH FROM m.mes)::integer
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
    AND public.lancamento_conta_no_cancelado(p.status::text, p.cancelled_at, pt.work_date)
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

CREATE OR REPLACE FUNCTION public.project_hours_by_person_unguarded(p_tenant_id uuid, p_from date, p_to date)
RETURNS TABLE (
  project_id uuid, project_name text, client_name text,
  employee_id uuid, employee_name text,
  planned_hours numeric, logged_hours numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  -- Parte da US-0086 (20261203120000): o membro vê só a própria linha. Parte da US-0088: o corte
  -- do cancelado. Recriar a partir de uma versão sem a da US-0086 desfaria a regra dela.
  WITH eu AS (
    SELECT e.id FROM public.employees e WHERE e.auth_id = auth.uid()
  ), projetos AS (
    -- US-0088: status e data do cancelamento, para o corte.
    SELECT p.id, p.name, cl.company_name, public.can_read_project_hours(p.id) AS le_a_equipe,
           p.status::text AS status, p.cancelled_at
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
       AND public.lancamento_conta_no_cancelado(pr.status, pr.cancelled_at, ts.work_date)
     GROUP BY ts.project_id, pm.employee_id
  ), planejado AS (
    -- US-0088: do cancelado, o mês do cancelamento na proporção dos dias e os seguintes, nada.
    SELECT a.project_id, a.employee_id,
           sum(a.planned_hours * public.fracao_do_mes_ate_o_cancelamento(pr.status, pr.cancelled_at, a.year, a.month)) AS horas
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
$$;

-- ---------------------------------------------------------------------------------------
-- 3. Cancelar não é concluir
-- ---------------------------------------------------------------------------------------

DROP TRIGGER IF EXISTS validate_project_completion_on_projects ON public.projects;
CREATE TRIGGER validate_project_completion_on_projects
BEFORE INSERT OR UPDATE OF portfolio_stage, completed_date ON public.projects
FOR EACH ROW
WHEN (NEW.status IS DISTINCT FROM 'cancelled')
EXECUTE FUNCTION public.validate_project_completion();

-- ---------------------------------------------------------------------------------------
-- 4. A data do cancelamento
-- ---------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.validar_data_do_cancelamento()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_data date;
  v_hoje date;
BEGIN
  -- Já cancelado e a data não mudou: nada a conferir (edição de outro campo).
  IF TG_OP = 'UPDATE' AND OLD.status = 'cancelled' AND NEW.cancelled_at IS NOT DISTINCT FROM OLD.cancelled_at THEN
    RETURN NEW;
  END IF;

  v_hoje := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  IF NEW.start_date > v_hoje THEN
    RAISE EXCEPTION 'O projeto ainda não começou e não pode ser marcado como cancelado.' USING ERRCODE = 'PU001';
  END IF;

  NEW.cancelled_at := coalesce(NEW.cancelled_at, now());
  v_data := (NEW.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date;

  IF v_data > v_hoje THEN
    RAISE EXCEPTION 'A data do cancelamento não pode ser futura.' USING ERRCODE = 'PU001';
  END IF;
  IF v_data < NEW.start_date THEN
    RAISE EXCEPTION 'A data do cancelamento não pode ser anterior ao início do projeto.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.validar_data_do_cancelamento() IS
  'US-0088: projeto que ainda não começou não é cancelado; a data do cancelamento (cancelled_at) fica entre o início do projeto e hoje; sem data, agora.';

REVOKE ALL ON FUNCTION public.validar_data_do_cancelamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS validar_data_do_cancelamento ON public.projects;
CREATE TRIGGER validar_data_do_cancelamento
BEFORE INSERT OR UPDATE OF status, cancelled_at ON public.projects
FOR EACH ROW
WHEN (NEW.status = 'cancelled')
EXECUTE FUNCTION public.validar_data_do_cancelamento();

-- ---------------------------------------------------------------------------------------
-- 5. Ao cancelar, o planejado depois do mês do cancelamento sai
-- ---------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.zerar_planejado_ao_concluir_projeto()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.portfolio_stage = 'completed' THEN
    -- Sem `completed_date` o fim é hoje: projeto marcado como concluído não tem planejado
    -- futuro, e deixar de zerar por falta de uma data seria o pior dos dois mundos.
    -- US-0088: cancelado acaba na data do cancelamento.
    PERFORM public.zerar_planejado_apos(
      NEW.id,
      NULL,
      CASE
        WHEN NEW.status = 'cancelled' THEN coalesce((NEW.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date, CURRENT_DATE)
        ELSE COALESCE(NEW.completed_date, CURRENT_DATE)
      END
    );
  END IF;
  RETURN NEW;
END;
$$;
