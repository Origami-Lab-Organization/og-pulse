-- US-0066, parte 3b — padrões da rotina da conta (cenários 6, 7 e 7b; o 8 já atende).
--
-- 1. Feriados nacionais automáticos (decisão do Victor, 01/12/2026): o Pulse cria os nacionais de
--    cada ano, um registro por feriado por ano, marcado com a chave do feriado
--    (`company_holidays.feriado_nacional`). O admin pode mudar a data dentro do ano (o combinado
--    com a equipe) ou desligar, mas não apagar nem renomear; o Pulse nunca recria um nacional que
--    já tem registro naquele ano. Os fixos nacionais que as contas tinham (recorrentes) viram um
--    registro por ano, de 2024 ao ano seguinte, com o mesmo ligado/desligado.
-- 2. Conta nova nasce com as atividades internas padrão e os lembretes ligados.
-- 3. Lembretes de timesheet passam a disparar, no fuso da empresa: a partir do dia e hora
--    configurados (sexta 16h), a pessoa recebe notificação a cada dia útil às 9h e na hora
--    configurada até enviar a semana com as horas esperadas; o gestor do projeto recebe o
--    alerta no dia e hora configurados (segunda 9h). Horários passam de UTC para o fuso da empresa.
--
-- Rollback: supabase/rollback/20261201170000_padroes_da_rotina_rollback.sql

-- ---------------------------------------------------------------------------------------------
-- 1. Feriados nacionais automáticos
-- ---------------------------------------------------------------------------------------------

ALTER TABLE public.company_holidays
  ADD COLUMN IF NOT EXISTS feriado_nacional text;

ALTER TABLE public.company_holidays
  DROP CONSTRAINT IF EXISTS company_holidays_feriado_nacional_por_ano;
ALTER TABLE public.company_holidays
  ADD CONSTRAINT company_holidays_feriado_nacional_por_ano
  CHECK (feriado_nacional IS NULL OR (holiday_type = 'floating' AND reference_year IS NOT NULL AND specific_date IS NOT NULL));

CREATE UNIQUE INDEX IF NOT EXISTS company_holidays_um_nacional_por_ano
  ON public.company_holidays (tenant_id, feriado_nacional, reference_year)
  WHERE feriado_nacional IS NOT NULL;

COMMENT ON COLUMN public.company_holidays.feriado_nacional IS
  'Chave do feriado nacional que o Pulse cria todo ano (US-0066). A data pode mudar dentro do ano e o registro pode ser desligado; não se apaga.';

-- Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano).
CREATE OR REPLACE FUNCTION public.domingo_de_pascoa(_ano int)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  a int := _ano % 19;
  b int := _ano / 100;
  c int := _ano % 100;
  d int := b / 4;
  e int := b % 4;
  f int := (b + 8) / 25;
  g int := (b - f + 1) / 3;
  h int := (19 * a + b - d - g + 15) % 30;
  i int := c / 4;
  k int := c % 4;
  l int := (32 + 2 * e + 2 * i - h - k) % 7;
  m int := (a + 11 * h + 22 * l) / 451;
