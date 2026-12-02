-- US-0071 (correção da revisão do PR #145): o enviado da semana não conta os dias de férias aprovadas.
--
-- O esperado (horas_esperadas_na_semana) já tira os dias cobertos por férias aprovadas
-- (vacation_requests com status 'approved'), mas o enviado somava todas as horas travadas da semana,
-- inclusive as lançadas na atividade padrão "Férias" (#138). Com 3 dias de férias, 24h em "Férias" e
-- 16h em projeto, o esperado era 16h e o enviado 40h: o gestor recebia "24h acima". Com a semana toda
-- de férias, esperado 0 e "40h acima".
--
-- Regra: enviado e esperado contam os mesmos dias. Hora travada em dia coberto por férias aprovadas da
-- pessoa (a mesma fonte e a mesma condição do esperado) não entra no enviado, seja de projeto ou de
-- atividade interna. Atestado médico não muda: o esperado não o desconta, então o enviado também não.
--
-- Quem usa: alertar_gestores_da_conta (diferença e "não enviou"), semana_pendente e
-- lembrar_pessoas_da_conta. Quem travou só horas em dias de férias numa semana com dias úteis a
-- trabalhar passa a contar como "não enviou" esses dias.
--
-- Assinatura, SECURITY DEFINER, search_path e acessos iguais aos da 20261201170000.
--
-- Rollback: supabase/rollback/20261202222000_enviado_nao_conta_ferias_aprovadas_rollback.sql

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
      AND NOT EXISTS (
        SELECT 1 FROM public.vacation_requests v
        WHERE v.employee_id = _employee_id AND v.status = 'approved'
          AND pt.work_date BETWEEN v.start_date AND v.end_date
      )
  ), 0) + coalesce((
    SELECT sum(at.hours)
    FROM public.activity_timesheets at
    WHERE at.employee_id = _employee_id AND at.is_locked
      AND at.work_date BETWEEN _semana AND _semana + 6
      AND NOT EXISTS (
        SELECT 1 FROM public.vacation_requests v
        WHERE v.employee_id = _employee_id AND v.status = 'approved'
          AND at.work_date BETWEEN v.start_date AND v.end_date
      )
  ), 0)
$$;

REVOKE ALL ON FUNCTION public.horas_enviadas_na_semana(uuid, date) FROM PUBLIC, anon, authenticated;
