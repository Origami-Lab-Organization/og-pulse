-- US-0070 — Encargos com vigência (ADR-0036 aplicada aos encargos da folha).
--
-- `payroll_profiles` deixa de ser uma linha por conta e vira o histórico: cada linha é uma versão
-- com o dia em que passa a valer (`effective_from`) e quem gravou (`created_by`). Salvar de novo na
-- mesma data corrige a versão do dia. A linha atual de cada conta retroage a 1900-01-01, então o
-- que a conta vê hoje não muda.
--
-- Ler é sempre ler por data: `payroll_profile_at(tenant, data)`. A Folha de cada mês usa a versão
-- vigente no último dia do mês; a rescisão, a da data dela.
--
-- O recálculo do custo das pessoas a partir da vigência grava nas versões do funcionário pela RPC
-- `aplicar_encargos_nas_versoes`: a versão que cobre a vigência é partida nela, as seguintes são
-- atualizadas, e as anteriores não mudam; depois os custos por hora dos projetos são refeitos a
-- partir das versões (`recalculate_employee_cost_snapshots`), então o passado fica.
--
-- Rollback: supabase/rollback/20261202120000_encargos_com_vigencia_rollback.sql

-- 1. As colunas: a linha que existe retroage ao início; versão nova nasce hoje.
ALTER TABLE public.payroll_profiles
  ADD COLUMN IF NOT EXISTS effective_from date NOT NULL DEFAULT DATE '1900-01-01',
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.employees(id) ON DELETE SET NULL;

ALTER TABLE public.payroll_profiles
  ALTER COLUMN effective_from SET DEFAULT CURRENT_DATE;

COMMENT ON COLUMN public.payroll_profiles.effective_from IS
  'Dia a partir do qual esta versão dos encargos vale (US-0070). Ler pela versão vigente na data (public.payroll_profile_at).';
COMMENT ON COLUMN public.payroll_profiles.created_by IS
  'Quem gravou esta versão. NULL na semente da conta e nas versões anteriores à US-0070.';

-- 2. Uma linha por conta vira uma por conta e dia de vigência.
ALTER TABLE public.payroll_profiles
  DROP CONSTRAINT IF EXISTS payroll_profiles_tenant_id_key;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payroll_profiles_tenant_vigencia_key') THEN
    ALTER TABLE public.payroll_profiles
      ADD CONSTRAINT payroll_profiles_tenant_vigencia_key UNIQUE (tenant_id, effective_from);
  END IF;
END $$;

-- 3. A versão vigente numa data. INVOKER: a RLS de leitura (parametro-folha:ler) vale.
CREATE OR REPLACE FUNCTION public.payroll_profile_at(p_tenant_id uuid, p_on date)
RETURNS SETOF public.payroll_profiles
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT pp.*
    FROM public.payroll_profiles pp
   WHERE pp.tenant_id = p_tenant_id
     AND pp.effective_from <= p_on
   ORDER BY pp.effective_from DESC
   LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.payroll_profile_at(uuid, date) TO authenticated;

