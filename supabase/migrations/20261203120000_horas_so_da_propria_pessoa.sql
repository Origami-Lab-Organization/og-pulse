-- US-0086 (cenários 2 e 3) — horas por pessoa: o membro lê só as dele; a equipe do projeto sem horas.
--
-- O QUE MUDA.
--   `can_read_project_hours` respondia "sim" a qualquer pessoa alocada, e as quatro leituras de
--   hora que dependem dela (get_member_planned_hours, get_member_actual_hours,
--   get_project_actual_hours e o relatório project_hours_by_person) devolviam as horas de cada
--   colega e o total da equipe. Decisão de 02/12/2026 (Victor): o membro vê as próprias horas;
--   as da equipe são de quem gerencia o projeto ou lê o financeiro.
--
--   1. `can_read_project_hours` passa a ser "lê as horas da EQUIPE": `financeiro:ler` no tenant
--      do projeto (a herdeira de is_admin_or_manager, ver 20260929130000) OU `can_manage_project`
--      (GP do projeto ou `projeto:gerir-qualquer`). O ramo "alocado" sai.
--   2. As quatro leituras ganham o ramo "a própria pessoa": linhas de project_members cujo
--      employee_id é de quem chama (`my_employee_ids()`). Quem não lê a equipe recebe só as dele;
--      quem lê recebe o mesmo de antes.
--   3. `minhas_horas_nos_projetos(projetos, ano, mês)`: planejado (project_role_allocations,
--      ADR-0006) e lançado (project_timesheets) da própria pessoa, total e do mês, por projeto.
--      É a fonte do card de "Meus Projetos" e do "Minhas horas no projeto" da Visão Geral.
--   4. `equipe_do_projeto(projeto)`: quem está no projeto e o papel de cada um (sem horas, sem
--      custo), para quem lê o projeto: alocado, GP, `projeto:gerir-qualquer` ou `portfolio:ler`.
--      O membro só lê a PRÓPRIA linha de project_role_allocations (RLS), então a equipe vem por
--      projeção fixa (ADR-0020), como `get_project_assignable_members`.
--
-- COMPATÍVEL COM O FRONT EM PRODUÇÃO. Nada some: as funções mantêm assinatura e formato. O front
-- de hoje passa a mostrar, no card de Meus Projetos do membro, o planejado e o lançado DELE (era o
-- da equipe) — que é o pedido. Gerente e admin (financeiro:ler) leem igual. A aba Alocação de
-- /my-projects/:id só aparece para quem não é "só funcionário" (gerente/admin): sem mudança.
--
-- Rollback: supabase/rollback/20261203120000_horas_so_da_propria_pessoa_rollback.sql

-- 1. Quem lê as horas da equipe do projeto ---------------------------------------------------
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
        OR public.can_manage_project(auth.uid(), p.id)
      )
  );
$$;

COMMENT ON FUNCTION public.can_read_project_hours(uuid) IS
  'Quem lê as horas da EQUIPE de um projeto: financeiro:ler no tenant ou can_manage_project (GP / '
  'projeto:gerir-qualquer). O membro alocado lê só as próprias, pelo ramo de my_employee_ids() de '
  'cada leitura (US-0086, revê a PUL-164).';

-- 2. Planejado por membro (project_member_months, sem custo) ---------------------------------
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
    AND (
      pm.employee_id IN (SELECT public.my_employee_ids())
      OR public.can_read_project_hours(pm.project_id)
    );
$$;

-- 3. Lançado por membro (project_timesheets, sem custo) --------------------------------------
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
    AND (
      pm.employee_id IN (SELECT public.my_employee_ids())
      OR public.can_read_project_hours(pm.project_id)
    );
$$;

-- 4. Lançado por projeto: o total da equipe para quem lê a equipe; o próprio para o membro ----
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
  LEFT JOIN public.project_members pm ON pm.id = ts.project_member_id
  WHERE ts.project_id = ANY(p_project_ids)
    AND (
      public.can_read_project_hours(ts.project_id)
      OR pm.employee_id IN (SELECT public.my_employee_ids())
    )
  GROUP BY ts.project_id;
$$;

