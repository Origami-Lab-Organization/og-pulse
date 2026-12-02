-- Rollback de 20261202222000_enviado_nao_conta_ferias_aprovadas: o enviado volta a somar todas as
-- horas travadas da semana, como na 20261201170000 (inclusive as de dias de férias aprovadas).

CREATE OR REPLACE FUNCTION public.horas_enviadas_na_semana(_employee_id uuid, _semana date)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce((
    SELECT sum(pt.hours)
    FROM public.project_timesheets pt
    JOIN public.project_members pm ON pm.id = pt.project_member_id
    WHERE pm.employee_id = _employee_id AND pt.is_locked
      AND pt.work_date BETWEEN _semana AND _semana + 6
  ), 0) + coalesce((
    SELECT sum(at.hours)
    FROM public.activity_timesheets at
    WHERE at.employee_id = _employee_id AND at.is_locked
      AND at.work_date BETWEEN _semana AND _semana + 6
  ), 0)
$$;

REVOKE ALL ON FUNCTION public.horas_enviadas_na_semana(uuid, date) FROM PUBLIC, anon, authenticated;