BEGIN
  RETURN make_date(_ano, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
END;
$$;

-- Os nacionais de um ano: chave, nome e data. Inclui a Consciência Negra (Lei 14.759/2023) e o
-- Carnaval (ponto facultativo nacional, que a história trata como feriado).
CREATE OR REPLACE FUNCTION public.feriados_nacionais(_ano int)
RETURNS TABLE (chave text, nome text, data date)
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT f.chave, f.nome, make_date(_ano, f.mes, f.dia)
  FROM (VALUES
    ('confraternizacao', 'Confraternização Universal', 1, 1),
    ('tiradentes', 'Tiradentes', 21, 4),
    ('trabalho', 'Dia do Trabalho', 1, 5),
    ('independencia', 'Independência do Brasil', 7, 9),
    ('aparecida', 'Nossa Senhora Aparecida', 12, 10),
    ('finados', 'Finados', 2, 11),
    ('republica', 'Proclamação da República', 15, 11),
    ('consciencia_negra', 'Consciência Negra', 20, 11),
    ('natal', 'Natal', 25, 12)
  ) AS f(chave, nome, dia, mes)
  UNION ALL
  SELECT m.chave, m.nome, public.domingo_de_pascoa(_ano) + m.desvio
  FROM (VALUES
    ('carnaval_segunda', 'Carnaval (Segunda)', -48),
    ('carnaval_terca', 'Carnaval (Terça)', -47),
    ('sexta_santa', 'Sexta-feira Santa', -2),
    ('corpus_christi', 'Corpus Christi', 60)
  ) AS m(chave, nome, desvio)
$$;

-- Quem mexe no que o Pulse controla: o próprio Pulse (marca de sessão), sessão direta no banco e
-- service role.
CREATE OR REPLACE FUNCTION public.eh_mexida_interna_em_feriado()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') IN ('', 'service_role')
      OR coalesce(current_setting('pulse.feriado_nacional', true), '') = 'on'
$$;

-- Garante os nacionais de um ano numa conta. Se já existe o registro daquele nacional no ano
-- (mesmo com a data mudada ou desligado), nada acontece. Se existe um feriado avulso na mesma
-- data, ele passa a ser o nacional (o mais parecido no nome primeiro). Senão, cria.
CREATE OR REPLACE FUNCTION public.garantir_feriados_nacionais(_tenant_id uuid, _ano int)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _f record;
  _avulso uuid;
BEGIN
  PERFORM set_config('pulse.feriado_nacional', 'on', true);
  FOR _f IN SELECT * FROM public.feriados_nacionais(_ano) LOOP
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.company_holidays
      WHERE tenant_id = _tenant_id AND feriado_nacional = _f.chave AND reference_year = _ano
    );
    SELECT id INTO _avulso
    FROM public.company_holidays
    WHERE tenant_id = _tenant_id AND feriado_nacional IS NULL
      AND holiday_type IN ('floating', 'one_time') AND specific_date = _f.data
    ORDER BY (name = _f.nome) DESC, created_at
    LIMIT 1;
    IF _avulso IS NOT NULL THEN
      UPDATE public.company_holidays
      SET feriado_nacional = _f.chave, holiday_type = 'floating', reference_year = _ano, name = _f.nome, updated_at = now()
      WHERE id = _avulso;
    ELSE
      INSERT INTO public.company_holidays (tenant_id, name, holiday_type, specific_date, reference_year, feriado_nacional)
      VALUES (_tenant_id, _f.nome, 'floating', _f.data, _ano, _f.chave);
    END IF;
  END LOOP;
  PERFORM set_config('pulse.feriado_nacional', 'off', true);
END;
$$;

REVOKE ALL ON FUNCTION public.garantir_feriados_nacionais(uuid, int) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.garantir_feriados_nacionais_de_todas_as_contas()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _t uuid;
  _ano int := extract(year FROM (now() AT TIME ZONE 'America/Sao_Paulo'))::int;
BEGIN
  FOR _t IN SELECT id FROM public.tenants LOOP
    PERFORM public.garantir_feriados_nacionais(_t, _ano);
    PERFORM public.garantir_feriados_nacionais(_t, _ano + 1);
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.garantir_feriados_nacionais_de_todas_as_contas() FROM PUBLIC, anon, authenticated;

