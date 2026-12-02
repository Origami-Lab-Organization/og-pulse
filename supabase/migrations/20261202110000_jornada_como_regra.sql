-- US-0071 — Jornada como regra do timesheet e alerta de envio fora do esperado.
--
-- 1. Tolerância em Configurações › Alertas (horas por semana, abaixo e acima; padrão 0 = qualquer
--    diferença) e o ligado do alerta "Semana enviada fora do esperado".
-- 2. O alerta de segunda ao gestor do projeto passa a separar quem não enviou a semana anterior de
--    quem enviou abaixo ou acima do esperado, com as horas da diferença; uma notificação por gestor
--    por semana, como antes.
-- 3. Semana enviada (com horas travadas) deixa de ser "pendente": enviar abaixo do esperado agora é
--    permitido, e a pessoa não consegue mais mexer nas horas travadas.
-- 4. RPC para o diálogo de envio mostrar o esperado da própria semana (mesma conta do alerta).
--
-- Rollback: supabase/rollback/20261202110000_jornada_como_regra_rollback.sql

ALTER TABLE public.timesheet_reminder_settings
  ADD COLUMN IF NOT EXISTS fora_do_esperado_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS tolerancia_abaixo_horas numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tolerancia_acima_horas numeric(5,2) NOT NULL DEFAULT 0;

ALTER TABLE public.timesheet_reminder_settings
  DROP CONSTRAINT IF EXISTS timesheet_reminder_settings_tolerancias_check;
ALTER TABLE public.timesheet_reminder_settings
  ADD CONSTRAINT timesheet_reminder_settings_tolerancias_check
  CHECK (tolerancia_abaixo_horas >= 0 AND tolerancia_acima_horas >= 0);

COMMENT ON COLUMN public.timesheet_reminder_settings.tolerancia_abaixo_horas IS
  'Horas por semana abaixo do esperado que não avisam o gestor (US-0071). 0 = qualquer diferença.';
COMMENT ON COLUMN public.timesheet_reminder_settings.tolerancia_acima_horas IS
  'Horas por semana acima do esperado que não avisam o gestor (US-0071). 0 = qualquer diferença.';

-- Horas em texto: inteiro sem casa, fração com uma casa e vírgula.
CREATE OR REPLACE FUNCTION public.horas_em_texto(_horas numeric)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE WHEN _horas = trunc(_horas) THEN trunc(_horas)::text ELSE replace(round(_horas, 1)::text, '.', ',') END
$$;

-- Pendente: a semana tem horas esperadas e nada foi enviado.
CREATE OR REPLACE FUNCTION public.semana_pendente(_employee_id uuid, _semana date)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(public.horas_esperadas_na_semana(_employee_id, _semana), 0) > 0
     AND public.horas_enviadas_na_semana(_employee_id, _semana) = 0
$$;

REVOKE ALL ON FUNCTION public.semana_pendente(uuid, date) FROM PUBLIC, anon, authenticated;

-- Texto do alerta ao gestor: quem não enviou e quem enviou fora do esperado.
CREATE OR REPLACE FUNCTION public.texto_do_alerta_ao_gestor(_nomes text[], _fora jsonb, _semana date)
RETURNS TABLE (titulo text, mensagem text)
LANGUAGE sql
IMMUTABLE
AS $$
  WITH f AS (
    SELECT string_agg(
             (x ->> 'nome') || ' ' || public.horas_em_texto(abs((x ->> 'diferenca')::numeric)) || 'h '
             || CASE WHEN (x ->> 'diferenca')::numeric < 0 THEN 'abaixo' ELSE 'acima' END,
             ', ' ORDER BY x ->> 'nome') FILTER (WHERE o <= 3) AS lista,
           count(*) AS total
    FROM jsonb_array_elements(coalesce(_fora, '[]'::jsonb)) WITH ORDINALITY AS a(x, o)
  )
  SELECT
    CASE WHEN cardinality(_nomes) > 0 THEN 'Horas da semana não enviadas' ELSE 'Horas da semana fora do esperado' END,
    concat_ws(' ',
      CASE WHEN cardinality(_nomes) > 0 THEN format('%s %s as horas da semana de %s.',
        CASE
          WHEN cardinality(_nomes) = 1 THEN _nomes[1]
          WHEN cardinality(_nomes) = 2 THEN _nomes[1] || ' e ' || _nomes[2]
          ELSE _nomes[1] || ', ' || _nomes[2] || ' e mais ' || (cardinality(_nomes) - 2)
        END,
        CASE WHEN cardinality(_nomes) = 1 THEN 'não enviou' ELSE 'não enviaram' END,
        to_char(_semana, 'DD/MM')) END,
      CASE WHEN f.total > 0 THEN format('Fora do esperado na semana de %s: %s%s.',
        to_char(_semana, 'DD/MM'), f.lista,
        CASE WHEN f.total > 3 THEN ' e mais ' || (f.total - 3) ELSE '' END) END)
  FROM f