-- 5. Relatório de horas por projeto e pessoa: o membro vê só a própria linha ------------------
--    (a tela pede timesheet-terceiro:ler; aqui fecha o caminho pela API)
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
  WITH eu AS (
    SELECT e.id FROM public.employees e WHERE e.auth_id = auth.uid()
  ), projetos AS (
    SELECT p.id, p.name, cl.company_name, public.can_read_project_hours(p.id) AS le_a_equipe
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
   WHERE (coalesce(pl.horas, 0) > 0 OR coalesce(la.horas, 0) > 0)
     AND (pr.le_a_equipe OR k.employee_id IN (SELECT eu.id FROM eu))
$$;

REVOKE ALL ON FUNCTION public.project_hours_by_person_unguarded(uuid, date, date) FROM public, anon, authenticated;

-- 6. As horas da própria pessoa, por projeto: total e do mês -------------------------------
CREATE OR REPLACE FUNCTION public.minhas_horas_nos_projetos(p_project_ids uuid[], p_ano integer, p_mes integer)
RETURNS TABLE (
  project_id       uuid,
  planejado_total  numeric,
  lancado_total    numeric,
  planejado_no_mes numeric,
  lancado_no_mes   numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH eu AS (
    SELECT e.id FROM public.employees e WHERE e.auth_id = auth.uid()
  ), planejado AS (
    SELECT a.project_id,
           sum(a.planned_hours) AS total,
           sum(a.planned_hours) FILTER (WHERE a.year = p_ano AND a.month = p_mes) AS no_mes
      FROM public.project_role_allocations a
     WHERE a.project_id = ANY(p_project_ids)
       AND a.employee_id IN (SELECT eu.id FROM eu)
     GROUP BY a.project_id
  ), lancado AS (
    SELECT ts.project_id,
           sum(ts.hours) AS total,
           sum(ts.hours) FILTER (
             WHERE ts.work_date >= make_date(p_ano, p_mes, 1)
               AND ts.work_date < (make_date(p_ano, p_mes, 1) + interval '1 month')::date
           ) AS no_mes
      FROM public.project_timesheets ts
      JOIN public.project_members pm ON pm.id = ts.project_member_id
     WHERE ts.project_id = ANY(p_project_ids)
       AND pm.employee_id IN (SELECT eu.id FROM eu)
     GROUP BY ts.project_id
  )
  SELECT pid,
         coalesce(pl.total, 0), coalesce(la.total, 0),
         coalesce(pl.no_mes, 0), coalesce(la.no_mes, 0)
    FROM unnest(p_project_ids) AS pid
    LEFT JOIN planejado pl ON pl.project_id = pid
    LEFT JOIN lancado la ON la.project_id = pid
   WHERE pl.project_id IS NOT NULL OR la.project_id IS NOT NULL
$$;

COMMENT ON FUNCTION public.minhas_horas_nos_projetos(uuid[], integer, integer) IS
  'Planejado (project_role_allocations) e lançado (project_timesheets) da PRÓPRIA pessoa, total e '
  'do mês, por projeto. Só horas, nunca custo. Card de Meus Projetos e Visão Geral do membro (US-0086).';

REVOKE ALL ON FUNCTION public.minhas_horas_nos_projetos(uuid[], integer, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.minhas_horas_nos_projetos(uuid[], integer, integer) TO authenticated;

-- 7. A equipe do projeto com o papel de cada um (sem horas, sem custo) ----------------------
CREATE OR REPLACE FUNCTION public.equipe_do_projeto(p_project_id uuid)
RETURNS TABLE (
  employee_id uuid,
  nome        text,
  cargo       text,
  foto_url    text,
  papel       text,
  gerente     boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH projeto AS (
    SELECT p.id, p.manager_id
      FROM public.projects p
     WHERE p.id = p_project_id
       AND (
         public.has_capability(auth.uid(), p.tenant_id, 'portfolio:ler')
         OR public.can_manage_project(auth.uid(), p.id)
         OR public.is_project_team_member(auth.uid(), p.id)
       )
  ), por_alocacao AS (
    SELECT DISTINCT ON (a.employee_id)
           a.employee_id, coalesce(br.role_name, a.custom_role_name) AS papel
      FROM public.project_role_allocations a
      JOIN projeto pr ON pr.id = a.project_id
      LEFT JOIN public.budget_roles br ON br.id = a.budget_role_id
     ORDER BY a.employee_id, a.year DESC, a.month DESC
  ), legado AS (
    -- Fonte legada (ADR-0006): projeto anterior ao cutover só tem project_members.
    SELECT DISTINCT ON (pm.employee_id) pm.employee_id, pm.role AS papel
      FROM public.project_members pm
      JOIN projeto pr ON pr.id = pm.project_id
     WHERE pm.employee_id IS NOT NULL
       AND pm.employee_id NOT IN (SELECT pa.employee_id FROM por_alocacao pa)
     ORDER BY pm.employee_id, pm.created_at DESC
  ), pessoas AS (
    SELECT pa.employee_id, pa.papel FROM por_alocacao pa
    UNION ALL
    SELECT l.employee_id, l.papel FROM legado l
    UNION ALL
    SELECT pr.manager_id, NULL::text FROM projeto pr
     WHERE pr.manager_id IS NOT NULL
       AND pr.manager_id NOT IN (SELECT pa.employee_id FROM por_alocacao pa)
       AND pr.manager_id NOT IN (SELECT l.employee_id FROM legado l)
  )
  SELECT e.id, e.nome, e.cargo, e.foto_url, ps.papel,
         e.id = (SELECT pr.manager_id FROM projeto pr)
    FROM pessoas ps
    JOIN public.employees e ON e.id = ps.employee_id
   WHERE e.status IS DISTINCT FROM 'desligado'
   ORDER BY (e.id = (SELECT pr.manager_id FROM projeto pr)) DESC, e.nome
$$;

COMMENT ON FUNCTION public.equipe_do_projeto(uuid) IS
  'Quem está no projeto e o papel de cada um, sem horas e sem custo (US-0086). Para quem lê o '
  'projeto: alocado, GP, projeto:gerir-qualquer ou portfolio:ler. Projeção fixa (ADR-0020).';

REVOKE ALL ON FUNCTION public.equipe_do_projeto(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.equipe_do_projeto(uuid) TO authenticated;
