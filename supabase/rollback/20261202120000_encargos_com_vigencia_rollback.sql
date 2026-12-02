-- Rollback de 20261202120000_encargos_com_vigencia (US-0070).
-- ATENÇÃO: volta a uma linha por conta. Fica a versão vigente hoje; as outras versões são apagadas.

DROP FUNCTION IF EXISTS public.aplicar_encargos_nas_versoes(uuid, date, jsonb);
DROP FUNCTION IF EXISTS public.recalcular_custo_por_hora_desde(uuid, uuid, date);

DELETE FROM public.payroll_profiles pp
WHERE pp.id NOT IN (
  SELECT DISTINCT ON (tenant_id) id
  FROM public.payroll_profiles
  WHERE effective_from <= CURRENT_DATE
  ORDER BY tenant_id, effective_from DESC
);

ALTER TABLE public.payroll_profiles DROP CONSTRAINT IF EXISTS payroll_profiles_tenant_vigencia_key;
ALTER TABLE public.payroll_profiles ADD CONSTRAINT payroll_profiles_tenant_id_key UNIQUE (tenant_id);
DROP FUNCTION IF EXISTS public.payroll_profile_at(uuid, date);
ALTER TABLE public.payroll_profiles DROP COLUMN IF EXISTS effective_from, DROP COLUMN IF EXISTS created_by;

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
    tenant_id,
    fgts_rate_clt, fgts_rate_apprentice, fgts_prolabore_rate,
    inss_patronal_rate, inss_patronal_prolabore_rate,
    rat_rate, terceiros_rate, outros_rate,
    apply_fgts_on_13th, apply_inss_on_13th, apply_rat_on_13th,
    apply_terceiros_on_13th, apply_outros_on_13th,
    apply_fgts_on_vacation, apply_inss_on_vacation, apply_rat_on_vacation,
    apply_terceiros_on_vacation, apply_outros_on_vacation
  ) VALUES (
    _tenant_id,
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

CREATE OR REPLACE FUNCTION public.escolher_regime_tributario(_tenant_id uuid, _regime text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _cheio boolean := _regime IN ('presumido', 'real');
BEGIN
  IF NOT public.has_capability(auth.uid(), _tenant_id, 'configuracao:editar') THEN
    RAISE EXCEPTION 'Sem permissão para mudar o regime desta conta.' USING ERRCODE = '42501';
  END IF;
  IF _regime NOT IN ('simples', 'presumido', 'real') THEN
    RAISE EXCEPTION 'Regime tributário inválido: %', _regime USING ERRCODE = '22023';
  END IF;

  UPDATE public.tenants SET regime_tributario = _regime WHERE id = _tenant_id;

  PERFORM public.seed_tenant_payroll_profile(_tenant_id);
  UPDATE public.payroll_profiles
  SET inss_patronal_rate           = CASE WHEN _cheio THEN 0.20 ELSE 0 END,
      rat_rate                     = CASE WHEN _cheio THEN 0.02 ELSE 0 END,
      terceiros_rate               = CASE WHEN _cheio THEN 0.058 ELSE 0 END,
      fgts_rate_clt                = 0.08,
      inss_patronal_prolabore_rate = CASE WHEN _cheio THEN 0.20 ELSE 0 END,
      updated_at                   = now()
  WHERE tenant_id = _tenant_id;
END;
$$;