$$;

-- Alerta aos gestores de projeto: quem do time não enviou a semana anterior e quem enviou abaixo
-- ou acima do esperado além da tolerância. Uma notificação por gestor por semana.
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
  _t record;
  _enviados integer := 0;
BEGIN
  IF _semana < DATE '2026-11-30' THEN
    RETURN 0;
  END IF;

  FOR _g IN
    WITH pessoas AS (
      SELECT DISTINCT p.manager_id, e.id, e.nome,
             coalesce(public.horas_esperadas_na_semana(e.id, _semana), 0) AS esperadas,
             public.horas_enviadas_na_semana(e.id, _semana) AS enviadas
      FROM public.projects p
      JOIN public.project_members pm ON pm.project_id = p.id
      JOIN public.employees e ON e.id = pm.employee_id
      WHERE p.tenant_id = _s.tenant_id AND p.manager_id IS NOT NULL
        AND p.portfolio_stage NOT IN ('planning', 'completed')
        AND e.status = 'ativo' AND e.id <> p.manager_id
    ),
    situacao AS (
      SELECT manager_id, nome, enviadas - esperadas AS diferenca,
             esperadas > 0 AND enviadas = 0 AS nao_enviou,
             _s.fora_do_esperado_enabled AND enviadas > 0 AND (
               esperadas - enviadas > _s.tolerancia_abaixo_horas OR enviadas - esperadas > _s.tolerancia_acima_horas
             ) AS fora
      FROM pessoas
    )
    SELECT manager_id,
           coalesce(array_agg(nome ORDER BY nome) FILTER (WHERE nao_enviou), '{}') AS nomes,
           jsonb_agg(jsonb_build_object('nome', nome, 'diferenca', diferenca) ORDER BY nome) FILTER (WHERE fora) AS fora
    FROM situacao
    GROUP BY manager_id
    HAVING bool_or(nao_enviou) OR bool_or(fora)
  LOOP
    INSERT INTO public.lembretes_de_timesheet_enviados (tenant_id, destinatario_id, tipo, semana, momento)
    VALUES (_s.tenant_id, _g.manager_id, 'gestor', _semana, _semana::timestamp)
    ON CONFLICT DO NOTHING;
    CONTINUE WHEN NOT FOUND;

    SELECT * INTO _t FROM public.texto_do_alerta_ao_gestor(_g.nomes, _g.fora, _semana);
    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, title, message, action_url, metadata)
    VALUES (
      _s.tenant_id, _g.manager_id, 'timesheet_manager_alert', 'timesheet',
      _t.titulo, _t.mensagem,
      '/analises/horas-nao-lancadas',
      jsonb_build_object('semana', _semana, 'pessoas', to_jsonb(_g.nomes), 'fora_do_esperado', coalesce(_g.fora, '[]'::jsonb))
    );
    _enviados := _enviados + 1;
  END LOOP;
  RETURN _enviados;
END;
$$;

REVOKE ALL ON FUNCTION public.alertar_gestores_da_conta(public.timesheet_reminder_settings, timestamp) FROM PUBLIC, anon, authenticated;

-- O esperado da própria semana, para o diálogo de envio. Só a própria pessoa.
CREATE OR REPLACE FUNCTION public.horas_esperadas_na_minha_semana(p_employee_id uuid, p_semana date)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.employees e WHERE e.id = p_employee_id AND e.auth_id = auth.uid()) THEN
    RAISE EXCEPTION 'Só a própria pessoa vê o esperado da semana.' USING ERRCODE = '42501';
  END IF;
  RETURN coalesce(public.horas_esperadas_na_semana(p_employee_id, p_semana), 0);
END;
$$;

REVOKE ALL ON FUNCTION public.horas_esperadas_na_minha_semana(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.horas_esperadas_na_minha_semana(uuid, date) TO authenticated;