-- 4. Semente da conta nova: a primeira versão vale desde o início.
CREATE OR REPLACE FUNCTION public.seed_tenant_payroll_profile(_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.payroll_profiles WHERE tenant_id = _tenant_id) THEN
    RETURN;
  END IF;

  INSERT INTO public.payroll_profiles (
    tenant_id, effective_from,
    fgts_rate_clt, fgts_rate_apprentice, fgts_prolabore_rate,
    inss_patronal_rate, inss_patronal_prolabore_rate,
    rat_rate, terceiros_rate, outros_rate,
    apply_fgts_on_13th, apply_inss_on_13th, apply_rat_on_13th,
    apply_terceiros_on_13th, apply_outros_on_13th,
    apply_fgts_on_vacation, apply_inss_on_vacation, apply_rat_on_vacation,
    apply_terceiros_on_vacation, apply_outros_on_vacation
  ) VALUES (
    _tenant_id, DATE '1900-01-01',
    0.08, 0.02, 0,
    0, 0,
    0, 0, 0,
    true, false, false,
    false, false,
    true, false, false,
    false, false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.seed_tenant_payroll_profile(uuid) FROM PUBLIC, anon, authenticated;

-- 5. Escolher o regime grava uma versão a partir de hoje (Brasília), a partir da vigente, em vez de
--    reescrever o perfil. Na mesma data, corrige a versão do dia.
CREATE OR REPLACE FUNCTION public.escolher_regime_tributario(_tenant_id uuid, _regime text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _cheio boolean := _regime IN ('presumido', 'real');
  _hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  _quem uuid;
BEGIN
  IF NOT public.has_capability(auth.uid(), _tenant_id, 'configuracao:editar') THEN
    RAISE EXCEPTION 'Sem permissão para mudar o regime desta conta.' USING ERRCODE = '42501';
  END IF;
  IF _regime NOT IN ('simples', 'presumido', 'real') THEN
    RAISE EXCEPTION 'Regime tributário inválido: %', _regime USING ERRCODE = '22023';
  END IF;

  UPDATE public.tenants SET regime_tributario = _regime WHERE id = _tenant_id;

  PERFORM public.seed_tenant_payroll_profile(_tenant_id);
  SELECT e.id INTO _quem FROM public.employees e WHERE e.auth_id = auth.uid() AND e.tenant_id = _tenant_id LIMIT 1;

  INSERT INTO public.payroll_profiles (
    tenant_id, effective_from, created_by,
    fgts_rate_clt, fgts_rate_apprentice, fgts_prolabore_rate,
    inss_patronal_rate, inss_patronal_prolabore_rate,
    rat_rate, terceiros_rate, outros_rate,
    apply_fgts_on_13th, apply_inss_on_13th, apply_rat_on_13th,
    apply_terceiros_on_13th, apply_outros_on_13th,
    apply_fgts_on_vacation, apply_inss_on_vacation, apply_rat_on_vacation,
    apply_terceiros_on_vacation, apply_outros_on_vacation
  )
  SELECT _tenant_id, _hoje, _quem,
         0.08, v.fgts_rate_apprentice, v.fgts_prolabore_rate,
         CASE WHEN _cheio THEN 0.20 ELSE 0 END, CASE WHEN _cheio THEN 0.20 ELSE 0 END,
         CASE WHEN _cheio THEN 0.02 ELSE 0 END, CASE WHEN _cheio THEN 0.058 ELSE 0 END, v.outros_rate,
         v.apply_fgts_on_13th, v.apply_inss_on_13th, v.apply_rat_on_13th,
         v.apply_terceiros_on_13th, v.apply_outros_on_13th,
         v.apply_fgts_on_vacation, v.apply_inss_on_vacation, v.apply_rat_on_vacation,
         v.apply_terceiros_on_vacation, v.apply_outros_on_vacation
  FROM public.payroll_profile_at(_tenant_id, _hoje) v
  ON CONFLICT (tenant_id, effective_from) DO UPDATE
  SET inss_patronal_rate           = EXCLUDED.inss_patronal_rate,
      rat_rate                     = EXCLUDED.rat_rate,
      terceiros_rate               = EXCLUDED.terceiros_rate,
      fgts_rate_clt                = EXCLUDED.fgts_rate_clt,
      inss_patronal_prolabore_rate = EXCLUDED.inss_patronal_prolabore_rate,
      created_by                   = EXCLUDED.created_by,
      updated_at                   = now();
END;
$$;

-- 6. Custo por hora dos projetos refeito pelas versões, só do mês da vigência em diante (como
--    `recalculate_employee_cost_snapshots`, que refaz todos os meses): o passado não é tocado.
CREATE OR REPLACE FUNCTION public.recalcular_custo_por_hora_desde(p_employee_id uuid, p_tenant_id uuid, p_mes date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.project_member_months pmm
  SET cost_per_hour = public.calculate_employee_hourly_cost_for_month(
    p_tenant_id, p_employee_id,
    (date_trunc('month', p.start_date)::date + ((pmm.month_number - 1) * interval '1 month'))::date
  )
  FROM public.project_members pm
  JOIN public.projects p ON p.id = pm.project_id
  WHERE pmm.project_member_id = pm.id
    AND pm.employee_id = p_employee_id
    AND (date_trunc('month', p.start_date)::date + ((pmm.month_number - 1) * interval '1 month'))::date >= p_mes;

  UPDATE public.project_role_allocations pra
  SET cost_per_hour = public.calculate_employee_hourly_cost_for_month(p_tenant_id, p_employee_id, make_date(pra.year, pra.month, 1))
  WHERE pra.employee_id = p_employee_id
    AND make_date(pra.year, pra.month, 1) >= p_mes;

  UPDATE public.project_timesheets pt
  SET cost_per_hour = public.calculate_employee_hourly_cost_for_month(p_tenant_id, p_employee_id, date_trunc('month', pt.work_date)::date)
  FROM public.project_members pm
  WHERE pt.project_member_id = pm.id
    AND pm.employee_id = p_employee_id
    AND pt.work_date >= p_mes;
END;
$$;

REVOKE ALL ON FUNCTION public.recalcular_custo_por_hora_desde(uuid, uuid, date) FROM PUBLIC, anon, authenticated;

-- 7. O custo novo nas versões do funcionário a partir da vigência. O cálculo é o do cliente
--    (calculateEmployeeCost); aqui só se grava. `p_custos`: [{versao_id, total_monthly_cost_estimated,
--    encargos, fgts, inss_empresa, decimo_terceiro, ferias}]. A versão que cobre a vigência é partida
--    nela (a cópia leva todas as colunas da versão); as que começam na vigência ou depois são
--    atualizadas; versão que acaba antes da vigência não muda.
CREATE OR REPLACE FUNCTION public.aplicar_encargos_nas_versoes(p_employee_id uuid, p_vigencia date, p_custos jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tenant uuid;
  _c jsonb;
  _v public.employee_versions;
  _custo jsonb;
  _n integer := 0;
BEGIN
  SELECT e.tenant_id INTO _tenant FROM public.employees e WHERE e.id = p_employee_id;
  IF _tenant IS NULL THEN
    RAISE EXCEPTION 'Funcionário não encontrado.' USING ERRCODE = '22023';
  END IF;
  PERFORM public.assert_tenant_access(_tenant);
  IF NOT public.has_capability(auth.uid(), _tenant, 'configuracao:editar') THEN
    RAISE EXCEPTION 'Sem permissão para recalcular os encargos.' USING ERRCODE = '42501';
  END IF;

  FOR _c IN SELECT * FROM jsonb_array_elements(coalesce(p_custos, '[]'::jsonb)) LOOP
    SELECT * INTO _v FROM public.employee_versions WHERE id = (_c ->> 'versao_id')::uuid AND employee_id = p_employee_id;
    CONTINUE WHEN NOT FOUND;
    _custo := jsonb_build_object(
      'total_monthly_cost_estimated', (_c ->> 'total_monthly_cost_estimated')::numeric,
      'encargos', (_c ->> 'encargos')::numeric,
      'fgts', (_c ->> 'fgts')::numeric,
      'inss_empresa', (_c ->> 'inss_empresa')::numeric,
      'decimo_terceiro', (_c ->> 'decimo_terceiro')::numeric,
      'ferias', (_c ->> 'ferias')::numeric);

    IF _v.effective_from >= p_vigencia THEN
      UPDATE public.employee_versions ev
         SET total_monthly_cost_estimated = (_custo ->> 'total_monthly_cost_estimated')::numeric,
             encargos = (_custo ->> 'encargos')::numeric,
             fgts = (_custo ->> 'fgts')::numeric,
             inss_empresa = (_custo ->> 'inss_empresa')::numeric,
             decimo_terceiro = (_custo ->> 'decimo_terceiro')::numeric,
             ferias = (_custo ->> 'ferias')::numeric
       WHERE ev.id = _v.id;
      _n := _n + 1;
    ELSIF _v.effective_until IS NULL OR _v.effective_until > p_vigencia THEN
      UPDATE public.employee_versions SET effective_until = p_vigencia WHERE id = _v.id;
      INSERT INTO public.employee_versions
      SELECT (jsonb_populate_record(NULL::public.employee_versions,
                to_jsonb(_v) || _custo || jsonb_build_object(
                  'id', gen_random_uuid(), 'effective_from', p_vigencia, 'effective_until', _v.effective_until,
                  'created_at', now()))).*;
      _n := _n + 1;
    END IF;
  END LOOP;

  IF _n > 0 THEN
    PERFORM public.recalcular_custo_por_hora_desde(p_employee_id, _tenant, date_trunc('month', p_vigencia)::date);
  END IF;
  RETURN _n;
END;
$$;

REVOKE ALL ON FUNCTION public.aplicar_encargos_nas_versoes(uuid, date, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aplicar_encargos_nas_versoes(uuid, date, jsonb) TO authenticated;