-- Guarda do nacional: a conta muda a data (dentro do ano) e o ligado/desligado; não apaga, não
-- renomeia, não cria nacional. O autocadastro (service role) ainda semeia os 12 antigos: os que
-- caem em data de nacional são ignorados em silêncio, para não duplicar.
CREATE OR REPLACE FUNCTION public.company_holidays_guarda_nacional()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF coalesce(current_setting('pulse.feriado_nacional', true), '') = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.feriado_nacional IS NOT NULL AND NOT public.eh_mexida_interna_em_feriado() THEN
      RAISE EXCEPTION 'Feriado nacional não se apaga; desligue ou mude a data.' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF public.eh_mexida_interna_em_feriado() THEN
    -- Autocadastro: feriado avulso em data de nacional não entra (o nacional já existe ou vai existir).
    IF TG_OP = 'INSERT' AND NEW.feriado_nacional IS NULL AND (
      (NEW.holiday_type = 'fixed' AND EXISTS (
        SELECT 1 FROM public.feriados_nacionais(2000) f
        WHERE extract(day FROM f.data) = NEW.fixed_day AND extract(month FROM f.data) = NEW.fixed_month
          AND f.chave NOT IN ('carnaval_segunda', 'carnaval_terca', 'sexta_santa', 'corpus_christi')))
      OR (NEW.holiday_type <> 'fixed' AND NEW.specific_date IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.feriados_nacionais(extract(year FROM NEW.specific_date)::int) f WHERE f.data = NEW.specific_date))
    ) THEN
      RETURN NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' AND NEW.feriado_nacional IS NOT NULL THEN
    RAISE EXCEPTION 'Feriado nacional só o Pulse cria.' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND (OLD.feriado_nacional IS NOT NULL OR NEW.feriado_nacional IS NOT NULL) THEN
    IF NEW.feriado_nacional IS DISTINCT FROM OLD.feriado_nacional
       OR NEW.name IS DISTINCT FROM OLD.name
       OR NEW.holiday_type IS DISTINCT FROM OLD.holiday_type
       OR NEW.reference_year IS DISTINCT FROM OLD.reference_year
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
      RAISE EXCEPTION 'No feriado nacional só a data e o ligado/desligado mudam.' USING ERRCODE = '42501';
    END IF;
    IF extract(year FROM NEW.specific_date)::int <> NEW.reference_year THEN
      RAISE EXCEPTION 'A data do feriado nacional fica dentro de %.', NEW.reference_year USING ERRCODE = '22023';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_company_holidays_guarda_nacional ON public.company_holidays;
CREATE TRIGGER trg_company_holidays_guarda_nacional
  BEFORE INSERT OR UPDATE OR DELETE ON public.company_holidays
  FOR EACH ROW EXECUTE FUNCTION public.company_holidays_guarda_nacional();

-- Contas atuais: os fixos nacionais (recorrentes) viram um registro por ano, de 2024 ao ano seguinte,
-- com o mesmo ligado/desligado; os avulsos em data de nacional passam a ser o nacional; o que falta
-- em 2026 e 2027 entra.
DO $do$
DECLARE
  _fixo record;
  _ano int;
  _f record;
  _ano_atual int := extract(year FROM (now() AT TIME ZONE 'America/Sao_Paulo'))::int;
BEGIN
  PERFORM set_config('pulse.feriado_nacional', 'on', true);
  FOR _fixo IN
    SELECT h.*, f.chave, f.nome AS nome_nacional
    FROM public.company_holidays h
    JOIN public.feriados_nacionais(2000) f
      ON h.holiday_type = 'fixed' AND h.fixed_day = extract(day FROM f.data) AND h.fixed_month = extract(month FROM f.data)
    WHERE f.chave NOT IN ('carnaval_segunda', 'carnaval_terca', 'sexta_santa', 'corpus_christi')
  LOOP
    FOR _ano IN 2024.._ano_atual + 1 LOOP
      INSERT INTO public.company_holidays (tenant_id, name, holiday_type, specific_date, reference_year, feriado_nacional, is_active)
      VALUES (_fixo.tenant_id, _fixo.nome_nacional, 'floating', make_date(_ano, _fixo.fixed_month, _fixo.fixed_day), _ano, _fixo.chave, _fixo.is_active)
      ON CONFLICT (tenant_id, feriado_nacional, reference_year) WHERE feriado_nacional IS NOT NULL DO NOTHING;
    END LOOP;
    DELETE FROM public.company_holidays WHERE id = _fixo.id;
  END LOOP;

  FOR _ano IN 2024.._ano_atual + 1 LOOP
    FOR _f IN SELECT id FROM public.tenants LOOP
      IF _ano >= _ano_atual THEN
        PERFORM public.garantir_feriados_nacionais(_f.id, _ano);
      ELSE
        -- Anos passados: só reconhece os avulsos que já existem, sem criar.
        PERFORM set_config('pulse.feriado_nacional', 'on', true);
        UPDATE public.company_holidays h
        SET feriado_nacional = n.chave, holiday_type = 'floating', reference_year = _ano, name = n.nome, updated_at = now()
        FROM public.feriados_nacionais(_ano) n
        WHERE h.tenant_id = _f.id AND h.feriado_nacional IS NULL
          AND h.holiday_type IN ('floating', 'one_time') AND h.specific_date = n.data
          AND NOT EXISTS (
            SELECT 1 FROM public.company_holidays x
            WHERE x.tenant_id = _f.id AND x.feriado_nacional = n.chave AND x.reference_year = _ano
          )
          AND h.id = (
            SELECT y.id FROM public.company_holidays y
            WHERE y.tenant_id = _f.id AND y.feriado_nacional IS NULL AND y.specific_date = n.data
            ORDER BY (y.name = n.nome) DESC, y.created_at LIMIT 1
          );
      END IF;
    END LOOP;
  END LOOP;
  PERFORM set_config('pulse.feriado_nacional', 'off', true);
