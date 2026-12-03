-- Rollback de 20261203120000_horas_so_da_propria_pessoa: as leituras de hora voltam a aceitar o
-- membro alocado para a equipe inteira (como em 20260929130000 / 20260817250000 / 20261001180000)
-- e saem as duas funções novas. Sem BEGIN/COMMIT: quem roda envolve por fora.

DROP FUNCTION IF EXISTS public.minhas_horas_nos_projetos(uuid[], integer, integer);
DROP FUNCTION IF EXISTS public.equipe_do_projeto(uuid);

CREATE OR REPLACE FUNCTION public.can_read_project_hours(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.projects p
    WHERE p.id = p_project_id
      AND (
        public.has_capability(auth.uid(), p.tenant_id, 'financeiro:ler')
        OR EXISTS (
          SELECT 1
          FROM public.project_members pm
          JOIN public.employees e ON e.id = pm.employee_id
          WHERE pm.project_id = p.id
            AND e.auth_id = auth.uid()
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.get_member_planned_hours(p_member_ids uuid[])
RETURNS TABLE (
  project_member_id uuid,
  month_number      integer,
  hours             numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT mm.project_member_id, mm.month_number, mm.hours
  FROM public.project_member_months mm
  JOIN public.project_members pm ON pm.id = mm.project_member_id
  WHERE mm.project_member_id = ANY(p_member_ids)
    AND public.can_read_project_hours(pm.project_id);
$$;

CREATE OR REPLACE FUNCTION public.get_member_actual_hours(p_member_ids uuid[])
RETURNS TABLE (
  project_member_id uuid,
  work_date         date,
  hours             numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ts.project_member_id, ts.work_date, ts.hours
  FROM public.project_timesheets ts
  JOIN public.project_members pm ON pm.id = ts.project_member_id
  WHERE ts.project_member_id = ANY(p_member_ids)
    AND public.can_read_project_hours(pm.project_id);
$$;

CREATE OR REPLACE FUNCTION public.get_project_actual_hours(p_project_ids uuid[])
RETURNS TABLE (
  project_id uuid,
  hours      numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ts.project_id, SUM(ts.hours) AS hours
  FROM public.project_timesheets ts
  WHERE ts.project_id = ANY(p_project_ids)
    AND public.can_read_project_hours(ts.project_id)
  GROUP BY ts.project_id;
$$;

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
  WITH projetos AS (
    SELECT p.id, p.name, cl.company_name
      FROM public.projects p
      LEFT JOIN public.clients cl ON cl.id = p.client_id
     WHERE p.tenant_id = p_tenant_id
       AND public.can_read_project_hours(p.id)
  ), lancado AS (
    SELECT ts.project_id, pm.employee_id, sum(ts.hours) AS horas
      FROM public.project_timesheets ts
      JOIN projetos pr ON pr.id = ts.project_id
      LEFT JOIN public.project_members pm ON pm.id = ts.project_member_id
     WHERE ts.work_date BETWEEN p_from AND p_to
     GROUP BY ts.project_id, pm.employee_id
  ), planejado AS (
    SELECT a.project_id, a.employee_id, sum(a.planned_hours) AS horas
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
   WHERE coalesce(pl.horas, 0) > 0 OR coalesce(la.horas, 0) > 0
$$;

REVOKE ALL ON FUNCTION public.project_hours_by_person_unguarded(uuid, date, date) FROM public, anon, authenticated;
