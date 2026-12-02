-- Rollback de 20261202110000_jornada_como_regra (US-0071): volta o alerta de segunda e a semana
-- pendente da 20261201170000 e tira a tolerância.

CREATE OR REPLACE FUNCTION public.semana_pendente(_employee_id uuid, _semana date)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(public.horas_esperadas_na_semana(_employee_id, _semana), 0) > 0
     AND public.horas_enviadas_na_semana(_employee_id, _semana)
         < public.horas_esperadas_na_semana(_employee_id, _semana)
$$;

-- Alerta aos gestores de projeto: quem do time não enviou a semana anterior.
CREATE OR REPLACE FUNCTION public.alertar_gestores_da_conta(_s public.timesheet_reminder_settings, _momento timestamp)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _hoje date := _momento::date;
  _semana date := _hoje - (extract(isodow FROM _hoje)::int - 1) - 7;
  _g record;
  _enviados integer := 0;
BEGIN
  IF _semana < DATE '2026-11-30' THEN
    RETURN 0;
  END IF;

  FOR _g IN
    SELECT p.manager_id, array_agg(DISTINCT e.nome ORDER BY e.nome) AS nomes
    FROM public.projects p
    JOIN public.project_members pm ON pm.project_id = p.id
    JOIN public.employees e ON e.id = pm.employee_id
    WHERE p.tenant_id = _s.tenant_id AND p.manager_id IS NOT NULL
      AND p.portfolio_stage NOT IN ('planning', 'completed')
      AND e.status = 'ativo' AND e.id <> p.manager_id
      AND public.semana_pendente(e.id, _semana)
    GROUP BY p.manager_id
  LOOP
    INSERT INTO public.lembretes_de_timesheet_enviados (tenant_id, destinatario_id, tipo, semana, momento)
    VALUES (_s.tenant_id, _g.manager_id, 'gestor', _semana, _semana::timestamp)
    ON CONFLICT DO NOTHING;
    CONTINUE WHEN NOT FOUND;

    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, title, message, action_url, metadata)
    VALUES (
      _s.tenant_id, _g.manager_id, 'timesheet_manager_alert', 'timesheet',
      'Horas da semana não enviadas',
      format('%s %s as horas da semana de %s.',
        CASE
          WHEN cardinality(_g.nomes) = 1 THEN _g.nomes[1]
          WHEN cardinality(_g.nomes) = 2 THEN _g.nomes[1] || ' e ' || _g.nomes[2]
          ELSE _g.nomes[1] || ', ' || _g.nomes[2] || ' e mais ' || (cardinality(_g.nomes) - 2)
        END,
        CASE WHEN cardinality(_g.nomes) = 1 THEN 'não enviou' ELSE 'não enviaram' END,
        to_char(_semana, 'DD/MM')),
      '/analises/horas-nao-lancadas',
      jsonb_build_object('semana', _semana, 'pessoas', to_jsonb(_g.nomes))
    );
    _enviados := _enviados + 1;
  END LOOP;
  RETURN _enviados;
END;
$$;

REVOKE ALL ON FUNCTION public.semana_pendente(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alertar_gestores_da_conta(public.timesheet_reminder_settings, timestamp) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.horas_esperadas_na_minha_semana(uuid, date);
DROP FUNCTION IF EXISTS public.texto_do_alerta_ao_gestor(text[], jsonb, date);
DROP FUNCTION IF EXISTS public.horas_em_texto(numeric);

ALTER TABLE public.timesheet_reminder_settings
  DROP CONSTRAINT IF EXISTS timesheet_reminder_settings_tolerancias_check,
  DROP COLUMN IF EXISTS fora_do_esperado_enabled,
  DROP COLUMN IF EXISTS tolerancia_abaixo_horas,
  DROP COLUMN IF EXISTS tolerancia_acima_horas;