END
$do$;

-- ---------------------------------------------------------------------------------------------
-- 2. Atividades internas e lembretes da conta nova
-- ---------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.seed_tenant_activity_types(_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.activity_types WHERE tenant_id = _tenant_id) THEN
    RETURN;
  END IF;
  INSERT INTO public.activity_types (tenant_id, name, is_active, applies_to_all)
  SELECT _tenant_id, n, true, true
  FROM unnest(ARRAY['Administrativo', 'Atestado médico', 'Férias', 'Comercial', 'Marketing']) AS n;
END;
$$;

CREATE OR REPLACE FUNCTION public.seed_tenant_reminder_settings(_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.timesheet_reminder_settings (tenant_id)
  VALUES (_tenant_id)
  ON CONFLICT (tenant_id) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.seed_tenant_activity_types(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.seed_tenant_reminder_settings(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.seed_tenant_defaults(_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _ano int := extract(year FROM (now() AT TIME ZONE 'America/Sao_Paulo'))::int;
BEGIN
  PERFORM public.seed_tenant_roles(_tenant_id);
  PERFORM public.seed_tenant_cost_centers(_tenant_id);
  PERFORM public.seed_tenant_service_lines(_tenant_id);
  PERFORM public.seed_tenant_payroll_profile(_tenant_id);
  PERFORM public.seed_tenant_activity_types(_tenant_id);
  PERFORM public.seed_tenant_reminder_settings(_tenant_id);
  PERFORM public.garantir_feriados_nacionais(_tenant_id, _ano);
  PERFORM public.garantir_feriados_nacionais(_tenant_id, _ano + 1);
END;
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. Lembretes de timesheet no fuso da empresa
-- ---------------------------------------------------------------------------------------------

ALTER TABLE public.timesheet_reminder_settings
  ADD COLUMN IF NOT EXISTS manager_alert_day integer NOT NULL DEFAULT 1
    CONSTRAINT timesheet_reminder_settings_manager_alert_day_check CHECK (manager_alert_day BETWEEN 1 AND 7);

ALTER TABLE public.timesheet_reminder_settings
  ALTER COLUMN employee_reminder_time SET DEFAULT '16:00',
  ALTER COLUMN manager_alert_time SET DEFAULT '09:00';

COMMENT ON COLUMN public.timesheet_reminder_settings.employee_reminder_time IS
  'Hora do primeiro lembrete, no fuso da empresa (tenants.fuso_horario). Antes de US-0066 era UTC e nunca disparou.';
COMMENT ON COLUMN public.timesheet_reminder_settings.manager_alert_day IS
  'Dia do alerta ao gestor, 1 = segunda … 7 = domingo (ISO).';

-- Os valores antigos eram o padrão em UTC e nunca dispararam (não havia agendamento).
UPDATE public.timesheet_reminder_settings
SET employee_reminder_time = '16:00', manager_alert_time = '09:00', updated_at = now()
WHERE employee_reminder_time = '08:00' AND manager_alert_time = '15:00';

SELECT public.seed_tenant_reminder_settings(id) FROM public.tenants;

-- Registro do que já foi enviado: um lembrete por pessoa por horário, um alerta por gestor por semana.
CREATE TABLE IF NOT EXISTS public.lembretes_de_timesheet_enviados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  destinatario_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('pessoa', 'gestor')),
  semana date NOT NULL,
  momento timestamp NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (destinatario_id, tipo, momento)
);

ALTER TABLE public.lembretes_de_timesheet_enviados ENABLE ROW LEVEL SECURITY;
-- Sem policy: só as funções definer abaixo leem e escrevem.

-- Dia útil da conta: segunda a sexta, fora dos feriados ativos.
CREATE OR REPLACE FUNCTION public.eh_dia_util_da_conta(_tenant_id uuid, _dia date)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT extract(isodow FROM _dia) < 6
     AND NOT EXISTS (
       SELECT 1 FROM public.company_holidays h
       WHERE h.tenant_id = _tenant_id AND h.is_active
         AND (
           (h.holiday_type = 'fixed' AND h.fixed_day = extract(day FROM _dia) AND h.fixed_month = extract(month FROM _dia))
           OR (h.holiday_type <> 'fixed' AND h.specific_date = _dia)
         )
     )
$$;

-- Horas esperadas da pessoa na semana: jornada × dias úteis, desde a admissão, fora das férias aprovadas.
CREATE OR REPLACE FUNCTION public.horas_esperadas_na_semana(_employee_id uuid, _semana date)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(e.jornada_diaria, 0) * count(d.dia)
  FROM public.employees e
  CROSS JOIN LATERAL generate_series(_semana::timestamp, (_semana + 4)::timestamp, interval '1 day') AS d(dia)
  WHERE e.id = _employee_id
    AND (e.data_admissao IS NULL OR d.dia::date >= e.data_admissao)
    AND public.eh_dia_util_da_conta(e.tenant_id, d.dia::date)
    AND NOT EXISTS (
      SELECT 1 FROM public.vacation_requests v
      WHERE v.employee_id = e.id AND v.status = 'approved'
        AND d.dia::date BETWEEN v.start_date AND v.end_date
    )
  GROUP BY e.jornada_diaria
$$;

-- Horas enviadas (travadas) da pessoa na semana, em projetos e em atividades internas.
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

REVOKE ALL ON FUNCTION public.eh_dia_util_da_conta(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.horas_esperadas_na_semana(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.horas_enviadas_na_semana(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.semana_pendente(uuid, date) FROM PUBLIC, anon, authenticated;

-- Lembretes às pessoas de uma conta, no horário `_momento` (hora local da empresa).
-- Semanas consideradas: a atual e a anterior, a partir da semana de 30/11/2026 (início dos
-- lembretes), cada uma só depois do primeiro lembrete (dia e hora configurados).
CREATE OR REPLACE FUNCTION public.lembrar_pessoas_da_conta(_s public.timesheet_reminder_settings, _momento timestamp)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _hoje date := _momento::date;
  _semana_atual date := _hoje - (extract(isodow FROM _hoje)::int - 1);
  _p record;
  _semana date;
  _faltam numeric;
  _enviados integer := 0;
BEGIN
  FOR _p IN
    SELECT e.id
    FROM public.employees e
    WHERE e.tenant_id = _s.tenant_id AND e.status = 'ativo' AND e.auth_id IS NOT NULL
      AND coalesce(e.jornada_diaria, 0) > 0
  LOOP
    SELECT s.semana INTO _semana
    FROM (VALUES (_semana_atual - 7), (_semana_atual)) AS s(semana)
    WHERE s.semana >= DATE '2026-11-30'
      AND _momento >= (s.semana + (_s.employee_reminder_day - 1)) + _s.employee_reminder_time
      AND public.semana_pendente(_p.id, s.semana)
    ORDER BY s.semana
    LIMIT 1;

    CONTINUE WHEN _semana IS NULL;

    INSERT INTO public.lembretes_de_timesheet_enviados (tenant_id, destinatario_id, tipo, semana, momento)
    VALUES (_s.tenant_id, _p.id, 'pessoa', _semana, _momento)
    ON CONFLICT DO NOTHING;
    CONTINUE WHEN NOT FOUND;

    _faltam := public.horas_esperadas_na_semana(_p.id, _semana) - public.horas_enviadas_na_semana(_p.id, _semana);
    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, title, message, action_url, metadata)
    VALUES (
      _s.tenant_id, _p.id, 'timesheet_reminder', 'timesheet',
      'Envie suas horas da semana',
      format('Faltam %s h para fechar a semana de %s.',
        CASE WHEN _faltam = trunc(_faltam) THEN trunc(_faltam)::text ELSE replace(round(_faltam, 1)::text, '.', ',') END,
        to_char(_semana, 'DD/MM')),
      '/my-timesheet?week=' || to_char(_semana, 'YYYY-MM-DD'),
      jsonb_build_object('semana', _semana)
    );
    _enviados := _enviados + 1;
  END LOOP;
  RETURN _enviados;
END;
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

-- O cron chama a cada 15 minutos. Em cada conta, olha a hora local: o horário de lembrete mais
-- recente de hoje que já passou (9h ou a hora configurada) e, no dia do alerta, o alerta.
-- O registro de enviados garante uma vez só, mesmo com atraso do cron.
CREATE OR REPLACE FUNCTION public.enviar_lembretes_de_timesheet()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _s public.timesheet_reminder_settings;
  _agora timestamp;
  _horario time;
  _total integer := 0;
BEGIN
  FOR _s IN
    SELECT r.* FROM public.timesheet_reminder_settings r
    JOIN public.tenants t ON t.id = r.tenant_id
    WHERE public.tenant_is_active(t.id)
  LOOP
    SELECT now() AT TIME ZONE t.fuso_horario INTO _agora FROM public.tenants t WHERE t.id = _s.tenant_id;
    CONTINUE WHEN NOT public.eh_dia_util_da_conta(_s.tenant_id, _agora::date);

    IF _s.employee_reminder_enabled THEN
      SELECT max(h) INTO _horario
      FROM unnest(ARRAY[time '09:00', _s.employee_reminder_time]) AS h
      WHERE h <= _agora::time;
      IF _horario IS NOT NULL THEN
        _total := _total + public.lembrar_pessoas_da_conta(_s, _agora::date + _horario);
      END IF;
    END IF;

    IF _s.manager_alert_enabled
       AND extract(isodow FROM _agora) = _s.manager_alert_day
       AND _agora::time >= _s.manager_alert_time THEN
      _total := _total + public.alertar_gestores_da_conta(_s, _agora);
    END IF;
  END LOOP;
  RETURN _total;
END;
$$;

REVOKE ALL ON FUNCTION public.lembrar_pessoas_da_conta(public.timesheet_reminder_settings, timestamp) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alertar_gestores_da_conta(public.timesheet_reminder_settings, timestamp) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enviar_lembretes_de_timesheet() FROM PUBLIC, anon, authenticated;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('enviar-lembretes-de-timesheet')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'enviar-lembretes-de-timesheet');
    PERFORM cron.schedule('enviar-lembretes-de-timesheet', '*/15 * * * *', 'select public.enviar_lembretes_de_timesheet()');

    PERFORM cron.unschedule('garantir-feriados-nacionais-mensal')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'garantir-feriados-nacionais-mensal');
    PERFORM cron.schedule('garantir-feriados-nacionais-mensal', '20 3 1 * *', 'select public.garantir_feriados_nacionais_de_todas_as_contas()');
  END IF;
END
$do$;
